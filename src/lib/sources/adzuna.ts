import type { Settings } from "../types";
import type { DiscoveredJob } from "./index";

type AdzunaJob = {
  id: string;
  title: string;
  description: string;
  redirect_url: string;
  created: string;
  company?: { display_name?: string };
  location?: { display_name?: string };
};

const strip = (s: string) => s.replace(/<[^>]+>/g, "").trim();

/**
 * Adzuna aggregates postings from thousands of sites in every field (sales, finance, health…).
 * Links go through Adzuna to the employer's page, so these are usually manual applies.
 * Kept small on purpose: a few searches per run to stay well within the free quota.
 */
export async function fetchAdzuna(s: Settings): Promise<DiscoveredJob[]> {
  const { appId, appKey } = s.search.adzuna;
  if (!appId || !appKey) return [];
  const countries = [
    ...(s.search.countries.includes("US") || s.search.countries.includes("Remote") ? ["us"] : []),
    ...(s.search.countries.includes("Canada") ? ["ca"] : []),
  ];
  const levels = s.search.jobTypes.includes("any") ? [""] : s.search.jobTypes.map((t) => (t === "intern" ? "intern" : "entry level"));
  const keywords = s.search.roleKeywords.slice(0, 4);
  const out = new Map<string, DiscoveredJob>();

  for (const country of countries) {
    for (const kw of keywords) {
      for (const level of levels) {
        const q = new URLSearchParams({
          app_id: appId,
          app_key: appKey,
          what: `${kw} ${level}`.trim(),
          results_per_page: "50",
          max_days_old: String(s.search.postedWithinDays || 30),
          "content-type": "application/json",
        });
        const res = await fetch(`https://api.adzuna.com/v1/api/jobs/${country}/search/1?${q}`);
        if (!res.ok) throw new Error(`Adzuna HTTP ${res.status}`);
        const data = (await res.json()) as { results: AdzunaJob[] };
        for (const j of data.results || []) {
          out.set(j.id, {
            id: `adzuna:${j.id}`,
            source: "adzuna",
            companyName: j.company?.display_name || "Unknown",
            title: strip(j.title),
            location: (j.location?.display_name || "") + (country === "ca" ? ", Canada" : ", US"),
            url: j.redirect_url,
            description: strip(j.description || ""),
            postedAt: j.created,
          });
        }
        await new Promise((r) => setTimeout(r, 600));
      }
    }
  }
  return [...out.values()];
}
