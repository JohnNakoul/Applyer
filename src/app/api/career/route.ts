import { bad, body, dynamic, json } from "@/lib/api";
import { CATALOG, companiesForTracks, majorById } from "@/lib/catalog";
import { all, run } from "@/lib/db";
import { getSettings, saveSettings } from "@/lib/store";
import type { Settings } from "@/lib/types";

export async function GET() {
  await dynamic();
  return json(getSettings().career);
}

type Body = {
  major: string;
  customMajor?: string;
  tracks: string[];
  jobTypes: Settings["search"]["jobTypes"];
  roleKeywords: string[];
  countries: Settings["search"]["countries"];
  /** Optional explicit company selection from the last onboarding step. */
  companies?: string[];
};

/** Save the onboarding answers: career focus, search preferences, and which companies are selected. */
export async function POST(req: Request) {
  const b = await body<Body>(req);
  const major = majorById(b.major);
  if (!major) return bad("Unknown major");
  const everything = b.tracks.includes("everything");
  const s = getSettings();
  s.career = { onboarded: true, major: major.id, customMajor: b.customMajor, tracks: b.tracks };
  s.search.roleKeywords = b.roleKeywords.length ? b.roleKeywords : major.roleKeywords;
  s.search.excludeKeywords = major.excludeKeywords;
  s.search.jobTypes = b.jobTypes.length ? b.jobTypes : ["intern", "new_grad"];
  s.search.countries = b.countries.length ? b.countries : ["US", "Canada"];
  s.search.companyScope = everything ? "all" : "selected";
  // SimplifyJobs lists are tech-focused; only useful for tech majors.
  const tech = ["cs", "ece", "data"].includes(major.id);
  s.search.sources.simplifyInternships = tech;
  s.search.sources.simplifyNewGrad = tech;
  if (everything || !tech) s.search.sources.adzuna = true;
  saveSettings(s);

  const wanted = new Set(b.companies ?? companiesForTracks(major, b.tracks));
  // "Everything" with no explicit list: select every catalog company used by this major.
  if (everything && !b.companies) for (const n of companiesForTracks(major, major.tracks.map((t) => t.id))) wanted.add(n);

  const existing = new Map(all<{ id: number; name: string }>("SELECT id, name FROM companies").map((c) => [c.name, c.id]));
  for (const name of wanted) {
    if (existing.has(name)) continue;
    const c = CATALOG.find((x) => x.name === name);
    if (!c) continue;
    run(
      `INSERT INTO companies(name, ats, board, workday_host, workday_tenant, workday_site, careers_url, enabled, limit_count, limit_window_days, require_confirmation, aliases, verified)
       VALUES(?,?,?,?,?,?,?,1,?,?,?,?,?)`,
      c.name, c.ats, c.board ?? null, c.workday?.host ?? null, c.workday?.tenant ?? null, c.workday?.site ?? null, c.careersUrl ?? null,
      c.limit?.count ?? null, c.limit?.windowDays ?? null, c.requireConfirmation ? 1 : 0, JSON.stringify(c.aliases ?? []), c.verified ? 1 : 0,
    );
  }
  for (const [name, id] of all<{ id: number; name: string }>("SELECT id, name FROM companies").map((c) => [c.name, c.id] as const))
    run("UPDATE companies SET enabled = ? WHERE id = ?", wanted.has(name) ? 1 : 0, id);

  return json({ ok: true, selected: wanted.size });
}
