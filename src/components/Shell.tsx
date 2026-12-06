"use client";

import { Bell, Briefcase, Building2, FileText, Flame, Inbox, LayoutDashboard, ListChecks, Rocket, Settings, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type React from "react";
import { useApi, useToasts } from "./hooks";
import { cx } from "./ui";

type Status = {
  worker: { online: boolean; busy: boolean };
  needsYou: number;
  unread: number;
  streak: number;
  mode: { autoApply: boolean; dryRun: boolean; schedule: boolean };
};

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
  const bare = path.startsWith("/onboarding");

  if (bare) return <main className="min-h-screen px-6 py-10">{children}</main>;

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col bg-[#1b1236] text-violet-100">
        <Link href="/" className="flex items-center gap-3 px-6 py-6">
          <div className="brand-gradient flex size-9 items-center justify-center rounded-xl shadow-lg shadow-fuchsia-500/30">
            <Rocket className="size-5 text-white" />
          </div>
          <div>
            <div className="font-display text-lg font-bold leading-tight text-white">Applyer</div>
            <div className="text-[11px] text-violet-300/80">applications on autopilot</div>
          </div>
        </Link>

        <nav className="flex-1 space-y-1 px-3">
          {NAV.map(({ href, label, icon: Icon, badge }) => {
            const active = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={cx(
                  "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all",
                  active ? "brand-gradient text-white shadow-lg shadow-fuchsia-600/25" : "text-violet-200/80 hover:bg-white/5 hover:text-white",
                )}
              >
                <Icon className="size-[18px]" />
                <span className="flex-1">{label}</span>
                {badge && !!data?.needsYou && (
                  <span className={cx("rounded-full px-2 text-[11px] font-bold", active ? "bg-white/25 text-white" : "bg-amber-400 text-amber-950")}>{data.needsYou}</span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="m-3 space-y-3 rounded-2xl bg-white/5 p-4 text-xs">
          {!!data?.streak && (
            <div className="flex items-center gap-2 font-semibold text-orange-300">
              <Flame className="size-4" /> {data.streak}-day streak
            </div>
          )}
          <div className="flex items-center gap-2">
            <span className={cx("size-2 rounded-full", data?.worker.online ? (data.worker.busy ? "animate-pulse bg-fuchsia-400" : "bg-emerald-400") : "bg-violet-400/40")} />
            <span className="text-violet-200/80">{data?.worker.online ? (data.worker.busy ? "Working on applications" : "Ready") : "Worker offline"}</span>
          </div>
          {data && (
            <div className="flex flex-wrap gap-1.5">
              <span className={cx("rounded-full px-2 py-0.5 font-semibold", data.mode.autoApply ? "bg-emerald-400/15 text-emerald-300" : "bg-amber-400/15 text-amber-300")}>
                {data.mode.autoApply ? "Auto-apply" : "Asks first"}
              </span>
              {data.mode.dryRun && <span className="rounded-full bg-fuchsia-400/15 px-2 py-0.5 font-semibold text-fuchsia-300">Dry run</span>}
              {data.mode.schedule && <span className="rounded-full bg-sky-400/15 px-2 py-0.5 font-semibold text-sky-300">Scheduled</span>}
            </div>
          )}
          {!!data?.unread && (
            <Link href="/actions" className="flex items-center gap-1.5 text-violet-300 hover:text-white">
              <Bell className="size-3.5" /> {data.unread} new notification{data.unread === 1 ? "" : "s"}
            </Link>
          )}
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-10 py-9">
        <div className="pop-in mx-auto max-w-6xl" key={path}>
          {children}
        </div>
      </main>

      <div className="fixed bottom-6 right-6 z-[60] space-y-2">
        {toasts.map((t) => (
          <div key={t.id} className={cx("pop-in rounded-xl px-4 py-3 text-sm font-medium shadow-xl", t.kind === "ok" ? "bg-[#1b1236] text-white" : "bg-rose-600 text-white")}>
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
