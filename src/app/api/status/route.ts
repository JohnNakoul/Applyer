import { dynamic, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { all, get, kvGet, sysGet, uid } from "@/lib/db";
import { emailConfigured } from "@/lib/notify";
import { getBank, getProfile, getSettings } from "@/lib/store";

export const GET = withUser(async () => {
  await dynamic();
  const u = uid();
  const n = async (sql: string, ...p: unknown[]) => (await get<{ n: number }>(sql, u, ...p))?.n ?? 0;
  const [s, p, bank] = await Promise.all([getSettings(), getProfile(), getBank()]);

  // The worker is either GitHub Actions (runs on a schedule / when woken) or a process on your computer.
  const hosted = !!(process.env.GITHUB_REPO && process.env.GITHUB_DISPATCH_TOKEN);
  const hb = await sysGet<{ at: string; busy: boolean } | null>("workerHeartbeat", null);
  const recent = (ms: number) => !!hb && Date.now() - new Date(hb.at).getTime() < ms;
  const worker = {
    hosted,
    online: hosted || recent(20_000),
    busy: !!hb?.busy && recent(hosted ? 15 * 60_000 : 20_000),
    lastSeen: hb?.at ?? null,
    lastCycleAt: await kvGet<string | null>("lastCycleAt", null),
    pending: await n("SELECT COUNT(*) AS n FROM commands WHERE user_id = ? AND status IN ('pending','running')"),
  };

  const counts = Object.fromEntries((await all<{ status: string; n: number }>("SELECT status, COUNT(*) AS n FROM applications WHERE user_id = ? GROUP BY status", u)).map((r) => [r.status, r.n]));
  const days = new Set((await all<{ d: string }>("SELECT DISTINCT to_char(applied_at, 'YYYY-MM-DD') AS d FROM applications WHERE user_id = ? AND status = 'applied' AND applied_at IS NOT NULL", u)).map((r) => r.d));

  return json({
    worker,
    counts,
    appliedToday: await n("SELECT COUNT(*) AS n FROM applications WHERE user_id = ? AND status = 'applied' AND applied_at::date = current_date"),
    appliedWeek: await n("SELECT COUNT(*) AS n FROM applications WHERE user_id = ? AND status = 'applied' AND applied_at >= now() - interval '7 days'"),
    avgAts: (await get<{ v: number | null }>("SELECT ROUND(AVG(ats_score)) AS v FROM applications WHERE user_id = ? AND ats_score IS NOT NULL", u))?.v ?? null,
    jobs: { total: await n("SELECT COUNT(*) AS n FROM user_jobs WHERE user_id = ?"), matched: await n("SELECT COUNT(*) AS n FROM user_jobs WHERE user_id = ? AND status = 'matched'") },
    unread: await n("SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read = 0"),
    streak: streak(days),
    needsYou: await n("SELECT COUNT(*) AS n FROM applications WHERE user_id = ? AND status IN ('awaiting_confirmation','awaiting_review','manual_required','ready_manual')"),
    logs: await all("SELECT level, message, created_at FROM logs WHERE user_id = ? ORDER BY id DESC LIMIT 40", u),
    career: s.career,
    setup: {
      setupDone: s.setupDone,
      onboarded: s.career.onboarded,
      llm: !!s.llm.apiKey || s.llm.provider === "ollama",
      llmManaged: !!s.llm.managed,
      resume: bank.items.length > 0,
      profile: !!(p.firstName && p.lastName && p.email && p.phone),
      companies: (await n("SELECT COUNT(*) AS n FROM companies WHERE user_id = ? AND enabled = 1")) > 0,
      email: s.notifications.emailEnabled && emailConfigured(),
      emailAvailable: emailConfigured(),
    },
    goal: Math.min(10, s.apply.maxPerDay),
    mode: { autoApply: s.apply.autoApply, dryRun: s.apply.dryRun, schedule: s.schedule.enabled, interval: s.schedule.intervalMinutes },
  });
});

/** Consecutive days (ending today or yesterday) with at least one submitted application. */
function streak(days: Set<string>): number {
  const day = (offset: number) => new Date(Date.now() - offset * 864e5).toISOString().slice(0, 10);
  const start = days.has(day(0)) ? 0 : days.has(day(1)) ? 1 : -1;
  if (start < 0) return 0;
  let n = 0;
  while (days.has(day(start + n))) n++;
  return n;
}
