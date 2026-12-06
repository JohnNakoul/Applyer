"use client";

import { AlertTriangle, ExternalLink, GraduationCap, Save } from "lucide-react";
import Link from "next/link";
import { majorById } from "@/lib/catalog";
import { useEffect, useState } from "react";
import { send, toast, useApi } from "@/components/hooks";
import { Button, Card, cx, Field, Input, PageHeader, Select, TagInput, Toggle } from "@/components/ui";
import type { LlmProvider, Settings, TailorMode } from "@/lib/types";

type Providers = Record<LlmProvider, { label: string; baseURL: string; defaultModel: string; keyUrl?: string; free?: boolean }>;

const MODES: { value: TailorMode; title: string; body: string }[] = [
  { value: "select", title: "Select only", body: "Picks your most relevant experiences/projects and bullets, word for word. Nothing is rewritten." },
  { value: "rewrite", title: "Select + rewrite", body: "Also rewords bullets to mirror the job's language and keywords. Facts and technologies stay true." },
  { value: "aggressive", title: "Aggressive", body: "Also swaps technologies in your projects/experiences and adds job skills to match the posting." },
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

  if (!data || !providers) return <div className="text-sm text-violet-900/60">Loading…</div>;
  const s = data;
  const up = (fn: (s: Settings) => void) => {
    setData((d) => {
      if (!d) return d;
      const c = structuredClone(d);
      fn(c);
      return c;
    });
    setDirty(true);
  };

  const save = async () => {
    setBusy("save");
    try {
      setData(await send<Settings>("/api/settings", "PUT", data));
      setDirty(false);
      toast("Settings saved");
    } catch (e) {
      toast(String(e), "error");
    } finally {
      setBusy(null);
    }
  };

  const testLlm = async () => {
    setBusy("llm");
    try {
      const r = await send<{ reply: string }>("/api/llm", "POST", { action: "test", llm: s.llm });
      toast(`Connected: “${r.reply}”`);
    } catch (e) {
      toast(String(e instanceof Error ? e.message : e).slice(0, 200), "error");
    } finally {
      setBusy(null);
    }
  };
  const loadModels = async () => {
    setBusy("models");
    try {
      const r = await send<{ models: string[] }>("/api/llm", "POST", { action: "models", llm: s.llm });
      setModels(r.models);
      toast(`${r.models.length} models available`);
    } catch (e) {
      toast(String(e instanceof Error ? e.message : e).slice(0, 200), "error");
    } finally {
      setBusy(null);
    }
  };
  const testEmail = async () => {
    if (dirty) await save();
    setBusy("email");
    try {
      await send("/api/email", "POST");
      toast("Test email sent");
    } catch (e) {
      toast(String(e instanceof Error ? e.message : e).slice(0, 200), "error");
    } finally {
      setBusy(null);
    }
  };

  const prov = providers[s.llm.provider];
  const num = (v: string, min = 0) => Math.max(min, Number(v) || 0);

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
      <div className="space-y-6">
        <Card
          title={<span className="flex items-center gap-2"><GraduationCap className="size-4 text-fuchsia-600" /> Career focus</span>}
          actions={<Link href="/onboarding"><Button size="sm" variant="secondary">Change</Button></Link>}
        >
          {(() => {
            const m = majorById(s.career.major);
            return (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-2xl">{m?.emoji}</span>
                <span className="font-semibold text-violet-950">{m?.id === "other" ? s.career.customMajor : m?.label}</span>
                <span className="text-violet-900/50">applying to</span>
                {s.career.tracks.map((t) => (
                  <span key={t} className="rounded-full bg-fuchsia-50 px-2.5 py-0.5 text-xs font-semibold text-fuchsia-700">{m?.tracks.find((x) => x.id === t)?.label ?? t}</span>
                ))}
              </div>
            );
          })()}
        </Card>

        <Card title="AI provider" description="Used to read your resume, tailor it, score keywords and answer form questions. Gemini's free tier is plenty for this.">
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="Provider">
              <Select
                value={s.llm.provider}
                onChange={(e) =>
                  up((x) => {
                    const p = e.target.value as LlmProvider;
                    x.llm.provider = p;
                    x.llm.model = providers[p].defaultModel;
                    x.llm.baseURL = undefined;
                    x.llm.apiKey = "";
                  })
                }
                options={Object.entries(providers).map(([value, p]) => ({ value, label: p.label }))}
              />
            </Field>
            <Field
              label="API key"
              hint={
                prov.keyUrl && (
                  <a href={prov.keyUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-fuchsia-700 hover:underline">
                    Get a key <ExternalLink className="size-3" />
                  </a>
                )
              }
            >
              <Input type="password" value={s.llm.apiKey} onChange={(e) => up((x) => (x.llm.apiKey = e.target.value))} placeholder={s.llm.provider === "ollama" ? "not needed" : "paste key"} autoComplete="off" />
            </Field>
            <Field label="Model" hint={<button className="text-fuchsia-700 hover:underline" onClick={loadModels} disabled={busy === "models"}>{busy === "models" ? "Loading…" : "Load available models"}</button>}>
              <Input list="models" value={s.llm.model} onChange={(e) => up((x) => (x.llm.model = e.target.value))} />
              <datalist id="models">{models.map((m) => <option key={m} value={m} />)}</datalist>
            </Field>
            {s.llm.provider === "custom" && (
              <Field label="Base URL (OpenAI-compatible)" className="md:col-span-3">
                <Input value={s.llm.baseURL || ""} onChange={(e) => up((x) => (x.llm.baseURL = e.target.value))} />
              </Field>
            )}
          </div>
          <div className="mt-4 flex items-center gap-3">
            <Button variant="secondary" onClick={testLlm} loading={busy === "llm"}>Test connection</Button>
            {prov.free && <span className="text-xs text-violet-900/60">Free tiers may use prompts (including your resume) to improve their models.</span>}
          </div>
        </Card>

        <Card title="What to apply to">
          <div className="grid gap-5 md:grid-cols-2">
            <Field label="Role keywords (title must contain one)">
              <TagInput value={s.search.roleKeywords} onChange={(v) => up((x) => (x.search.roleKeywords = v))} />
            </Field>
            <Field label="Exclude titles containing">
              <TagInput value={s.search.excludeKeywords} onChange={(v) => up((x) => (x.search.excludeKeywords = v))} />
            </Field>
            <Field label="Job types">
              <div className="flex gap-2">
                {(["intern", "new_grad", "any"] as const).map((t) => {
                  const on = s.search.jobTypes.includes(t);
                  return (
                    <button
                      key={t}
                      onClick={() => up((x) => (x.search.jobTypes = on ? x.search.jobTypes.filter((y) => y !== t) : [...x.search.jobTypes, t]))}
                      className={cx("rounded-lg border px-3 py-1.5 text-[13px]", on ? "border-fuchsia-300 bg-fuchsia-50 text-fuchsia-700" : "border-violet-100 text-violet-900/70")}
                    >
                      {{ intern: "Internships / co-op", new_grad: "New grad / entry level", any: "Any level" }[t]}
                    </button>
                  );
                })}
              </div>
            </Field>
            <Field label="Locations">
              <div className="flex gap-2">
                {(["US", "Canada", "Remote"] as const).map((t) => {
                  const on = s.search.countries.includes(t);
                  return (
                    <button
                      key={t}
                      onClick={() => up((x) => (x.search.countries = on ? x.search.countries.filter((y) => y !== t) : [...x.search.countries, t]))}
                      className={cx("rounded-lg border px-3 py-1.5 text-[13px]", on ? "border-fuchsia-300 bg-fuchsia-50 text-fuchsia-700" : "border-violet-100 text-violet-900/70")}
                    >
                      {t === "US" ? "United States" : t}
                    </button>
                  );
                })}
              </div>
            </Field>
            <Field label="Only postings from the last N days" hint="0 = no limit">
              <Input type="number" min={0} value={s.search.postedWithinDays} onChange={(e) => up((x) => (x.search.postedWithinDays = num(e.target.value)))} className="w-28" />
            </Field>
            <Field label="Companies for SimplifyJobs listings">
              <Select
                value={s.search.companyScope}
                onChange={(e) => up((x) => (x.search.companyScope = e.target.value as "selected" | "all"))}
                options={[
                  { value: "selected", label: "Only companies I selected" },
                  { value: "all", label: "Any company (apply broadly)" },
                ]}
              />
            </Field>
          </div>
          <div className="mt-5 grid gap-4 border-t border-violet-50 pt-5 md:grid-cols-3">
            <Toggle checked={s.search.sources.simplifyInternships} onChange={(v) => up((x) => (x.search.sources.simplifyInternships = v))} label="SimplifyJobs internships" description="Community list, updated daily" />
            <Toggle checked={s.search.sources.simplifyNewGrad} onChange={(v) => up((x) => (x.search.sources.simplifyNewGrad = v))} label="SimplifyJobs new grad" description="Community list, updated daily" />
            <Toggle checked={s.search.sources.companyBoards} onChange={(v) => up((x) => (x.search.sources.companyBoards = v))} label="Company job boards" description="Greenhouse, Lever, Ashby, Workday" />
            <Toggle checked={s.search.sources.adzuna} onChange={(v) => up((x) => (x.search.sources.adzuna = v))} label="Adzuna (all fields)" description="Broad US/Canada search: sales, finance, marketing, health…" />
            <Toggle checked={s.search.requireNoSponsorshipIssue} onChange={(v) => up((x) => (x.search.requireNoSponsorshipIssue = v))} label="Skip “no sponsorship / citizens only”" description="Uses SimplifyJobs sponsorship tags" />
          </div>
          {s.search.sources.adzuna && (
            <div className="mt-5 grid gap-4 border-t border-violet-50 pt-5 md:grid-cols-3">
              <Field label="Adzuna app ID" hint={<a href="https://developer.adzuna.com/signup" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-fuchsia-700 hover:underline">Get a free key <ExternalLink className="size-3" /></a>}>
                <Input value={s.search.adzuna.appId} onChange={(e) => up((x) => (x.search.adzuna.appId = e.target.value))} />
              </Field>
              <Field label="Adzuna app key">
                <Input type="password" value={s.search.adzuna.appKey} onChange={(e) => up((x) => (x.search.adzuna.appKey = e.target.value))} autoComplete="off" />
              </Field>
              <p className="self-end text-xs text-violet-900/55">Adzuna links go to each employer&apos;s own site, so those jobs land in Needs you with your tailored resume ready.</p>
            </div>
          )}
        </Card>

        <Card title="Resume tailoring">
          <Toggle checked={s.tailoring.enabled} onChange={(v) => up((x) => (x.tailoring.enabled = v))} label="Tailor my resume for each job" description="Off = always send your main resume unchanged." />
          <div className={cx("mt-5 space-y-5", !s.tailoring.enabled && "pointer-events-none opacity-40")}>
            <div className="grid gap-3 md:grid-cols-3">
              {MODES.map((m) => (
                <button
                  key={m.value}
                  onClick={() => up((x) => (x.tailoring.mode = m.value))}
                  className={cx("rounded-xl border p-4 text-left transition-colors", s.tailoring.mode === m.value ? "border-fuchsia-400 bg-fuchsia-50/60 ring-3 ring-fuchsia-100" : "border-violet-100 hover:border-violet-200")}
                >
                  <div className="text-sm font-semibold">{m.title}</div>
                  <div className="mt-1 text-[13px] text-violet-900/70">{m.body}</div>
                </button>
              ))}
            </div>
            {(s.tailoring.mode === "aggressive" || s.tailoring.swapTechnologies || s.tailoring.addMissingSkills) && (
              <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[13px] text-amber-900">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                Your resume may list technologies you didn&apos;t actually use. Interviewers often ask about them, so be ready to talk about anything it claims.
              </div>
            )}
            <div className="grid gap-4 md:grid-cols-4">
              <Field label="Max experiences"><Input type="number" min={0} value={s.tailoring.maxExperiences} onChange={(e) => up((x) => (x.tailoring.maxExperiences = num(e.target.value)))} /></Field>
              <Field label="Max projects"><Input type="number" min={0} value={s.tailoring.maxProjects} onChange={(e) => up((x) => (x.tailoring.maxProjects = num(e.target.value)))} /></Field>
              <Field label="Max bullets per item"><Input type="number" min={1} value={s.tailoring.maxBulletsPerItem} onChange={(e) => up((x) => (x.tailoring.maxBulletsPerItem = num(e.target.value, 1)))} /></Field>
              <Field label="Target ATS score" hint="Re-tailors until reached"><Input type="number" min={0} max={100} value={s.tailoring.minAtsScore} onChange={(e) => up((x) => (x.tailoring.minAtsScore = num(e.target.value)))} /></Field>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Toggle checked={s.tailoring.swapTechnologies} onChange={(v) => up((x) => (x.tailoring.swapTechnologies = v))} label="Swap technologies to match the job" description="e.g. list Django instead of Flask on a project" />
              <Toggle checked={s.tailoring.addMissingSkills} onChange={(v) => up((x) => (x.tailoring.addMissingSkills = v))} label="Add the job's skills to my skills section" />
              <Toggle checked={s.tailoring.includeSummary} onChange={(v) => up((x) => (x.tailoring.includeSummary = v))} label="Add a tailored summary at the top" />
              <Toggle checked={s.tailoring.onePage} onChange={(v) => up((x) => (x.tailoring.onePage = v))} label="Keep it to one page" />
            </div>
          </div>
        </Card>

        <Card title="Applying">
          <div className="grid gap-5 md:grid-cols-2">
            <Toggle checked={s.apply.autoApply} onChange={(v) => up((x) => (x.apply.autoApply = v))} label="Auto-apply" description="Off = Applyer tailors everything, then emails you the resume and waits for you to approve, skip or edit before it sends." />
            <Toggle checked={s.apply.dryRun} onChange={(v) => up((x) => (x.apply.dryRun = v))} label="Dry run (don't press submit)" description="Fills every form and saves a screenshot. Use it to check things before going live." />
            <Toggle checked={!s.apply.headless} onChange={(v) => up((x) => (x.apply.headless = !v))} label="Show the browser while applying" description="Watch it work, or sign in to sites (e.g. Workday) once." />
            <Field label="Cover letters" hint={<Link href="/resume" className="text-fuchsia-700 hover:underline">Base letter & tailoring style are on the Resume page</Link>}>
              <Select
                value={s.apply.coverLetter}
                onChange={(e) => up((x) => (x.apply.coverLetter = e.target.value as Settings["apply"]["coverLetter"]))}
                options={[
                  { value: "never", label: "Never (off)" },
                  { value: "when_required", label: "Only when the form requires one" },
                  { value: "always", label: "Always, when the form has a spot" },
                ]}
              />
            </Field>
            <Field label="Max applications per day"><Input type="number" min={1} value={s.apply.maxPerDay} onChange={(e) => up((x) => (x.apply.maxPerDay = num(e.target.value, 1)))} className="w-28" /></Field>
            <Field label="Pause between applications (seconds)"><Input type="number" min={0} value={s.apply.delaySeconds} onChange={(e) => up((x) => (x.apply.delaySeconds = num(e.target.value)))} className="w-28" /></Field>
          </div>
        </Card>

        <Card title="Schedule">
          <div className="flex flex-wrap items-end gap-6">
            <Toggle checked={s.schedule.enabled} onChange={(v) => up((x) => (x.schedule.enabled = v))} label="Run automatically" description="Find new jobs, tailor and apply on a timer while Applyer is running." />
            <Field label="Every (minutes)"><Input type="number" min={10} value={s.schedule.intervalMinutes} onChange={(e) => up((x) => (x.schedule.intervalMinutes = num(e.target.value, 10)))} className="w-28" /></Field>
          </div>
        </Card>

        <Card title="Email notifications" description="Uses Gmail with an app password (Google Account → Security → 2-Step Verification → App passwords).">
          <Toggle checked={s.notifications.emailEnabled} onChange={(v) => up((x) => (x.notifications.emailEnabled = v))} label="Send email notifications" />
          <div className={cx("mt-5 space-y-5", !s.notifications.emailEnabled && "pointer-events-none opacity-40")}>
            <div className="grid gap-4 md:grid-cols-3">
              <Field label="Gmail address (sender)"><Input type="email" value={s.notifications.gmailUser} onChange={(e) => up((x) => (x.notifications.gmailUser = e.target.value))} /></Field>
              <Field label="Gmail app password"><Input type="password" value={s.notifications.gmailAppPassword} onChange={(e) => up((x) => (x.notifications.gmailAppPassword = e.target.value))} autoComplete="off" /></Field>
              <Field label="Send to" hint="defaults to the Gmail address"><Input type="email" value={s.notifications.to} onChange={(e) => up((x) => (x.notifications.to = e.target.value))} /></Field>
            </div>
            <div className="grid gap-4 md:grid-cols-4">
              <Toggle checked={s.notifications.onConfirm} onChange={(v) => up((x) => (x.notifications.onConfirm = v))} label="Confirmations" />
              <Toggle checked={s.notifications.onManual} onChange={(v) => up((x) => (x.notifications.onManual = v))} label="Manual applies" />
              <Toggle checked={s.notifications.onFailed} onChange={(v) => up((x) => (x.notifications.onFailed = v))} label="Failures" />
              <Toggle checked={s.notifications.onApplied} onChange={(v) => up((x) => (x.notifications.onApplied = v))} label="Every submission" />
            </div>
            <Button variant="secondary" onClick={testEmail} loading={busy === "email"}>Send test email</Button>
          </div>
        </Card>
      </div>
    </>
  );
}
