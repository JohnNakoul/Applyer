"use client";

import { ArrowRight, CheckCircle2, Circle, Flame, Inbox, Play, Radar, Send, Sparkles, Target } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { send, toast, useApi } from "@/components/hooks";
import { Button, Card, cx, timeAgo } from "@/components/ui";
import { majorById } from "@/lib/catalog";

type Status = {
  worker: { online: boolean; busy: boolean; lastSeen: string | null; lastCycleAt: string | null };
  counts: Record<string, number>;
  appliedToday: number;
  appliedWeek: number;
  avgAts: number | null;
  jobs: { total: number; matched: number };
  needsYou: number;
  streak: number;
  goal: number;
  logs: { level: string; message: string; created_at: string }[];
  career: { onboarded: boolean; major: string; customMajor?: string; tracks: string[] };
  setup: { onboarded: boolean; llm: boolean; resume: boolean; profile: boolean; companies: boolean; email: boolean };
  mode: { autoApply: boolean; dryRun: boolean; schedule: boolean; interval: number };
};

function Tile({ icon: Icon, label, value, sub, className }: { icon: typeof Send; label: string; value: React.ReactNode; sub?: string; className: string }) {
  return (
    <div className={cx("relative overflow-hidden rounded-2xl p-5 text-white shadow-lg", className)}>
      <Icon className="absolute -right-3 -top-3 size-24 opacity-15" />
      <div className="text-[13px] font-semibold text-white/85">{label}</div>
      <div className="mt-2 font-display text-4xl font-bold tabular-nums">{value}</div>
      {sub && <div className="mt-1 text-xs text-white/80">{sub}</div>}
    </div>
  );
}

function GoalRing({ done, goal }: { done: number; goal: number }) {
  const pct = Math.min(1, goal ? done / goal : 0);
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 80 80" className="size-24 -rotate-90">
      <defs>
        <linearGradient id="ring" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stopColor="#7c3aed" />
          <stop offset="60%" stopColor="#db2777" />
          <stop offset="100%" stopColor="#f97316" />
        </linearGradient>
      </defs>
      <circle cx="40" cy="40" r={r} fill="none" stroke="#ede9fe" strokeWidth="9" />
      <circle cx="40" cy="40" r={r} fill="none" stroke="url(#ring)" strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: "stroke-dashoffset .6s" }} />
    </svg>
  );
}

export default function Dashboard() {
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

  if (!data) return <div className="text-sm text-violet-900/60">Loading…</div>;
  const c = data.counts;
  const major = majorById(data.career.major);
  const steps = [
    { done: data.setup.onboarded, label: "Pick your major and where you want to apply", href: "/onboarding" },
    { done: data.setup.llm, label: "Connect a free AI provider (Gemini)", href: "/settings" },
    { done: data.setup.profile, label: "Fill in your profile: contact, work authorization", href: "/profile" },
    { done: data.setup.resume, label: "Import your resume and extra projects", href: "/resume" },
    { done: data.setup.email, label: "Optional: Gmail notifications", href: "/settings" },
  ];
  const ready = steps.slice(0, 4).every((s) => s.done);
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-sm font-semibold text-fuchsia-700">{hello}</div>
          <h1 className="font-display text-4xl font-bold tracking-tight text-violet-950">
            {data.appliedToday > 0 ? (
              <>
                <span className="brand-text">{data.appliedToday}</span> sent today
              </>
            ) : (
              "Let's get you hired"
            )}
          </h1>
          <p className="mt-1.5 text-sm text-violet-900/60">
            {major && data.career.onboarded ? `${major.id === "other" ? data.career.customMajor : major.label} · ` : ""}
            {data.worker.online ? `last run ${timeAgo(data.worker.lastCycleAt)}${data.mode.schedule ? `, every ${data.mode.interval} min` : ""}` : "Worker offline: start it with npm run dev"}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => go("discover", "Looking for new jobs…")} loading={busy === "discover"} disabled={!data.worker.online}>
            <Radar className="size-4" /> Find jobs
          </Button>
          <Button onClick={() => go("run_cycle", "Running: find, tailor, apply")} loading={busy === "run_cycle"} disabled={!data.worker.online || !ready}>
            <Play className="size-4" /> Run now
          </Button>
        </div>
      </div>

      {data.mode.dryRun && data.mode.autoApply && ready && (
        <div className="mb-5 flex items-center gap-3 rounded-2xl border border-fuchsia-200 bg-fuchsia-50 px-4 py-3 text-sm text-fuchsia-950">
          <Sparkles className="size-4 shrink-0 text-fuchsia-600" />
          <span>
            <b>Dry run is on.</b> Applyer fills every form and takes a screenshot but doesn&apos;t press submit. Check a few in{" "}
            <Link href="/applications" className="font-semibold underline">Applications</Link>, then turn it off in <Link href="/settings" className="font-semibold underline">Settings</Link>.
          </span>
        </div>
      )}

      {!ready && (
        <Card title="Get set up" description="A few one-time steps, then Applyer runs on its own." className="mb-6">
          <ul className="grid gap-2 md:grid-cols-2">
            {steps.map((s) => (
              <li key={s.label}>
                <Link href={s.href} className={cx("flex items-center gap-3 rounded-xl border px-4 py-3 text-sm transition-all", s.done ? "border-transparent bg-emerald-50/60" : "border-violet-100 hover:-translate-y-0.5 hover:border-fuchsia-300 hover:shadow-md")}>
                  {s.done ? <CheckCircle2 className="size-5 text-emerald-500" /> : <Circle className="size-5 text-violet-300" />}
                  <span className={cx("flex-1", s.done ? "text-violet-900/40 line-through" : "font-medium text-violet-950")}>{s.label}</span>
                  {!s.done && <ArrowRight className="size-4 text-fuchsia-500" />}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mb-6 grid gap-4 lg:grid-cols-[1fr_1fr_1fr_1.25fr]">
        <Tile icon={Send} label="Sent this week" value={data.appliedWeek} sub={`${c.applied ?? 0} all time`} className="bg-gradient-to-br from-emerald-400 to-teal-600 shadow-emerald-500/20" />
        <Tile icon={Inbox} label="Needs you" value={data.needsYou} sub={`${c.awaiting_review ?? 0} to approve · ${(c.manual_required ?? 0) + (c.ready_manual ?? 0)} manual`} className="bg-gradient-to-br from-amber-400 to-orange-500 shadow-orange-500/20" />
        <Tile icon={Target} label="Matching jobs" value={data.jobs.matched} sub={`${data.jobs.total.toLocaleString()} scanned · avg ATS ${data.avgAts ?? "–"}`} className="bg-gradient-to-br from-violet-500 to-fuchsia-600 shadow-fuchsia-500/20" />
        <div className="flex items-center gap-4 rounded-2xl border border-violet-100 bg-white p-4 shadow-sm">
          <div className="relative">
            <GoalRing done={data.appliedToday} goal={data.goal} />
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-xl font-bold text-violet-950">{data.appliedToday}</span>
              <span className="text-[10px] font-semibold text-violet-900/50">of {data.goal}</span>
            </div>
          </div>
          <div>
            <div className="text-sm font-semibold text-violet-950">Today&apos;s goal</div>
            <div className="mt-1 flex items-center gap-1 text-sm font-semibold text-orange-600">
              <Flame className="size-4" /> {data.streak ? `${data.streak}-day streak` : "Start a streak"}
            </div>
            <div className="mt-1 text-xs text-violet-900/50">{data.appliedToday >= data.goal ? "Goal hit. Nice." : `${data.goal - data.appliedToday} to go`}</div>
          </div>
        </div>
      </div>

      {data.needsYou > 0 && (
        <Link href="/actions" className="mb-6 flex items-center justify-between rounded-2xl bg-[#1b1236] px-5 py-4 text-sm text-white shadow-lg transition-transform hover:-translate-y-0.5">
          <span className="flex items-center gap-3">
            <span className="flex size-8 items-center justify-center rounded-xl bg-amber-400 font-bold text-amber-950">{data.needsYou}</span>
            application{data.needsYou === 1 ? " is" : "s are"} waiting on you: approvals, CAPTCHAs or sites without auto-apply.
          </span>
          <span className="font-semibold text-amber-300">Review →</span>
        </Link>
      )}

      <Card title="Activity">
        <div className="max-h-[380px] space-y-1.5 overflow-y-auto font-mono text-xs">
          {data.logs.length === 0 && <div className="text-violet-900/40">Nothing yet. Press Run now to start.</div>}
          {data.logs.map((l, i) => (
            <div key={i} className="flex gap-3">
              <span className="w-16 shrink-0 text-violet-900/35">{timeAgo(l.created_at)}</span>
              <span className={l.level === "error" ? "text-rose-600" : l.level === "warn" ? "text-amber-700" : "text-violet-950/80"}>{l.message}</span>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
