import { dynamic, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { all, get, kvGet, sysGet, sysSet, uid } from "@/lib/db";
import { wakeWorker } from "@/lib/dispatch";
import { sharedAiExhaustedAt } from "@/lib/llm";
import { emailConfigured } from "@/lib/notify";
import { getBank, getProfile, getSettings } from "@/lib/store";

export const GET = withUser(async () => {
  await dynamic();
  const u = uid();
  const [s, p, bank] = await Promise.all([getSettings(), getProfile(), getBank()]);

  // Every number on the home screen in one round trip (this endpoint is polled).
  const c =
    (await get<Record<string, number>>(
      `SELECT
        (SELECT COUNT(*) FROM applications WHERE user_id = $1 AND status = 'applied' AND applied_at::date = current_date) AS applied_today,
        (SELECT COUNT(*) FROM applications WHERE user_id = $1 AND status = 'applied' AND applied_at >= now() - interval '7 days') AS applied_week,
        (SELECT ROUND(AVG(ats_score)) FROM applications WHERE user_id = $1 AND ats_score IS NOT NULL) AS avg_ats,
        (SELECT COUNT(*) FROM user_jobs WHERE user_id = $1) AS jobs_total,
        (SELECT COUNT(*) FROM user_jobs WHERE user_id = $1 AND status = 'matched') AS jobs_matched,
        (SELECT COUNT(*) FROM notifications WHERE user_id = $1 AND read = 0) AS unread,
        (SELECT COUNT(*) FROM applications WHERE user_id = $1 AND status IN ('awaiting_confirmation','awaiting_review','manual_required','ready_manual')) AS needs_you,
        (SELECT COUNT(*) FROM companies WHERE user_id = $1 AND enabled = 1) AS companies,
        (SELECT COUNT(*) FROM commands WHERE user_id = $1 AND status IN ('pending','running')) AS pending`,
      u,
    )) ?? {};
  const num = (k: string) => Number(c[k] ?? 0);

  // The worker is either GitHub Actions (runs on a schedule / when woken) or a process on your computer.
  const hosted = !!(process.env.GITHUB_REPO && process.env.GITHUB_DISPATCH_TOKEN);
  const hb = await sysGet<{ at: string; busy: boolean } | null>("workerHeartbeat", null);
  const recent = (ms: number) => !!hb && Date.now() - new Date(hb.at).getTime() < ms;
  // "Working" means the worker is on *your* account right now (it serves everyone, one account at a time).
  const workingSince = await kvGet<string | null>("workingSince", null);
  const worker = {
    hosted,
    online: hosted || recent(20_000),
    busy: !!workingSince && Date.now() - new Date(workingSince).getTime() < 60 * 60_000,
    queued: num("pending") > 0,
    lastSeen: hb?.at ?? null,
    lastCycleAt: await kvGet<string | null>("lastCycleAt", null),
    pending: num("pending"),
  };

  // Safety net: if no worker has run for 45 minutes during working hours (GitHub skipped its schedule and the chain
  // broke), anyone opening the site starts one. At most once every 15 minutes.
  const etHour = Number(new Date().toLocaleString("en-US", { timeZone: "America/New_York", hour: "numeric", hour12: false }));
  if (hosted && !recent(45 * 60_000) && etHour >= 8 && etHour < 21) {
    const lastAuto = await sysGet<number>("autoWakeAt", 0);
    if (Date.now() - lastAuto > 15 * 60_000) {
      await sysSet("autoWakeAt", Date.now());
      await wakeWorker().catch(() => {});
    }
  }

  const exhaustedAt = await sharedAiExhaustedAt();
  const counts = Object.fromEntries((await all<{ status: string; n: number }>("SELECT status, COUNT(*) AS n FROM applications WHERE user_id = ? GROUP BY status", u)).map((r) => [r.status, r.n]));
  const days = new Set((await all<{ d: string }>("SELECT DISTINCT to_char(applied_at, 'YYYY-MM-DD') AS d FROM applications WHERE user_id = ? AND status = 'applied' AND applied_at >= now() - interval '120 days'", u)).map((r) => r.d));

  return json({
    worker,
    counts,
    appliedToday: num("applied_today"),
    appliedWeek: num("applied_week"),
    avgAts: c.avg_ats == null ? null : num("avg_ats"),
    jobs: { total: num("jobs_total"), matched: num("jobs_matched") },
    unread: num("unread"),
    streak: streak(days),
    needsYou: num("needs_you"),
    logs: await all("SELECT level, message, created_at FROM logs WHERE user_id = ? ORDER BY id DESC LIMIT 40", u),
    career: s.career,
    setup: {
      setupDone: s.setupDone,
      onboarded: s.career.onboarded,
      llm: !!s.llm.managed || !!s.llm.apiKey || s.llm.provider === "ollama",
      llmManaged: !!s.llm.managed,
      resume: bank.items.length > 0,
      profile: !!(p.firstName && p.lastName && p.email && p.phone),
      companies: num("companies") > 0,
      email: s.notifications.emailEnabled && emailConfigured(),
      emailAvailable: emailConfigured(),
    },
    // The shared AI pool ran out recently and you rely on it: time to add your own key.
    aiExhausted: !!s.llm.managed && !!exhaustedAt && Date.now() - new Date(exhaustedAt).getTime() < 24 * 3600_000,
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
