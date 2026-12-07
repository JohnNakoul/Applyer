import { bad, body, dynamic, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { CATALOG, companiesForTracks, majorById, mergeMajors } from "@/lib/catalog";
import { all, insertCompany, run, uid } from "@/lib/db";
import { getSettings, saveSettings } from "@/lib/store";
import type { Settings } from "@/lib/types";

export const GET = withUser(async () => {
  await dynamic();
  return json((await getSettings()).career);
});

type Body = {
  major: string;
  /** Several fields at once (the first is the main one). */
  majors?: string[];
  customMajor?: string;
  tracks: string[];
  jobTypes: Settings["search"]["jobTypes"];
  roleKeywords: string[];
  excludeKeywords?: string[];
  countries: Settings["search"]["countries"];
  companies?: string[];
};

/** Save the setup answers: career focus, search preferences, and which companies are selected. */
export const POST = withUser(async (req) => {
  const b = await body<Body>(req);
  const majors = (b.majors?.length ? b.majors : [b.major]).filter((id) => majorById(id));
  if (!majors.length) return bad("Unknown major");
  const major = mergeMajors(majors);
  const everything = b.tracks.includes("everything");
  const s = await getSettings();
  s.career = { onboarded: true, major: majors[0], majors, customMajor: b.customMajor, tracks: b.tracks };
  s.search.roleKeywords = b.roleKeywords.length ? b.roleKeywords : major.roleKeywords;
  s.search.excludeKeywords = b.excludeKeywords ?? major.excludeKeywords;
  s.search.jobTypes = b.jobTypes.length ? b.jobTypes : ["intern", "new_grad"];
  s.search.countries = b.countries.length ? b.countries : ["US", "Canada"];
  s.search.companyScope = everything ? "all" : "selected";
  const tech = majors.some((m) => ["cs", "ece", "data", "cybersecurity", "it"].includes(m));
  s.search.sources.simplifyInternships = tech;
  s.search.sources.simplifyNewGrad = tech;
  if (everything || majors.some((m) => !["cs", "ece", "data", "cybersecurity", "it"].includes(m))) s.search.sources.adzuna = true;
  await saveSettings(s);

  const wanted = new Set(b.companies ?? companiesForTracks(major, b.tracks));
  if (everything && !b.companies) for (const n of companiesForTracks(major, major.tracks.map((t) => t.id))) wanted.add(n);
  const existing = new Set((await all<{ name: string }>("SELECT name FROM companies WHERE user_id = ?", uid())).map((c) => c.name));
  for (const name of wanted) {
    const c = CATALOG.find((x) => x.name === name);
    if (c && !existing.has(name)) await insertCompany(c);
  }
  await run("UPDATE companies SET enabled = CASE WHEN name = ANY(?::text[]) THEN 1 ELSE 0 END WHERE user_id = ?", [...wanted], uid());
  return json({ ok: true, selected: wanted.size });
});
