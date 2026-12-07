"use client";

/**
 * The sections of the Settings page, shared with first-time setup so both always offer the same options.
 * Each takes the settings being edited and an updater; saving is up to the page.
 */
import { AlertTriangle, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { send } from "./hooks";
import { Button, Chip, cx, Field, Input, OptionCard, Select, TagInput, Toggle } from "./ui";
import type { Settings, TailorMode } from "@/lib/types";

const HOURS = Array.from({ length: 25 }, (_, h) => ({ value: String(h), label: h === 0 || h === 24 ? "midnight" : h === 12 ? "noon" : h < 12 ? `${h} AM` : `${h - 12} PM` }));

type Props = { s: Settings; up: (fn: (x: Settings) => void) => void };

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
const num = (v: string, min = 0) => Math.max(min, Number(v) || 0);

export const MODES: { value: TailorMode; title: string; body: string }[] = [
  { value: "select", title: "Keep my wording", body: "Sends your resume as it is, word for word." },
  { value: "rewrite", title: "Reword bullets", body: "Rewords your bullet points to match the job's language. Facts, layout and length stay the same." },
  { value: "aggressive", title: "Stretch", body: "Also swaps the technologies on your projects and adds the job's skills." },
];

/** Ask first or apply automatically, practice mode, schedule and pace. */
export function ApplySection({ s, up }: Props) {
  return (
    <>
      <div className="grid gap-2.5 md:grid-cols-2">
        <OptionCard on={!s.apply.autoApply} onClick={() => up((x) => (x.apply.autoApply = false))} title="Ask me first" description="Tailors everything, then sends you the resume to approve, skip or edit." />
        <OptionCard on={s.apply.autoApply} onClick={() => up((x) => (x.apply.autoApply = true))} title="Apply automatically" description="Applies on its own. Companies with limits still ask first." />
      </div>
      <div className="mt-6 grid gap-5 md:grid-cols-2">
        <Toggle checked={s.apply.dryRun} onChange={(v) => up((x) => (x.apply.dryRun = v))} label="Practice mode" description="Fills forms and saves screenshots, but doesn't submit." />
        <Toggle checked={s.schedule.enabled} onChange={(v) => up((x) => (x.schedule.enabled = v))} label="Keep going on its own" description="Finds jobs and applies on the schedule below, even when you're offline." />
        <Toggle checked={s.apply.tryOtherSites} onChange={(v) => up((x) => (x.apply.tryOtherSites = v))} label="Try other career sites" description="Use the step-by-step form filler on sites without a dedicated adapter (beta)." />
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Field label="Max applications per day"><Input type="number" min={1} value={s.apply.maxPerDay} onChange={(e) => up((x) => (x.apply.maxPerDay = num(e.target.value, 1)))} /></Field>
        <Field label="Check for new jobs every">
          <Select
            value={String(s.schedule.intervalMinutes)}
            onChange={(e) => up((x) => (x.schedule.intervalMinutes = Number(e.target.value)))}
            options={[30, 60, 120, 180, 360].map((m) => ({ value: String(m), label: m < 60 ? `${m} minutes` : m === 60 ? "hour" : `${m / 60} hours` }))}
          />
        </Field>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Field label="Only between (Eastern time)" hint="When most jobs get posted. Run now works any time.">
          <div className="flex items-center gap-2">
            <Select value={String(s.schedule.activeHours.start)} onChange={(e) => up((x) => (x.schedule.activeHours.start = Number(e.target.value)))} options={HOURS} />
            <span className="text-sm text-muted">and</span>
            <Select value={String(s.schedule.activeHours.end)} onChange={(e) => up((x) => (x.schedule.activeHours.end = Number(e.target.value)))} options={HOURS} />
          </div>
        </Field>
      </div>
    </>
  );
}

/** Today in Eastern time, as YYYY-MM-DD. */
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });

/** Level, countries, role keywords, excluded words, posting age, which companies. */
export function SearchSection({ s, up }: Props) {
  return (
    <>
      <div className="space-y-6">
        <div>
          <div className="mb-2 text-sm font-medium">Level</div>
          <div className="flex flex-wrap gap-2">
            <Chip on={s.search.jobTypes.includes("intern")} onClick={() => up((x) => (x.search.jobTypes = toggle(x.search.jobTypes, "intern")))}>Internships & co-op</Chip>
            <Chip on={s.search.jobTypes.includes("new_grad")} onClick={() => up((x) => (x.search.jobTypes = toggle(x.search.jobTypes, "new_grad")))}>New grad</Chip>
            <Chip on={s.search.jobTypes.includes("any")} onClick={() => up((x) => (x.search.jobTypes = toggle(x.search.jobTypes, "any")))}>Any level</Chip>
          </div>
        </div>
        <div>
          <div className="mb-2 text-sm font-medium">Where</div>
          <div className="flex flex-wrap gap-2">
            {(["US", "Canada", "Remote"] as const).map((c) => (
              <Chip key={c} on={s.search.countries.includes(c)} onClick={() => up((x) => (x.search.countries = toggle(x.search.countries, c)))}>
                {c === "US" ? "United States" : c}
              </Chip>
            ))}
          </div>
        </div>
        <Field label="Roles (job title must contain one)"><TagInput value={s.search.roleKeywords} onChange={(v) => up((x) => (x.search.roleKeywords = v))} /></Field>
        <Field label="Skip titles containing"><TagInput value={s.search.excludeKeywords} onChange={(v) => up((x) => (x.search.excludeKeywords = v))} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Only jobs posted in the last (days)" hint="0 means no limit"><Input type="number" min={0} value={s.search.postedWithinDays} onChange={(e) => up((x) => (x.search.postedWithinDays = num(e.target.value)))} /></Field>
          <Field label="Jobs from job lists and LinkedIn">
            <Select
              value={s.search.companyScope}
              onChange={(e) => up((x) => (x.search.companyScope = e.target.value as "selected" | "all"))}
              options={[
                { value: "selected", label: "Only at my companies" },
                { value: "all", label: "At any company" },
              ]}
            />
          </Field>
        </div>
        <div>
          <Toggle
            checked={!!s.search.notBefore}
            onChange={(v) => up((x) => (x.search.notBefore = v ? today() : ""))}
            label="Start fresh"
            description={
              s.search.notBefore
                ? `Only jobs posted on or after ${s.search.notBefore}. Older postings are skipped even if they're within the last ${s.search.postedWithinDays || "few"} days.`
                : "Off: Applyer also applies to jobs posted before today (within the limit above)."
            }
          />
          {s.search.notBefore && (
            <div className="mt-3 max-w-[12rem]">
              <Input type="date" value={s.search.notBefore} max={today()} onChange={(e) => up((x) => (x.search.notBefore = e.target.value || ""))} aria-label="Start date" />
            </div>
          )}
        </div>
      </div>
    </>
  );
}

/** Where Applyer looks for jobs. */
export function SourcesSection({ s, up }: Props) {
  return (
    <>
      <div className="grid gap-5 md:grid-cols-2">
        <Toggle checked={s.search.sources.companyBoards} onChange={(v) => up((x) => (x.search.sources.companyBoards = v))} label="Company job boards" description="Greenhouse, Lever, Ashby and Workday" />
        <Toggle checked={s.search.sources.portals} onChange={(v) => up((x) => (x.search.sources.portals = v))} label="Big-tech career sites" description="Google, Amazon, Meta, Microsoft and Apple, when selected" />
        <Toggle checked={s.search.sources.simplifyInternships} onChange={(v) => up((x) => (x.search.sources.simplifyInternships = v))} label="Internship list" description="SimplifyJobs, updated daily" />
        <Toggle checked={s.search.sources.simplifyNewGrad} onChange={(v) => up((x) => (x.search.sources.simplifyNewGrad = v))} label="New-grad list" description="SimplifyJobs, updated daily" />
        <Toggle checked={s.search.sources.adzuna} onChange={(v) => up((x) => (x.search.sources.adzuna = v))} label="Adzuna" description="Every field: sales, finance, health, marketing…" />
        <Toggle checked={s.search.sources.linkedin} onChange={(v) => up((x) => (x.search.sources.linkedin = v))} label="LinkedIn Easy Apply" description="Uses your signed-in LinkedIn account" />
      </div>
      {s.search.sources.linkedin && (
        <div className="mt-5 flex gap-3 rounded-xl bg-amber-500/10 p-4 text-[13px] leading-relaxed text-amber-800 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>
            LinkedIn restricts accounts that apply too quickly. Applyer goes slowly and caps LinkedIn applications per day.{" "}
            Install the <Link href="/extension" className="font-medium underline">Chrome extension</Link> and sign in to LinkedIn first.
            <div className="mt-3 max-w-[12rem]">
              <Input type="number" min={1} max={50} value={s.apply.linkedinMaxPerDay} onChange={(e) => up((x) => (x.apply.linkedinMaxPerDay = num(e.target.value, 1)))} aria-label="LinkedIn applications per day" />
              <div className="mt-1 text-xs">LinkedIn applications per day</div>
            </div>
          </div>
        </div>
      )}
      {s.search.sources.adzuna && !s.search.adzuna.managed && (
        <div className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
          <Field label="Adzuna app ID" hint={<a href="https://developer.adzuna.com/signup" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">Get a free key <ExternalLink className="size-3" /></a>}>
            <Input value={s.search.adzuna.appId} onChange={(e) => up((x) => (x.search.adzuna.appId = e.target.value))} />
          </Field>
          <Field label="Adzuna app key"><Input type="password" value={s.search.adzuna.appKey} onChange={(e) => up((x) => (x.search.adzuna.appKey = e.target.value))} autoComplete="off" /></Field>
        </div>
      )}
    </>
  );
}

/** How each resume is tailored. */
export function TailoringSection({ s, up }: Props) {
  return (
    <>
      <Toggle checked={s.tailoring.enabled} onChange={(v) => up((x) => (x.tailoring.enabled = v))} label="Tailor my resume for each job" description="Off: always send your main resume unchanged." />
      <div className={cx("mt-6 space-y-6", !s.tailoring.enabled && "pointer-events-none opacity-45")}>
        <div className="grid gap-2.5 md:grid-cols-3">
          {MODES.map((m) => (
            <OptionCard key={m.value} on={s.tailoring.mode === m.value} onClick={() => up((x) => (x.tailoring.mode = m.value))} title={m.title} description={m.body} />
          ))}
        </div>
        {(s.tailoring.mode === "aggressive" || s.tailoring.swapTechnologies || s.tailoring.addMissingSkills) && (
          <div className="flex gap-3 rounded-xl bg-amber-500/10 p-4 text-[13px] leading-relaxed text-amber-800 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            Your resume may list technologies you haven&apos;t used. Interviewers often ask about them, so be ready to talk about anything it claims.
          </div>
        )}
        <div className="max-w-xs">
          <Field label="Target ATS score" hint="Applyer re-tailors until your resume reaches this keyword score (0-100).">
            <Input type="number" min={0} max={100} value={s.tailoring.minAtsScore} onChange={(e) => up((x) => (x.tailoring.minAtsScore = num(e.target.value)))} />
          </Field>
        </div>
        <p className="-mt-2 text-[13px] text-muted">Only the wording of bullet points changes: same sections, same order, same items and the same number of bullets, so it stays one page. Jobs that haven&apos;t started yet keep their bullets exactly as written.</p>
        <div className="grid gap-5 md:grid-cols-2">
          <Toggle checked={s.tailoring.swapTechnologies} onChange={(v) => up((x) => (x.tailoring.swapTechnologies = v))} label="Swap technologies to match the job" />
          <Toggle checked={s.tailoring.addMissingSkills} onChange={(v) => up((x) => (x.tailoring.addMissingSkills = v))} label="Add the job's skills to my skills list" />
          <Toggle checked={s.tailoring.includeSummary} onChange={(v) => up((x) => (x.tailoring.includeSummary = v))} label="Add a short summary at the top" />
          <Toggle checked={s.tailoring.onePage} onChange={(v) => up((x) => (x.tailoring.onePage = v))} label="Keep it to one page" />
          <Toggle checked={!!s.tailoring.swapItems} onChange={(v) => up((x) => (x.tailoring.swapItems = v))} label="Swap in more relevant projects" description="Uses extra projects or experiences you added on the Resume page when they fit the job better." />
        </div>
      </div>
    </>
  );
}

/** Email notifications. */
export function NotificationsSection({ s, up }: Props) {
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const testEmail = async () => {
    setTesting(true);
    setResult(null);
    try {
      const r = await send<{ to: string }>("/api/email", "POST", { to: s.notifications.to });
      setResult({ ok: true, text: `Sent to ${r.to}. If it isn't in your inbox within a minute, check Spam and click "Not spam".` });
    } catch (e) {
      setResult({ ok: false, text: String(e instanceof Error ? e.message : e) });
    } finally {
      setTesting(false);
    }
  };
  return (
    <>
      <Toggle checked={s.notifications.emailEnabled} onChange={(v) => up((x) => (x.notifications.emailEnabled = v))} label="Send me emails" />
      <div className={cx("mt-6 space-y-5", !s.notifications.emailEnabled && "pointer-events-none opacity-45")}>
        <div className="max-w-sm">
          <Field label="Send to" hint="Leave empty to use your account email.">
            <Input type="email" value={s.notifications.to} onChange={(e) => up((x) => (x.notifications.to = e.target.value))} placeholder="you@example.com" />
          </Field>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Toggle checked={s.notifications.onConfirm} onChange={(v) => up((x) => (x.notifications.onConfirm = v))} label="Approvals" />
          <Toggle checked={s.notifications.onManual} onChange={(v) => up((x) => (x.notifications.onManual = v))} label="Needs you" />
          <Toggle checked={s.notifications.onFailed} onChange={(v) => up((x) => (x.notifications.onFailed = v))} label="Problems" />
          <Toggle checked={s.notifications.onApplied} onChange={(v) => up((x) => (x.notifications.onApplied = v))} label="Every application" />
          <Toggle checked={s.notifications.weeklySummary !== false} onChange={(v) => up((x) => (x.notifications.weeklySummary = v))} label="Weekly summary" description="Monday morning: applications sent, what waits on you, and low matches." />
        </div>
        <div>
          <Button variant="secondary" loading={testing} onClick={testEmail}>
            Send a test email
          </Button>
          {result && (
            <p className={cx("mt-3 rounded-xl px-3 py-2 text-[13px]", result.ok ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300" : "bg-rose-500/10 text-rose-700 dark:text-rose-400")}>
              {result.ok ? result.text : `Couldn't send: ${result.text}`}
            </p>
          )}
        </div>
      </div>
    </>
  );
}
