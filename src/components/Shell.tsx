"use client";

import { Bell, Briefcase, Building2, FileText, Inbox, LayoutDashboard, ListChecks, Settings, Sparkles, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type React from "react";
import { useApi, useToasts } from "./hooks";
import { cx } from "./ui";

type Status = { worker: { online: boolean; busy: boolean }; counts: Record<string, number>; unread: number; mode: { autoApply: boolean; dryRun: boolean; schedule: boolean } };

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/actions", label: "Needs you", icon: Inbox, badge: true },
  { href: "/applications", label: "Applications", icon: ListChecks },
  { href: "/jobs", label: "Jobs", icon: Briefcase },
  { href: "/companies", label: "Companies", icon: Building2 },
  { href: "/resume", label: "Resume", icon: FileText },
  { href: "/profile", label: "Profile", icon: UserRound },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { data } = useApi<Status>("/api/status", { poll: 5000 });
  const toasts = useToasts();
  const needs = data ? (data.counts.awaiting_confirmation ?? 0) + (data.counts.manual_required ?? 0) + (data.counts.ready_manual ?? 0) : 0;

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-zinc-200/80 bg-white">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <div className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
            <Sparkles className="size-4" />
          </div>
          <div>
            <div className="text-[15px] font-semibold leading-tight">Applyer</div>
            <div className="text-[11px] text-zinc-500">autopilot job applications</div>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 px-3">
          {NAV.map(({ href, label, icon: Icon, badge }) => {
            const active = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={cx(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
                  active ? "bg-indigo-50 font-medium text-indigo-700" : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900",
                )}
              >
                <Icon className="size-4" />
                <span className="flex-1">{label}</span>
                {badge && needs > 0 && <span className="rounded-full bg-amber-500 px-1.5 text-[11px] font-semibold text-white">{needs}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="space-y-2 border-t border-zinc-100 p-4 text-xs">
          <div className="flex items-center gap-2">
            <span className={cx("size-2 rounded-full", data?.worker.online ? (data.worker.busy ? "animate-pulse bg-indigo-500" : "bg-emerald-500") : "bg-zinc-300")} />
            <span className="text-zinc-600">{data?.worker.online ? (data.worker.busy ? "Worker running" : "Worker idle") : "Worker offline"}</span>
          </div>
          {data && (
            <div className="flex flex-wrap gap-1">
              <span className={cx("rounded px-1.5 py-0.5", data.mode.autoApply ? "bg-emerald-50 text-emerald-700" : "bg-zinc-100 text-zinc-600")}>
                Auto-apply {data.mode.autoApply ? "on" : "off"}
              </span>
              {data.mode.dryRun && <span className="rounded bg-violet-50 px-1.5 py-0.5 text-violet-700">Dry run</span>}
              {data.mode.schedule && <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-700">Scheduled</span>}
            </div>
          )}
          {!!data?.unread && (
            <Link href="/actions" className="flex items-center gap-1.5 text-zinc-500 hover:text-zinc-800">
              <Bell className="size-3.5" /> {data.unread} new notification{data.unread === 1 ? "" : "s"}
            </Link>
          )}
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-8 py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
      <div className="fixed bottom-5 right-5 z-[60] space-y-2">
        {toasts.map((t) => (
          <div key={t.id} className={cx("rounded-lg px-4 py-2.5 text-sm shadow-lg", t.kind === "ok" ? "bg-zinc-900 text-white" : "bg-red-600 text-white")}>
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
