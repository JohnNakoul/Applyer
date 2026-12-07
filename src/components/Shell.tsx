"use client";

import { Briefcase, Building2, FileText, Home, Inbox, ListChecks, Loader2, LogOut, Menu, Puzzle, Settings, Sparkles, UserRound, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type React from "react";
import { useEffect, useState } from "react";
import { useApi, useToasts } from "./hooks";
import { cx } from "./ui";

type Status = {
  worker: { online: boolean; busy: boolean; hosted: boolean };
  needsYou: number;
  setup: { setupDone: boolean };
  mode: { autoApply: boolean; dryRun: boolean };
};

const PRIMARY = [
  { href: "/", label: "Home", icon: Home },
  { href: "/actions", label: "Needs you", icon: Inbox, badge: true },
  { href: "/applications", label: "Applications", icon: ListChecks },
  { href: "/jobs", label: "Jobs", icon: Briefcase },
];
const SECONDARY = [
  { href: "/resume", label: "Resume", icon: FileText },
  { href: "/companies", label: "Companies", icon: Building2 },
  { href: "/profile", label: "Profile", icon: UserRound },
  { href: "/extension", label: "Extension", icon: Puzzle },
  { href: "/settings", label: "Settings", icon: Settings },
];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <span className="flex size-8 items-center justify-center rounded-xl bg-ink text-bg">
        <Sparkles className="size-4" />
      </span>
      <span className="text-[15px] font-semibold tracking-tight">Applyer</span>
    </Link>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { data } = useApi<Status>("/api/status", { poll: 30000 });
  const toasts = useToasts();
  const [moreOpen, setMoreOpen] = useState(false);
  const inSetup = path.startsWith("/setup") || path.startsWith("/login");

  // First launch: walk through setup before anything else.
  // The status above may be from before you finished setup (it refreshes every few seconds), so check again
  // right before sending you back; otherwise finishing setup could bounce you to step 1.
  const [confirmedDone, setConfirmedDone] = useState(false);
  const setupDone = !!data?.setup.setupDone || confirmedDone;
  // Until we know setup is finished, show a loader instead of the page, so a new account never sees the home
  // screen flash before setup opens.
  const holdForSetup = !inSetup && !path.startsWith("/resume/build") && !setupDone;
  useEffect(() => {
    if (!data || setupDone || inSetup || path.startsWith("/resume/build")) return;
    let cancelled = false;
    fetch("/api/status", { cache: "no-store" })
      .then((r) => r.json())
      .then((fresh: Status) => {
        if (cancelled || !fresh?.setup) return;
        if (fresh.setup.setupDone) setConfirmedDone(true);
        else router.replace("/setup");
      })
      .catch(() => setConfirmedDone(true));
    return () => {
      cancelled = true;
    };
  }, [data, setupDone, inSetup, path, router]);

  // Close the mobile menu after navigating.
  const [lastPath, setLastPath] = useState(path);
  if (lastPath !== path) {
    setLastPath(path);
    setMoreOpen(false);
  }

  const toastStack = (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[70] flex flex-col items-center gap-2 px-4 md:inset-x-auto md:bottom-6 md:right-6 md:top-auto md:items-end">
      {toasts.map((t) => (
        <div key={t.id} className={cx("fade-up pointer-events-auto max-w-sm rounded-xl px-4 py-3 text-sm font-medium shadow-lg", t.kind === "ok" ? "bg-ink text-bg" : "bg-rose-600 text-white")}>
          {t.text}
        </div>
      ))}
    </div>
  );

  if (inSetup)
    return (
      <>
        {children}
        {toastStack}
      </>
    );
  if (holdForSetup)
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg">
        <Loader2 className="size-5 animate-spin text-muted" aria-label="Loading" />
      </div>
    );

  const needs = data?.needsYou ?? 0;
  const signOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    location.href = "/login";
  };
  const navLink = (item: (typeof PRIMARY)[number] & { badge?: boolean }) => {
    const active = isActive(path, item.href);
    const Icon = item.icon;
    return (
      <Link
        key={item.href}
        href={item.href}
        className={cx("flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors", active ? "bg-subtle font-medium text-ink" : "text-muted hover:bg-subtle/70 hover:text-ink")}
      >
        <Icon className="size-[18px]" />
        <span className="flex-1">{item.label}</span>
        {item.badge && needs > 0 && <span className="rounded-full bg-accent px-1.5 text-[11px] font-semibold text-white">{needs}</span>}
      </Link>
    );
  };

  return (
    // Home is one screen with no page scroll; other pages scroll normally.
    <div className={cx("flex", path === "/" ? "h-dvh overflow-hidden" : "min-h-dvh")}>
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col overflow-y-auto border-r border-line bg-surface px-3 py-5 md:flex">
        <div className="px-2 pb-6">
          <Logo />
        </div>
        <nav className="space-y-0.5">{PRIMARY.map(navLink)}</nav>
        <div className="my-4 h-px bg-line" />
        <nav className="space-y-0.5">{SECONDARY.map(navLink)}</nav>
        <button onClick={signOut} className="mt-auto mb-2 flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted transition-colors hover:bg-subtle/70 hover:text-ink">
          <LogOut className="size-[18px]" /> Sign out
        </button>
        <div className="rounded-xl bg-subtle px-3 py-2.5 text-xs text-muted">
          <div className="flex items-center gap-2">
            <span className={cx("size-2 rounded-full", data?.worker.online ? (data.worker.busy ? "animate-pulse bg-accent" : "bg-emerald-500") : "bg-faint")} />
            {data?.worker.busy ? "Working…" : data?.worker.online ? "Ready" : "Worker offline"}
          </div>
          {data?.worker.busy && <div className="mt-1">Can take 10 to 20 min. Keeps going if you close the page.</div>}
          {data && !data.worker.busy && (
            <div className="mt-1">
              {data.mode.autoApply ? "Auto-apply on" : "Asks before applying"}
              {data.mode.dryRun && " · practice mode"}
            </div>
          )}
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-bg/85 px-4 py-3 backdrop-blur md:hidden">
          <Logo />
          <span className={cx("size-2 rounded-full", data?.worker.online ? "bg-emerald-500" : "bg-faint")} aria-label={data?.worker.online ? "Ready" : "Offline"} />
        </header>

        <main className={cx("flex-1 px-4 pt-6 md:px-10 md:pt-10", path === "/" ? "flex min-h-0 flex-col pb-24 md:pb-8" : "pb-28 md:pb-12")}>
          <div className={cx("fade-up mx-auto w-full max-w-5xl", path === "/" && "flex min-h-0 flex-1 flex-col")} key={path}>
            {children}
          </div>
        </main>
      </div>

      {/* Mobile bottom tabs */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur md:hidden">
        <div className="grid grid-cols-5">
          {PRIMARY.map((item) => {
            const active = isActive(path, item.href);
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} className={cx("relative flex flex-col items-center gap-1 py-2.5 text-[11px]", active ? "text-ink" : "text-faint")}>
                <Icon className="size-[22px]" strokeWidth={active ? 2.2 : 1.8} />
                {item.label}
                {item.badge && needs > 0 && <span className="absolute right-[22%] top-1.5 size-2 rounded-full bg-accent" />}
              </Link>
            );
          })}
          <button onClick={() => setMoreOpen(true)} className={cx("flex flex-col items-center gap-1 py-2.5 text-[11px]", SECONDARY.some((i) => isActive(path, i.href)) ? "text-ink" : "text-faint")}>
            <Menu className="size-[22px]" strokeWidth={1.8} />
            More
          </button>
        </div>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-50 flex items-end md:hidden">
          <div className="fade-up absolute inset-0 bg-black/30" onClick={() => setMoreOpen(false)} />
          <div className="sheet-up pb-safe relative w-full rounded-t-3xl bg-surface p-3">
            <div className="flex items-center justify-between px-2 pb-2">
              <span className="text-sm font-semibold">More</span>
              <button onClick={() => setMoreOpen(false)} className="rounded-lg p-2 text-muted" aria-label="Close">
                <X className="size-5" />
              </button>
            </div>
            <div className="space-y-0.5 pb-3">
              {SECONDARY.map(navLink)}
              <button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted">
                <LogOut className="size-[18px]" /> Sign out
              </button>
            </div>
          </div>
        </div>
      )}

      {toastStack}
    </div>
  );
}
