import { dynamic, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { get, uid } from "@/lib/db";
import { getSettings } from "@/lib/store";

/** What the extension needs to know about you. */
export const GET = withUser(async () => {
  await dynamic();
  const s = await getSettings();
  const user = await get<{ email: string }>("SELECT email FROM users WHERE id = ?", uid());
  const liToday = (await get<{ n: number }>(
    "SELECT COUNT(*) AS n FROM applications WHERE user_id = ? AND status IN ('applied','dry_run') AND url LIKE '%linkedin.com/jobs%' AND updated_at::date = current_date",
    uid(),
  ))?.n ?? 0;
  return json({
    email: user?.email,
    dryRun: s.apply.dryRun,
    linkedin: { enabled: s.search.sources.linkedin, maxPerDay: s.apply.linkedinMaxPerDay, usedToday: liToday },
    search: { roleKeywords: s.search.roleKeywords.slice(0, 3), countries: s.search.countries, jobTypes: s.search.jobTypes },
  });
});
