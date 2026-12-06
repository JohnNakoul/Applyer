import { dynamic, json } from "@/lib/api";
import { all, get, kvGet } from "@/lib/db";
import { getBank, getProfile, getSettings } from "@/lib/store";

export async function GET() {
  await dynamic();
  const hb = kvGet<{ at: string; busy: boolean } | null>("workerHeartbeat", null);
  const online = !!hb && Date.now() - new Date(hb.at).getTime() < 15000;
  const counts = Object.fromEntries(all<{ status: string; n: number }>("SELECT status, COUNT(*) AS n FROM applications GROUP BY status").map((r) => [r.status, r.n]));
  const n = (sql: string) => get<{ n: number }>(sql)?.n ?? 0;
  const s = getSettings();
  const p = getProfile();
  const bank = getBank();
  return json({
    worker: { online, busy: !!hb?.busy, lastSeen: hb?.at ?? null, lastCycleAt: kvGet<string | null>("lastCycleAt", null) },
    counts,
    appliedToday: n("SELECT COUNT(*) AS n FROM applications WHERE status = 'applied' AND date(applied_at) = date('now')"),
    appliedWeek: n("SELECT COUNT(*) AS n FROM applications WHERE status = 'applied' AND applied_at >= datetime('now','-7 days')"),
    avgAts: get<{ v: number | null }>("SELECT ROUND(AVG(ats_score)) AS v FROM applications WHERE ats_score IS NOT NULL")?.v ?? null,
    jobs: { total: n("SELECT COUNT(*) AS n FROM jobs"), matched: n("SELECT COUNT(*) AS n FROM jobs WHERE status = 'matched'") },
    pendingCommands: n("SELECT COUNT(*) AS n FROM commands WHERE status IN ('pending','running')"),
    unread: n("SELECT COUNT(*) AS n FROM notifications WHERE read = 0"),
    streak: streak(),
    needsYou: n("SELECT COUNT(*) AS n FROM applications WHERE status IN ('awaiting_confirmation','awaiting_review','manual_required','ready_manual')"),
    logs: all("SELECT level, message, created_at FROM logs ORDER BY id DESC LIMIT 40"),
    career: s.career,
    setup: {
      setupDone: s.setupDone,
      onboarded: s.career.onboarded,
      llm: !!s.llm.apiKey || s.llm.provider === "ollama",
      resume: bank.items.length > 0,
      profile: !!(p.firstName && p.lastName && p.email && p.phone),
      companies: n("SELECT COUNT(*) AS n FROM companies WHERE enabled = 1") > 0,
      email: s.notifications.emailEnabled && !!s.notifications.gmailAppPassword,
    },
    goal: Math.min(10, s.apply.maxPerDay),
    mode: { autoApply: s.apply.autoApply, dryRun: s.apply.dryRun, schedule: s.schedule.enabled, interval: s.schedule.intervalMinutes },
  });
}

/** Consecutive days (ending today or yesterday) with at least one submitted application. */
function streak(): number {
  const days = new Set(all<{ d: string }>("SELECT DISTINCT date(applied_at) AS d FROM applications WHERE status = 'applied' AND applied_at IS NOT NULL").map((r) => r.d));
  const day = (offset: number) => new Date(Date.now() - offset * 864e5).toISOString().slice(0, 10);
  const start = days.has(day(0)) ? 0 : days.has(day(1)) ? 1 : -1;
  if (start < 0) return 0;
  let n = 0;
  while (days.has(day(start + n))) n++;
  return n;
}
