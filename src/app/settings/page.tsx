"use client";

import { AlertTriangle, ExternalLink, Save } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { send, toast, useApi } from "@/components/hooks";
import { Button, Card, Chip, cx, Field, Input, Loading, OptionCard, PageHeader, Select, TagInput, Toggle } from "@/components/ui";
import { majorById } from "@/lib/catalog";
import type { LlmProvider, Settings, TailorMode } from "@/lib/types";

type Providers = Record<LlmProvider, { label: string; baseURL: string; defaultModel: string; keyUrl?: string; free?: boolean }>;

const MODES: { value: TailorMode; title: string; body: string }[] = [
  { value: "select", title: "Pick only", body: "Chooses your most relevant experiences and bullets, word for word." },
  { value: "rewrite", title: "Pick and reword", body: "Also rewords bullets to match the job's language. Facts stay true." },
  { value: "aggressive", title: "Stretch", body: "Also swaps the technologies on your projects and adds the job's skills." },
];

export default function SettingsPage() {
  const { data, setData } = useApi<Settings>("/api/settings");
  const [providers, setProviders] = useState<Providers | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    send<Providers>("/api/llm", "POST", { action: "providers" }).then(setProviders).catch(() => {});
  }, []);

  if (!data || !providers) return <Loading />;
  const s = data;
  const up = (fn: (x: Settings) => void) => {
    const c = structuredClone(s);
    fn(c);
    setData(c);
    setDirty(true);
  };
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const num = (v: string, min = 0) => Math.max(min, Number(v) || 0);

  const save = async () => {
    setBusy("save");
    try {
      setData(await send<Settings>("/api/settings", "PUT", s));
      setDirty(false);
      toast("Settings saved");
    } catch (e) {
      toast(String(e), "error");
    } finally {
      setBusy(null);
    }
  };
  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      toast(String(e instanceof Error ? e.message : e).slice(0, 200), "error");
    } finally {
      setBusy(null);
    }
  };

  const prov = providers[s.llm.provider];
  const major = majorById(s.career.major);

  return (
    <>
      <PageHeader
        title="Settings"
        actions={
          <Button onClick={save} loading={busy === "save"} disabled={!dirty}>
            <Save className="size-4" /> {dirty ? "Save changes" : "Saved"}
          </Button>
        }
      />
      <div className="space-y-5">
        <Card
          title="Career focus"
          actions={
            <Link href="/setup">
              <Button size="sm" variant="secondary">Run setup again</Button>
            </Link>
          }
        >
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-lg">{major?.emoji}</span>
            <span className="font-medium">{major?.id === "other" ? s.career.customMajor : major?.label}</span>
            <span className="text-muted">·</span>
            {s.career.tracks.map((t) => (
              <span key={t} className="rounded-full bg-subtle px-2.5 py-0.5 text-xs">{major?.tracks.find((x) => x.id === t)?.label ?? t}</span>
            ))}
          </div>
        </Card>

        <Card title="How Applyer applies">
          <div className="grid gap-2.5 md:grid-cols-2">
            <OptionCard on={!s.apply.autoApply} onClick={() => up((x) => (x.apply.autoApply = false))} title="Ask me first" description="Tailors everything, then sends you the resume to approve, skip or edit." />
            <OptionCard on={s.apply.autoApply} onClick={() => up((x) => (x.apply.autoApply = true))} title="Apply automatically" description="Applies on its own. Companies with limits still ask first." />
          </div>
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <Toggle checked={s.apply.dryRun} onChange={(v) => up((x) => (x.apply.dryRun = v))} label="Practice mode" description="Fills forms and saves screenshots, but doesn't submit." />
            <Toggle checked={s.schedule.enabled} onChange={(v) => up((x) => (x.schedule.enabled = v))} label="Keep going on its own" description="Finds jobs and applies every few hours, even when you're offline." />
            <Toggle checked={s.apply.tryOtherSites} onChange={(v) => up((x) => (x.apply.tryOtherSites = v))} label="Try other career sites" description="Use the step-by-step form filler on sites without a dedicated adapter (beta)." />
            <Toggle checked={!s.apply.headless} onChange={(v) => up((x) => (x.apply.headless = !v))} label="Show the browser while applying" description="Useful for watching or troubleshooting." />
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <Field label="Max applications per day"><Input type="number" min={1} value={s.apply.maxPerDay} onChange={(e) => up((x) => (x.apply.maxPerDay = num(e.target.value, 1)))} /></Field>
            <Field label="Pause between applications (sec)"><Input type="number" min={0} value={s.apply.delaySeconds} onChange={(e) => up((x) => (x.apply.delaySeconds = num(e.target.value)))} /></Field>
            <Field label="Check for jobs every (hours)" hint="The site runs every 3 hours at most."><Input type="number" min={3} value={Math.round(s.schedule.intervalMinutes / 60)} onChange={(e) => up((x) => (x.schedule.intervalMinutes = num(e.target.value, 3) * 60))} /></Field>
          </div>
        </Card>

        <Card title="What to apply to">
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
          </div>
        </Card>

        <Card title="Where to look">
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
                <Link href="/accounts" className="font-medium underline">Sign in to LinkedIn</Link> first.
                <div className="mt-3 max-w-[12rem]">
                  <Input type="number" min={1} max={50} value={s.apply.linkedinMaxPerDay} onChange={(e) => up((x) => (x.apply.linkedinMaxPerDay = num(e.target.value, 1)))} aria-label="LinkedIn applications per day" />
                  <div className="mt-1 text-xs">LinkedIn applications per day</div>
                </div>
              </div>
            </div>
          )}
          {s.search.sources.adzuna && (
            <div className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
              <Field label="Adzuna app ID" hint={<a href="https://developer.adzuna.com/signup" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">Get a free key <ExternalLink className="size-3" /></a>}>
                <Input value={s.search.adzuna.appId} onChange={(e) => up((x) => (x.search.adzuna.appId = e.target.value))} />
              </Field>
              <Field label="Adzuna app key"><Input type="password" value={s.search.adzuna.appKey} onChange={(e) => up((x) => (x.search.adzuna.appKey = e.target.value))} autoComplete="off" /></Field>
            </div>
          )}
        </Card>

        <Card title="Resume tailoring">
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
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Max experiences"><Input type="number" min={0} value={s.tailoring.maxExperiences} onChange={(e) => up((x) => (x.tailoring.maxExperiences = num(e.target.value)))} /></Field>
              <Field label="Max projects"><Input type="number" min={0} value={s.tailoring.maxProjects} onChange={(e) => up((x) => (x.tailoring.maxProjects = num(e.target.value)))} /></Field>
              <Field label="Bullets per item"><Input type="number" min={1} value={s.tailoring.maxBulletsPerItem} onChange={(e) => up((x) => (x.tailoring.maxBulletsPerItem = num(e.target.value, 1)))} /></Field>
              <Field label="Target ATS score"><Input type="number" min={0} max={100} value={s.tailoring.minAtsScore} onChange={(e) => up((x) => (x.tailoring.minAtsScore = num(e.target.value)))} /></Field>
            </div>
            <div className="grid gap-5 md:grid-cols-2">
              <Toggle checked={s.tailoring.swapTechnologies} onChange={(v) => up((x) => (x.tailoring.swapTechnologies = v))} label="Swap technologies to match the job" />
              <Toggle checked={s.tailoring.addMissingSkills} onChange={(v) => up((x) => (x.tailoring.addMissingSkills = v))} label="Add the job's skills to my skills list" />
              <Toggle checked={s.tailoring.includeSummary} onChange={(v) => up((x) => (x.tailoring.includeSummary = v))} label="Add a short summary at the top" />
              <Toggle checked={s.tailoring.onePage} onChange={(v) => up((x) => (x.tailoring.onePage = v))} label="Keep it to one page" />
            </div>
            <p className="text-[13px] text-muted">
              Template and cover letter options are on the <Link href="/resume" className="text-accent hover:underline">Resume</Link> page.
            </p>
          </div>
        </Card>

        {s.llm.managed ? (
          <Card title="AI" description="Applyer's AI is provided by this site. Nothing to set up." />
        ) : (
        <Card title="AI provider" description="Reads your resume, tailors it and answers application questions.">
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="Provider">
              <Select
                value={s.llm.provider}
                onChange={(e) =>
                  up((x) => {
                    const p = e.target.value as LlmProvider;
                    x.llm = { provider: p, model: providers[p].defaultModel, apiKey: "" };
                  })
                }
                options={Object.entries(providers).map(([value, p]) => ({ value, label: p.label }))}
              />
            </Field>
            <Field
              label="API key"
              hint={
                prov.keyUrl && (
                  <a href={prov.keyUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
                    Get a key <ExternalLink className="size-3" />
                  </a>
                )
              }
            >
              <Input type="password" value={s.llm.apiKey} onChange={(e) => up((x) => (x.llm.apiKey = e.target.value))} placeholder={s.llm.provider === "ollama" ? "Not needed" : "Paste key"} autoComplete="off" />
            </Field>
            <Field
              label="Model"
              hint={
                <button className="text-accent hover:underline" onClick={() => run("models", async () => setModels((await send<{ models: string[] }>("/api/llm", "POST", { action: "models", llm: s.llm })).models))}>
                  {busy === "models" ? "Loading…" : "Show available models"}
                </button>
              }
            >
              <Input list="models" value={s.llm.model} onChange={(e) => up((x) => (x.llm.model = e.target.value))} />
              <datalist id="models">{models.map((m) => <option key={m} value={m} />)}</datalist>
            </Field>
            {s.llm.provider === "custom" && (
              <Field label="Base URL (OpenAI-compatible)" className="md:col-span-3">
                <Input value={s.llm.baseURL || ""} onChange={(e) => up((x) => (x.llm.baseURL = e.target.value))} />
              </Field>
            )}
          </div>
          <Button
            className="mt-4"
            variant="secondary"
            loading={busy === "llm"}
            onClick={() => run("llm", async () => toast(`Connected: ${(await send<{ reply: string }>("/api/llm", "POST", { action: "test", llm: s.llm })).reply}`))}
          >
            Test connection
          </Button>
        </Card>
        )}

        <Card title="Email notifications" description="Get an email when Applyer needs you, with the tailored resume attached.">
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
            </div>
            <Button
              variant="secondary"
              loading={busy === "email"}
              onClick={() =>
                run("email", async () => {
                  if (dirty) await save();
                  await send("/api/email", "POST");
                  toast("Test email sent");
                })
              }
            >
              Send a test email
            </Button>
          </div>
        </Card>

        <Card title="Account" description="Start over wipes everything you entered and takes you back to setup. You keep the same login.">
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              loading={busy === "reset"}
              onClick={() =>
                confirm("Start over? This erases your profile, resume, companies, applications and settings. You stay signed in.") &&
                run("reset", async () => {
                  await send("/api/account", "POST", { action: "reset" });
                  location.href = "/setup";
                })
              }
            >
              Start over
            </Button>
            <Button
              variant="danger"
              loading={busy === "delete"}
              onClick={() =>
                confirm("Delete your account and all of its data? This can't be undone.") &&
                run("delete", async () => {
                  await send("/api/account", "POST", { action: "delete" });
                  location.href = "/login";
                })
              }
            >
              Delete account
            </Button>
          </div>
        </Card>
      </div>
    </>
  );
}
