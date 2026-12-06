"use client";

import { CheckCircle2, Circle, Play, Radar, Send, Target, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { send, toast, useApi } from "@/components/hooks";
import { Button, Card, cx, PageHeader, timeAgo } from "@/components/ui";

type Status = {
  worker: { online: boolean; busy: boolean; lastSeen: string | null; lastCycleAt: string | null };
  counts: Record<string, number>;
  appliedToday: number;
  appliedWeek: number;
  avgAts: number | null;
  jobs: { total: number; matched: number };
  pendingCommands: number;
  logs: { level: string; message: string; created_at: string }[];
  setup: { llm: boolean; resume: boolean; profile: boolean; companies: boolean; email: boolean };
  mode: { autoApply: boolean; dryRun: boolean; schedule: boolean; interval: number };
};

function Stat({ icon: Icon, label, value, sub, tint }: { icon: typeof Send; label: string; value: React.ReactNode; sub?: string; tint: string }) {
  return (
    <div className="rounded-xl border border-zinc-200/80 bg-white p-5">
      <div className="flex items-center gap-2 text-[13px] text-zinc-500">
        <span className={cx("flex size-7 items-center justify-center rounded-lg", tint)}>
          <Icon className="size-4" />
        </span>
        {label}
      </div>
      <div className="mt-3 text-3xl font-semibold tabular-nums tracking-tight">{value}</div>
      {sub && <div className="mt-1 text-xs text-zinc-500">{sub}</div>}
    </div>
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

  if (!data) return <div className="text-sm text-zinc-500">Loading…</div>;
  const c = data.counts;
  const needs = (c.awaiting_confirmation ?? 0) + (c.manual_required ?? 0) + (c.ready_manual ?? 0);
  const steps = [
    { done: data.setup.llm, label: "Connect a free AI provider (Gemini)", href: "/settings" },
    { done: data.setup.profile, label: "Fill in your profile (name, contact, work authorization)", href: "/profile" },
    { done: data.setup.resume, label: "Import your resume and extra projects", href: "/resume" },
    { done: data.setup.companies, label: "Choose companies", href: "/companies" },
    { done: data.setup.email, label: "Optional: Gmail notifications", href: "/settings" },
  ];
  const setupDone = steps.slice(0, 4).every((s) => s.done);

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={
          data.worker.online
            ? `Last full run ${timeAgo(data.worker.lastCycleAt)}${data.mode.schedule ? ` · runs every ${data.mode.interval} min` : " · schedule off"}`
            : "The background worker isn't running. Start it with `npm run dev`."
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => go("discover", "Searching for new jobs…")} loading={busy === "discover"} disabled={!data.worker.online}>
              <Radar className="size-4" /> Find jobs
            </Button>
            <Button onClick={() => go("run_cycle", "Full run started: find → tailor → apply")} loading={busy === "run_cycle"} disabled={!data.worker.online || !setupDone}>
              <Play className="size-4" /> Run now
            </Button>
          </>
        }
      />

      {data.mode.dryRun && data.mode.autoApply && (
        <div className="mb-5 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-900">
          <b>Dry run is on.</b> Applyer fills every form and screenshots it, but doesn&apos;t press submit. Check a few dry runs in{" "}
          <Link href="/applications" className="underline">Applications</Link>, then turn it off in <Link href="/settings" className="underline">Settings</Link>.
        </div>
      )}

      {!setupDone && (
        <Card title="Get set up" description="A few one-time steps before Applyer can apply on its own." className="mb-6">
          <ul className="space-y-2.5">
            {steps.map((s) => (
              <li key={s.label}>
                <Link href={s.href} className="flex items-center gap-3 text-sm hover:text-indigo-700">
                  {s.done ? <CheckCircle2 className="size-5 text-emerald-500" /> : <Circle className="size-5 text-zinc-300" />}
                  <span className={s.done ? "text-zinc-400 line-through" : "text-zinc-800"}>{s.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat icon={Send} label="Applied today" value={data.appliedToday} sub={`${data.appliedWeek} this week · ${c.applied ?? 0} total`} tint="bg-emerald-50 text-emerald-600" />
        <Stat icon={Target} label="Needs you" value={needs} sub={`${c.awaiting_confirmation ?? 0} to confirm · ${(c.manual_required ?? 0) + (c.ready_manual ?? 0)} manual`} tint="bg-amber-50 text-amber-600" />
        <Stat icon={Radar} label="Matching jobs" value={data.jobs.matched} sub={`${data.jobs.total.toLocaleString()} postings scanned`} tint="bg-sky-50 text-sky-600" />
        <Stat icon={TrendingUp} label="Avg. ATS score" value={data.avgAts ?? "—"} sub={`${c.queued ?? 0} queued · ${c.failed ?? 0} failed`} tint="bg-indigo-50 text-indigo-600" />
      </div>

      {needs > 0 && (
        <Link href="/actions" className="mb-6 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900 hover:bg-amber-100/60">
          <span>
            <b>{needs}</b> application{needs === 1 ? "" : "s"} need your input (confirmations, CAPTCHAs or unsupported sites).
          </span>
          <span className="font-medium">Review →</span>
        </Link>
      )}

      <Card title="Activity" description="Live log from the background worker">
        <div className="max-h-[420px] space-y-1 overflow-y-auto font-mono text-xs">
          {data.logs.length === 0 && <div className="text-zinc-400">Nothing yet. Press “Run now” to start.</div>}
          {data.logs.map((l, i) => (
            <div key={i} className="flex gap-3">
              <span className="shrink-0 text-zinc-400">{timeAgo(l.created_at)}</span>
              <span className={l.level === "error" ? "text-red-600" : l.level === "warn" ? "text-amber-700" : "text-zinc-700"}>{l.message}</span>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
