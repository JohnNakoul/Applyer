"use client";

import { ArrowRight, Inbox, Play, Radar, Send, Target } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { send, toast, useApi } from "@/components/hooks";
import { Button, Card, cx, Loading, Progress, timeAgo } from "@/components/ui";

type Status = {
  worker: { online: boolean; busy: boolean; lastCycleAt: string | null };
  counts: Record<string, number>;
  appliedToday: number;
  appliedWeek: number;
  avgAts: number | null;
  jobs: { total: number; matched: number };
  needsYou: number;
  streak: number;
  goal: number;
  logs: { level: string; message: string; created_at: string }[];
  setup: { llm: boolean; resume: boolean; profile: boolean; email: boolean };
  mode: { autoApply: boolean; dryRun: boolean; schedule: boolean; interval: number };
};

function Stat({ icon: Icon, label, value, sub }: { icon: typeof Send; label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 md:p-5">
      <div className="flex items-center gap-2 text-[13px] text-muted">
        <Icon className="size-4" /> {label}
      </div>
      <div className="mt-2 text-[28px] font-semibold tabular-nums tracking-tight">{value}</div>
      {sub && <div className="mt-0.5 truncate text-xs text-muted">{sub}</div>}
    </div>
  );
}

export default function Home() {
  const { data, reload } = useApi<Status>("/api/status", { poll: 4000 });
  const [busy, setBusy] = useState<string | null>(null);

  const go = async (type: string, msg: string) => {
    setBusy(type);
    try {
      await send("/api/run", "POST", { type });
      toast(msg);
      reload();
    } catch (e) {
      toast(String(e), "error");
    } finally {
      setBusy(null);
    }
  };

  if (!data) return <Loading />;
  const c = data.counts;
  const missing = [
    !data.setup.llm && { label: "Connect the AI", href: "/settings" },
    !data.setup.resume && { label: "Add your resume", href: "/resume" },
    !data.setup.profile && { label: "Finish your profile", href: "/profile" },
  ].filter(Boolean) as { label: string; href: string }[];
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{hello}</p>
          <h1 className="mt-1 text-[28px] font-semibold tracking-tight md:text-[32px]">
            {data.appliedToday ? `${data.appliedToday} application${data.appliedToday === 1 ? "" : "s"} sent today` : "Ready when you are"}
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            {data.worker.online
              ? `Last run ${timeAgo(data.worker.lastCycleAt)}${data.mode.schedule ? ` · checks every ${data.mode.interval} min` : ""}`
              : "The background worker is offline. Start Applyer with npm run dev."}
          </p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <Button variant="secondary" className="flex-1 sm:flex-none" onClick={() => go("discover", "Looking for new jobs…")} loading={busy === "discover"} disabled={!data.worker.online}>
            <Radar className="size-4" /> Find jobs
          </Button>
          <Button className="flex-1 sm:flex-none" onClick={() => go("run_cycle", "Started: find, tailor, apply")} loading={busy === "run_cycle"} disabled={!data.worker.online || missing.length > 0}>
            <Play className="size-4" /> Run now
          </Button>
        </div>
      </div>

      {missing.length > 0 && (
        <div className="mb-6 rounded-2xl border border-line bg-surface p-4">
          <div className="text-sm font-medium">A couple of things before Applyer can run</div>
          <div className="mt-3 flex flex-wrap gap-2">
            {missing.map((m) => (
              <Link key={m.href + m.label} href={m.href}>
                <Button variant="secondary" size="sm">
                  {m.label} <ArrowRight className="size-3.5" />
                </Button>
              </Link>
            ))}
          </div>
        </div>
      )}

      {data.mode.dryRun && missing.length === 0 && (
        <div className="mb-6 flex flex-col gap-3 rounded-2xl bg-violet-500/10 p-4 text-sm text-violet-900 sm:flex-row sm:items-center sm:justify-between dark:text-violet-200">
          <span>
            <b>Practice mode is on.</b> Applyer fills real forms and saves screenshots but doesn&apos;t submit. Check a few, then turn it off.
          </span>
          <Link href="/settings" className="shrink-0 font-medium underline underline-offset-2">
            Settings
          </Link>
        </div>
      )}

      {data.needsYou > 0 && (
        <Link href="/actions" className="mb-6 flex items-center gap-4 rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-line-strong">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
            <Inbox className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">
              {data.needsYou} application{data.needsYou === 1 ? " needs" : "s need"} you
            </span>
            <span className="block truncate text-[13px] text-muted">Approvals, sign-ins, CAPTCHAs, or sites Applyer can&apos;t finish alone</span>
          </span>
          <ArrowRight className="size-4 text-muted" />
        </Link>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat icon={Send} label="This week" value={data.appliedWeek} sub={`${c.applied ?? 0} all time`} />
        <Stat icon={Inbox} label="Needs you" value={data.needsYou} sub={`${c.awaiting_review ?? 0} to approve`} />
        <Stat icon={Target} label="Matching jobs" value={data.jobs.matched} sub={`${data.jobs.total.toLocaleString()} scanned`} />
        <div className="rounded-2xl border border-line bg-surface p-4 md:p-5">
          <div className="text-[13px] text-muted">Today&apos;s goal</div>
          <div className="mt-2 text-[28px] font-semibold tabular-nums tracking-tight">
            {data.appliedToday}
            <span className="text-base font-normal text-faint"> / {data.goal}</span>
          </div>
          <Progress value={(data.appliedToday / Math.max(1, data.goal)) * 100} className="mt-2" />
          <div className="mt-2 text-xs text-muted">{data.streak ? `${data.streak}-day streak` : "Apply today to start a streak"}</div>
        </div>
      </div>

      <Card title="Activity" padded={false}>
        <ul className="max-h-[420px] divide-y divide-line overflow-y-auto px-5 pb-2 pt-3">
          {data.logs.length === 0 && <li className="py-3 text-sm text-muted">Nothing yet. Press Run now to start.</li>}
          {data.logs.map((l, i) => (
            <li key={i} className="flex gap-3 py-2.5 text-[13px]">
              <span className={cx("mt-1.5 size-1.5 shrink-0 rounded-full", l.level === "error" ? "bg-rose-500" : l.level === "warn" ? "bg-amber-500" : "bg-line-strong")} />
              <span className="min-w-0 flex-1 leading-relaxed">{l.message}</span>
              <span className="shrink-0 text-xs text-faint">{timeAgo(l.created_at)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
