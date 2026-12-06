import { all, log, run } from "../db";
import type { Company, Settings } from "../types";
import { fetchSimplify } from "./simplify";
import { fetchAdzuna } from "./adzuna";
import { fetchLinkedIn, LinkedInSignedOut } from "./linkedin";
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

/** Fetch all enabled sources and upsert into the jobs table. Returns the number of new jobs. */
export async function discoverJobs(settings: Settings): Promise<number> {
  const companies = all<Company>("SELECT * FROM companies");
  const idx = companyIndex(companies);
  const found: DiscoveredJob[] = [];

  if (settings.search.sources.simplifyInternships && settings.search.jobTypes.some((t) => t === "intern" || t === "any")) {
    try {
      found.push(...(await fetchSimplify("intern")));
    } catch (e) {
      log("error", `SimplifyJobs internships fetch failed: ${e}`);
    }
  }
  if (settings.search.sources.simplifyNewGrad && settings.search.jobTypes.some((t) => t === "new_grad" || t === "any")) {
    try {
      found.push(...(await fetchSimplify("new_grad")));
    } catch (e) {
      log("error", `SimplifyJobs new grad fetch failed: ${e}`);
    }
  }

  if (settings.search.sources.adzuna) {
    try {
      found.push(...(await fetchAdzuna(settings)));
    } catch (e) {
      log("warn", `Adzuna search failed: ${e}`);
    }
  }

  if (settings.search.sources.portals) {
    const selected = new Set(companies.filter((c) => c.enabled).map((c) => c.name));
    try {
      const jobs = await fetchPortals(settings, selected);
      for (const j of jobs) j.companyId = companies.find((c) => c.name === j.companyName)?.id ?? null;
      found.push(...jobs);
    } catch (e) {
      log("warn", `Big-tech portal search failed: ${e}`);
    }
  }

  if (settings.search.sources.linkedin) {
    try {
      found.push(...(await fetchLinkedIn(settings)));
    } catch (e) {
      log(e instanceof LinkedInSignedOut ? "warn" : "error", `LinkedIn search: ${e instanceof Error ? e.message : e}`);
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
          await sleep(2000); // Workday rate-limits; be gentle
        }
        jobs.forEach((j) => (j.companyId = c.id));
        found.push(...jobs);
        run("UPDATE companies SET last_fetched_at = datetime('now'), last_error = NULL, verified = 1 WHERE id = ?", c.id);
      } catch (e) {
        if (e instanceof RateLimited) {
          // Not a broken config: skip this run, try again next time.
          log("info", `${c.name}: ${e.message}; will retry next run.`);
          if (c.ats === "workday") workdayBackoff = true;
          continue;
        }
        run("UPDATE companies SET last_fetched_at = datetime('now'), last_error = ? WHERE id = ?", String(e).slice(0, 300), c.id);
        log("warn", `Fetching ${c.name} (${c.ats}) failed: ${e}`);
      }
    }
  }

  const ins = `INSERT OR IGNORE INTO jobs(id, source, company_id, company_name, title, location, url, ats, job_type, description, sponsorship, posted_at)
               VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`;
  let added = 0;
  const seenUrls = new Set(all<{ url: string }>("SELECT url FROM jobs").map((r) => canonicalUrl(r.url)));
  for (const j of found) {
    const cu = canonicalUrl(j.url);
    if (seenUrls.has(cu)) continue; // same posting from another source
    seenUrls.add(cu);
    const company = j.companyId ? companies.find((c) => c.id === j.companyId) : idx.get(normalizeName(j.companyName));
    const r = run(
      ins,
      j.id,
      j.source,
      company?.id ?? null,
      company?.name ?? j.companyName,
      j.title,
      j.location,
      j.url,
      detectAts(j.url),
      j.jobType ?? classifyJobType(j.title),
      j.description ?? null,
      j.sponsorship ?? null,
      j.postedAt ?? null,
    );
    added += Number(r.changes);
  }
  log("info", `Discovery: ${found.length} postings scanned, ${added} new.`);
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
