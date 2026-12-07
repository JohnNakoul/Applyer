import { all, insertMany, kvGet, kvSet, log, run, uid } from "../db";
import { titleMatches } from "../filters";
import type { Company, Settings } from "../types";
import { fetchSimplify } from "./simplify";
import { fetchAdzuna } from "./adzuna";
import { fetchPortals } from "./portals";
import { fetchGreenhouse, fetchLever, fetchAshby, fetchWorkday, RateLimited } from "./boards";
import { classifyJobType, detectAts } from "./util";

export type DiscoveredJob = {
  id: string;
  source: string;
  companyName: string;
  companyId?: number | null;
  title: string;
  location: string;
  url: string;
  description?: string;
  sponsorship?: string;
  postedAt?: string; // ISO
  jobType?: "intern" | "new_grad" | "other";
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The worker serves every user in one process, and most users read the same public sources.
 * Each source is fetched once per run (well, once per 90 minutes) and shared; every caller gets its own copies.
 */
const sharedFetches = new Map<string, { at: number; p: Promise<DiscoveredJob[]> }>();
function shared(key: string, fetcher: () => Promise<DiscoveredJob[]>): Promise<DiscoveredJob[]> {
  let hit = sharedFetches.get(key);
  if (!hit || Date.now() - hit.at > 90 * 60_000) {
    hit = { at: Date.now(), p: fetcher() };
    sharedFetches.set(key, hit);
    hit.p.catch(() => sharedFetches.delete(key)); // failures are retried by the next caller
  }
  return hit.p.then((jobs) => jobs.map((j) => ({ ...j })));
}

export function normalizeName(s: string) {
  return s
    .toLowerCase()
    .replace(/\b(inc|llc|ltd|corp|corporation|co|technologies|technology|labs)\b\.?/g, "")
    .replace(/[^a-z0-9]/g, "");
}

export function companyIndex(companies: Company[]) {
  const map = new Map<string, Company>();
  for (const c of companies) {
    map.set(normalizeName(c.name), c);
    for (const a of JSON.parse(c.aliases || "[]") as string[]) map.set(normalizeName(a), c);
  }
  return map;
}

/**
 * Fetch every enabled source for the current user. Postings are shared between users (jobs table);
 * your own status for each lives in user_jobs. Only titles that fit your roles are stored.
 */
export async function discoverJobs(settings: Settings): Promise<number> {
  const companies = await all<Company>("SELECT * FROM companies WHERE user_id = ?", uid());
  const found: DiscoveredJob[] = [];

  if (settings.search.sources.simplifyInternships && settings.search.jobTypes.some((t) => t === "intern" || t === "any")) {
    try {
      found.push(...(await shared("simplify:intern", () => fetchSimplify("intern"))));
    } catch (e) {
      await log("error", `Internship list fetch failed: ${e}`);
    }
  }
  if (settings.search.sources.simplifyNewGrad && settings.search.jobTypes.some((t) => t === "new_grad" || t === "any")) {
    try {
      found.push(...(await shared("simplify:new_grad", () => fetchSimplify("new_grad"))));
    } catch (e) {
      await log("error", `New-grad list fetch failed: ${e}`);
    }
  }
  if (settings.search.sources.adzuna) {
    try {
      found.push(...(await shared(`adzuna:${JSON.stringify([settings.search.roleKeywords, settings.search.countries, settings.search.jobTypes])}`, () => fetchAdzuna(settings))));
    } catch (e) {
      await log("warn", `Adzuna search failed: ${e}`);
    }
  }
  if (settings.search.sources.portals) {
    const selected = new Set(companies.filter((c) => c.enabled).map((c) => c.name));
    try {
      const jobs = await shared(`portals:${JSON.stringify([[...selected].sort(), settings.search.roleKeywords, settings.search.countries])}`, () => fetchPortals(settings, selected));
      for (const j of jobs) j.companyId = companies.find((c) => c.name === j.companyName)?.id ?? null;
      found.push(...jobs);
    } catch (e) {
      await log("warn", `Big-tech career site search failed: ${e}`);
    }
  }

  if (settings.search.sources.companyBoards) {
    let workdayBackoff = false;
    for (const c of companies.filter((c) => c.enabled && c.ats !== "custom")) {
      if (workdayBackoff && c.ats === "workday") continue; // once Workday rate-limits us, leave the rest for the next run
      try {
        let jobs: DiscoveredJob[] = [];
        if (c.ats === "greenhouse" && c.board) jobs = await shared(`gh:${c.board}`, () => fetchGreenhouse(c.board!, c.name));
        else if (c.ats === "lever" && c.board) jobs = await shared(`lever:${c.board}`, () => fetchLever(c.board!, c.name));
        else if (c.ats === "ashby" && c.board) jobs = await shared(`ashby:${c.board}`, () => fetchAshby(c.board!, c.name));
        else if (c.ats === "workday" && c.workday_host && c.workday_tenant && c.workday_site) {
          const key = `wd:${c.workday_host}/${c.workday_tenant}/${c.workday_site}:${settings.search.roleKeywords.join(",")}`;
          const cached = sharedFetches.has(key);
          jobs = await shared(key, () => fetchWorkday(c.workday_host!, c.workday_tenant!, c.workday_site!, c.name, settings.search.roleKeywords));
          if (!cached) await sleep(2000);
        }
        jobs.forEach((j) => (j.companyId = c.id));
        found.push(...jobs);
        await run("UPDATE companies SET last_fetched_at = now(), last_error = NULL, verified = 1 WHERE id = ?", c.id);
      } catch (e) {
        if (e instanceof RateLimited) {
          await log("info", `${c.name}: ${e.message}; will retry next run.`);
          if (c.ats === "workday") workdayBackoff = true;
          continue;
        }
        await run("UPDATE companies SET last_fetched_at = now(), last_error = ? WHERE id = ?", String(e).slice(0, 300), c.id);
        await log("warn", `Reading ${c.name}'s job board failed: ${e}`);
      }
    }
  }

  // Remember what this search covered, so the next one can skip postings you've already been shown.
  const started = new Date(Date.now() - 60_000).toISOString();
  const added = await storeDiscovered(found, settings, companies, await seenBefore(settings, companies));
  await kvSet("lastDiscovery", { at: started, fingerprint: searchFingerprint(settings, companies) });
  return added;
}

/** What a search depends on. If you change any of it, previously skipped postings are looked at again. */
function searchFingerprint(settings: Settings, companies: Company[]) {
  const sr = settings.search;
  return JSON.stringify([sr.roleKeywords, sr.excludeKeywords, sr.jobTypes, sr.countries, sr.sources, companies.filter((c) => c.enabled).map((c) => c.id).sort((a, b) => a - b)]);
}

/** Postings that were already in the database at your last search (with the same settings) were already shown to you. */
async function seenBefore(settings: Settings, companies: Company[]): Promise<string | null> {
  const last = await kvGet<{ at: string; fingerprint: string } | null>("lastDiscovery", null);
  return last && last.fingerprint === searchFingerprint(settings, companies) ? last.at : null;
}

/** Save postings (shared) and link the new ones to the current user. Also used by the Chrome extension. */
export async function storeDiscovered(found: DiscoveredJob[], settings: Settings, companies?: Company[], seenBeforeAt?: string | null): Promise<number> {
  companies ??= await all<Company>("SELECT * FROM companies WHERE user_id = ?", uid());
  // Skip postings that existed at your previous search: you already saw them (matched ones are still in your list;
  // filtered ones were cleaned up after a day and shouldn't come back).
  const old = new Set<string>();
  if (seenBeforeAt) {
    const ids = [...new Set(found.filter((j) => titleMatches(j.title, settings)).map((j) => j.id))];
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500);
      const rows = await all<{ id: string }>(`SELECT id FROM jobs WHERE discovered_at < ? AND id IN (${chunk.map(() => "?").join(",")})`, seenBeforeAt, ...chunk);
      rows.forEach((r) => old.add(r.id));
    }
  }
  const idx = companyIndex(companies);
  const mine = new Set((await all<{ url: string }>("SELECT j.url FROM user_jobs uj JOIN jobs j ON j.id = uj.job_id WHERE uj.user_id = ?", uid())).map((r) => canonicalUrl(r.url)));
  const jobRows: unknown[][] = [];
  const userRows: unknown[][] = [];
  const seen = new Set<string>();
  for (const j of found) {
    if (!titleMatches(j.title, settings) || old.has(j.id)) continue;
    const cu = canonicalUrl(j.url);
    if (mine.has(cu) || seen.has(cu)) continue; // same posting from another source
    seen.add(cu);
    const company = j.companyId ? companies.find((c) => c.id === j.companyId) : idx.get(normalizeName(j.companyName));
    jobRows.push([j.id, j.source, company?.name ?? j.companyName, j.title, j.location, j.url, detectAts(j.url), j.jobType ?? classifyJobType(j.title), j.description ?? null, j.sponsorship ?? null, j.postedAt ?? null]);
    userRows.push([uid(), j.id, company?.id ?? null]);
  }
  await insertMany("jobs", ["id", "source", "company_name", "title", "location", "url", "ats", "job_type", "description", "sponsorship", "posted_at"], jobRows);
  const added = (await insertMany("user_jobs", ["user_id", "job_id", "company_id"], userRows, "ON CONFLICT DO NOTHING RETURNING job_id")).length;
  await log("info", `Found ${found.length.toLocaleString()} postings, ${added} new for you.`);
  return added;
}

export function canonicalUrl(u: string) {
  try {
    const url = new URL(u);
    for (const k of [...url.searchParams.keys()]) if (/^utm_|^ref$|^source$|^src$/i.test(k)) url.searchParams.delete(k);
    return (url.host + url.pathname).replace(/\/(apply|application)\/?$/, "").replace(/\/$/, "").toLowerCase();
  } catch {
    return u.toLowerCase();
  }
}
