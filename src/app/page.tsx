"use client";

import { ArrowRight, FlaskConical, Inbox, KeyRound, Loader2, Play, Radar, Send, Target, Wrench } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { send, toast, useApi } from "@/components/hooks";
import { Button, cx, Loading, Progress, timeAgo } from "@/components/ui";

type Status = {
  worker: { online: boolean; busy: boolean; lastCycleAt: string | null };
  counts: Record<string, number>;
  appliedToday: number;
  appliedWeek: number;
  jobs: { total: number; matched: number };
  needsYou: number;
  streak: number;
  goal: number;
  logs: { level: string; message: string; created_at: string }[];
  setup: { llm: boolean; resume: boolean; profile: boolean };
  mode: { autoApply: boolean; dryRun: boolean; schedule: boolean; interval: number };
  aiExhausted?: boolean;
};

function Stat({ icon: Icon, label, value, sub }: { icon: typeof Send; label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-4 py-3.5">
      <div className="flex items-center gap-1.5 text-xs text-muted">
        <Icon className="size-3.5" /> {label}
      </div>
      <div className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{value}</div>
      {sub && <div className="truncate text-xs text-muted">{sub}</div>}
    </div>
  );
}

/** A small, tappable notice in the single row under the header. */
function Notice({ href, icon: Icon, tone, children }: { href: string; icon: typeof Send; tone: "accent" | "violet" | "amber"; children: React.ReactNode }) {
  const tones = {
    accent: "bg-accent-soft text-accent-ink",
    violet: "bg-violet-500/10 text-violet-800 dark:text-violet-200",
    amber: "bg-amber-500/12 text-amber-800 dark:text-amber-300",
  };
  return (
    <Link href={href} className={cx("inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-opacity hover:opacity-80", tones[tone])}>
      <Icon className="size-3.5" /> {children} <ArrowRight className="size-3" />
    </Link>
  );
}

export default function Home() {
  const { data, reload } = useApi<Status>("/api/status", { poll: 15000 });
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
  const missing = [!data.setup.llm && "AI", !data.setup.resume && "resume", !data.setup.profile && "profile"].filter(Boolean) as string[];
  const missingHref = !data.setup.llm ? "/settings#ai" : !data.setup.resume ? "/resume" : !data.setup.profile ? "/profile" : "/settings";
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    // Fills the screen the Shell gives it (no page scroll): the activity list takes what's left and scrolls on its own.
    <div className="flex min-h-0 flex-1 flex-col gap-3 md:gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] text-muted">{hello}</p>
          <h1 className="text-2xl font-semibold tracking-tight md:text-[28px]">
            {data.appliedToday ? `${data.appliedToday} sent today` : "Ready when you are"}
          </h1>
          <p className="mt-0.5 text-[13px] text-muted">
            {data.worker.online ? `Last run ${timeAgo(data.worker.lastCycleAt)}${data.mode.schedule ? " · runs on its own" : ""}` : "Background worker offline"}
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

      {(missing.length > 0 || data.mode.dryRun || data.needsYou > 0 || data.worker.busy || data.aiExhausted) && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
          {data.aiExhausted && (
            <Notice href="/settings#ai" icon={KeyRound} tone="amber">
              The shared AI is used up for now. Add your own key (Gemini is free)
            </Notice>
          )}
          {data.worker.busy && (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-subtle px-3 py-1.5 text-[13px] font-medium text-muted">
              <Loader2 className="size-3.5 animate-spin" /> Working. Finding and checking jobs can take 10 to 20 minutes; you can close this page.
            </span>
          )}
          {missing.length > 0 && (
            <Notice href={missingHref} icon={Wrench} tone="amber">
              Finish setup: {missing.join(", ")}
            </Notice>
          )}
          {data.needsYou > 0 && (
            <Notice href="/actions" icon={Inbox} tone="accent">
              {data.needsYou} need{data.needsYou === 1 ? "s" : ""} you
            </Notice>
          )}
          {data.mode.dryRun && (
            <Notice href="/settings" icon={FlaskConical} tone="violet">
              Practice mode: nothing is submitted
            </Notice>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat icon={Send} label="This week" value={data.appliedWeek} sub={`${data.counts.applied ?? 0} all time`} />
        <Stat icon={Inbox} label="Needs you" value={data.needsYou} sub={`${data.counts.awaiting_review ?? 0} to approve`} />
        <Stat icon={Target} label="Matching jobs" value={data.jobs.matched} sub={`${data.jobs.total.toLocaleString()} scanned`} />
        <div className="rounded-2xl border border-line bg-surface px-4 py-3.5">
          <div className="text-xs text-muted">Today&apos;s goal</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">
            {data.appliedToday}
            <span className="text-sm font-normal text-faint"> / {data.goal}</span>
          </div>
          <Progress value={(data.appliedToday / Math.max(1, data.goal)) * 100} className="mt-1.5" />
          <div className="mt-1 truncate text-xs text-muted">{data.streak ? `${data.streak}-day streak` : "Start a streak today"}</div>
        </div>
      </div>

      <section className="flex min-h-0 flex-1 flex-col rounded-2xl border border-line bg-surface">
        <div className="flex items-center justify-between px-5 pb-1 pt-4">
          <h2 className="text-[15px] font-semibold tracking-tight">Activity</h2>
          <Link href="/applications" className="text-[13px] text-accent hover:underline">
            See all
          </Link>
        </div>
        {/* No scrollbar: show what fits, fade the edge, full history is on Applications. */}
        <ul className="min-h-0 flex-1 divide-y divide-line overflow-hidden px-5 pb-2 [mask-image:linear-gradient(to_bottom,black_80%,transparent)]">
          {data.logs.length === 0 && <li className="py-3 text-sm text-muted">Nothing yet. Press Run now to start.</li>}
          {data.logs.map((l, i) => (
            <li key={i} className="flex gap-3 py-2.5 text-[13px]">
              <span className={cx("mt-1.5 size-1.5 shrink-0 rounded-full", l.level === "error" ? "bg-rose-500" : l.level === "warn" ? "bg-amber-500" : "bg-line-strong")} />
              <span className="min-w-0 flex-1 leading-relaxed">{l.message}</span>
              <span className="shrink-0 text-xs text-faint">{timeAgo(l.created_at)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
