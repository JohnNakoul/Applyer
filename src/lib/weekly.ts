/**
 * Once a week (Monday, during the first worker run after 8 AM Eastern): a short summary of the past 7 days,
 * as an in-app notification and, when email is on, an email. Also gives existing accounts newly added companies.
 */
import { companiesForTracks, CATALOG, careerMajors, mergeMajors } from "./catalog";
import { all, get, insertCompany, kvGet, kvSet, uid } from "./db";
import { notify } from "./notify";
import { getSettings } from "./store";

const APP_URL = process.env.APPLYER_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export async function weeklySummary(now = new Date()) {
  const weekday = now.toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short" });
  if (weekday !== "Mon") return;
  const last = await kvGet<string | null>("weeklySummaryAt", null);
  if (last && now.getTime() - new Date(last).getTime() < 6 * 864e5) return;
  await kvSet("weeklySummaryAt", now.toISOString());

  const u = uid();
  const n = async (sql: string) => (await get<{ n: number }>(sql, u))?.n ?? 0;
  const applied = await n("SELECT COUNT(*) AS n FROM applications WHERE user_id = ? AND status = 'applied' AND applied_at >= now() - interval '7 days'");
  const practice = await n("SELECT COUNT(*) AS n FROM applications WHERE user_id = ? AND status = 'dry_run' AND updated_at >= now() - interval '7 days'");
  const found = await n("SELECT COUNT(*) AS n FROM user_jobs WHERE user_id = ? AND status = 'matched' AND created_at >= now() - interval '7 days'");
  const waiting = await n("SELECT COUNT(*) AS n FROM applications WHERE user_id = ? AND status IN ('awaiting_confirmation','awaiting_review') AND (error IS NULL OR error NOT LIKE 'ATS score%')");
  const lowMatch = await n("SELECT COUNT(*) AS n FROM applications WHERE user_id = ? AND status = 'awaiting_review' AND error LIKE 'ATS score%'");
  const browser = await n("SELECT COUNT(*) AS n FROM applications WHERE user_id = ? AND status IN ('manual_required','ready_manual')");
  if (!applied && !practice && !found && !waiting && !lowMatch && !browser) return;
  const top = await all<{ company_name: string; n: number }>(
    "SELECT company_name, COUNT(*) AS n FROM applications WHERE user_id = ? AND status = 'applied' AND applied_at >= now() - interval '7 days' GROUP BY company_name ORDER BY n DESC LIMIT 5",
    u,
  );

  const lines = [
    `Applied: ${applied}${top.length ? ` (${top.map((t) => t.company_name).join(", ")})` : ""}`,
    practice ? `Practice runs (not sent): ${practice}. Turn practice mode off in Settings when you're happy with them.` : "",
    `New matching jobs found: ${found}`,
    waiting ? `Waiting for your OK: ${waiting}` : "",
    lowMatch ? `Low matches (ATS score below your target): ${lowMatch}. Apply anyway or skip them.` : "",
    browser ? `For the Chrome extension or you to finish: ${browser}` : "",
  ].filter(Boolean);
  await notify("summary", "Your week with Applyer", lines.join("\n"), { link: `${APP_URL}/actions` });
}

/** Companies added to the catalog after you set up: added once to your list when they fit your fields and tracks. */
const ADDED: { tag: string; names: string[] }[] = [
  {
    tag: "2026-12",
    names: ["Cockroach Labs", "Nextdoor", "Flexport", "Motional", "Neuralink", "Hex", "Snorkel AI", "Cognition", "Watershed", "Glean", "Pinecone", "Abridge", "Workleap", "Lightspeed", "Hopper", "Benevity", "Wiz", "Sentry", "Tailscale", "PostHog", "Island", "Tanium", "Snyk", "Huntress", "Chainguard", "Saronic"],
  },
];

export async function addNewCatalogCompanies() {
  const s = await getSettings();
  if (!s.career.onboarded) return;
  for (const batch of ADDED) {
    const key = `catalogAdded:${batch.tag}`;
    if (await kvGet<boolean>(key, false)) continue;
    const major = mergeMajors(careerMajors(s.career));
    const tracks = s.career.tracks.includes("everything") ? major.tracks.map((t) => t.id) : s.career.tracks;
    const fit = new Set(companiesForTracks(major, tracks));
    const have = new Set((await all<{ name: string }>("SELECT name FROM companies WHERE user_id = ?", uid())).map((c) => c.name));
    for (const name of batch.names) {
      const c = CATALOG.find((x) => x.name === name);
      if (c && fit.has(name) && !have.has(name)) await insertCompany(c);
    }
    await kvSet(key, true);
  }
}
