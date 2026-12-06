import { all, insertMany, log, run, uid } from "../db";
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
      found.push(...(await fetchSimplify("intern")));
    } catch (e) {
      await log("error", `Internship list fetch failed: ${e}`);
    }
  }
  if (settings.search.sources.simplifyNewGrad && settings.search.jobTypes.some((t) => t === "new_grad" || t === "any")) {
    try {
      found.push(...(await fetchSimplify("new_grad")));
    } catch (e) {
      await log("error", `New-grad list fetch failed: ${e}`);
    }
  }
  if (settings.search.sources.adzuna) {
    try {
      found.push(...(await fetchAdzuna(settings)));
    } catch (e) {
      await log("warn", `Adzuna search failed: ${e}`);
    }
  }
  if (settings.search.sources.portals) {
    const selected = new Set(companies.filter((c) => c.enabled).map((c) => c.name));
    try {
      const jobs = await fetchPortals(settings, selected);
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
        if (c.ats === "greenhouse" && c.board) jobs = await fetchGreenhouse(c.board, c.name);
        else if (c.ats === "lever" && c.board) jobs = await fetchLever(c.board, c.name);
        else if (c.ats === "ashby" && c.board) jobs = await fetchAshby(c.board, c.name);
        else if (c.ats === "workday" && c.workday_host && c.workday_tenant && c.workday_site) {
          jobs = await fetchWorkday(c.workday_host, c.workday_tenant, c.workday_site, c.name, settings.search.roleKeywords);
          await sleep(2000);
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

  return storeDiscovered(found, settings, companies);
}

/** Save postings (shared) and link the new ones to the current user. Also used by the Chrome extension. */
export async function storeDiscovered(found: DiscoveredJob[], settings: Settings, companies?: Company[]): Promise<number> {
  companies ??= await all<Company>("SELECT * FROM companies WHERE user_id = ?", uid());
  const idx = companyIndex(companies);
  const mine = new Set((await all<{ url: string }>("SELECT j.url FROM user_jobs uj JOIN jobs j ON j.id = uj.job_id WHERE uj.user_id = ?", uid())).map((r) => canonicalUrl(r.url)));
  const jobRows: unknown[][] = [];
  const userRows: unknown[][] = [];
  const seen = new Set<string>();
  for (const j of found) {
    if (!titleMatches(j.title, settings)) continue;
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
