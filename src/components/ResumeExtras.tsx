"use client";

import { Check, CheckCircle2, FileUp, MessageSquareText, Sparkles, ThumbsUp, XCircle } from "lucide-react";
import { useRef, useState } from "react";
import { confetti, send, toast, useApi } from "./hooks";
import { AtsScore, Badge, Button, Card, cx, Field, Input, OptionCard, Progress, Select, Textarea, timeAgo } from "./ui";
import type { RateFix, RateReport } from "@/lib/resume/rate";
import type { ResumeBank, Settings, SkillGroup } from "@/lib/types";

const SEV = { high: "red", medium: "amber", low: "neutral" } as const;

function scoreTone(n: number) {
  return n >= 80 ? "text-emerald-600 dark:text-emerald-400" : n >= 65 ? "text-amber-600 dark:text-amber-400" : "text-rose-600 dark:text-rose-400";
}

function Diff({ fix }: { fix: RateFix }) {
  return (
    <div className="mt-2 space-y-1.5 text-[13px] leading-relaxed">
      {fix.before && <div className="rounded-lg bg-rose-500/8 px-3 py-2 text-muted line-through decoration-rose-400/60">{fix.before}</div>}
      {fix.after ? <div className="rounded-lg bg-emerald-500/10 px-3 py-2">{fix.after}</div> : <div className="px-1 text-xs text-muted">Bullet removed</div>}
    </div>
  );
}

/**
 * Resume review. After a rating you choose one of three paths:
 *  1. Accept all the suggested changes
 *  2. Tell the AI what you want changed (preview, then apply)
 *  3. Keep your resume as it is
 */
export function ResumeReviewer({ onBankChange }: { onBankChange: (b: ResumeBank) => void }) {
  const { data: report, setData: setReport } = useApi<RateReport | null>("/api/resume/rate");
  const [busy, setBusy] = useState<string | null>(null);
  const [mode, setMode] = useState<"accept" | "tell" | "keep">("accept");
  const [instruction, setInstruction] = useState("");
  const [proposal, setProposal] = useState<{ fixes: RateFix[]; skills?: SkillGroup[]; note: string } | null>(null);

  const rate = async () => {
    setBusy("rate");
    setProposal(null);
    try {
      setReport(await send<RateReport>("/api/resume/rate", "POST", { action: "rate" }));
      setMode("accept");
    } catch (e) {
      toast(String(e instanceof Error ? e.message : e), "error");
    } finally {
      setBusy(null);
    }
  };

  const apply = async (fixes: RateFix[], skills?: SkillGroup[]) => {
    setBusy("apply");
    try {
      const r = await send<{ applied: number; bank: ResumeBank }>("/api/resume/rate", "POST", { action: "apply", fixes, skills });
      onBankChange(r.bank);
      setReport((rep) => (rep ? { ...rep, issues: rep.issues.filter((i) => !i.fix || !fixes.some((f) => f.itemId === i.fix!.itemId && f.index === i.fix!.index)) } : rep));
      setProposal(null);
      setInstruction("");
      confetti(30);
      toast(`Updated your resume (${r.applied} change${r.applied === 1 ? "" : "s"})`);
    } catch (e) {
      toast(String(e), "error");
    } finally {
      setBusy(null);
    }
  };

  const ask = async () => {
    setBusy("ask");
    try {
      setProposal(await send("/api/resume/rate", "POST", { action: "revise", instruction }));
    } catch (e) {
      toast(String(e instanceof Error ? e.message : e), "error");
    } finally {
      setBusy(null);
    }
  };

  const keep = async () => {
    setBusy("keep");
    try {
      await send("/api/resume/rate", "POST", { action: "dismiss" });
      setReport((r) => (r ? { ...r, issues: [], dismissed: true } : r));
      toast("Keeping your resume as it is");
    } finally {
      setBusy(null);
    }
  };

  if (!report)
    return (
      <Card>
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <div className="flex-1">
            <div className="text-[15px] font-semibold">Get your resume reviewed</div>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">A recruiter-style review with a score, what&apos;s working, and specific fixes. Takes about 20 seconds.</p>
          </div>
          <Button onClick={rate} loading={busy === "rate"}>
            <Sparkles className="size-4" /> Review my resume
          </Button>
        </div>
      </Card>
    );

  const fixable = report.issues.filter((i) => i.fix);

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="flex items-baseline gap-2">
            <span className={cx("text-5xl font-semibold tabular-nums tracking-tight", scoreTone(report.overall))}>{report.overall}</span>
            <span className="text-sm text-muted">/ 100</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-semibold">About top {Math.max(1, 100 - report.percentile)}% of applicants</div>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">
              For {report.target}. {report.percentileNote} This is the AI&apos;s estimate; Applyer doesn&apos;t see other people&apos;s resumes.
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={rate} loading={busy === "rate"}>
            Review again
          </Button>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {report.categories.map((c) => (
            <div key={c.name}>
              <div className="flex justify-between text-[13px]">
                <span className="font-medium">{c.name}</span>
                <span className="tabular-nums text-muted">{c.score}</span>
              </div>
              <Progress value={c.score} className="mt-1.5" />
              <div className="mt-1.5 text-xs leading-relaxed text-muted">{c.summary}</div>
            </div>
          ))}
        </div>
        <div className="mt-4 text-xs text-faint">Reviewed {timeAgo(report.ratedAt)}</div>
      </Card>

      {report.strengths.length > 0 && (
        <Card title="What's working">
          <ul className="space-y-2 text-[13px] leading-relaxed">
            {report.strengths.map((s) => (
              <li key={s} className="flex gap-2.5">
                <Check className="mt-0.5 size-4 shrink-0 text-emerald-500" /> {s}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {report.dismissed ? (
        <Card>
          <div className="flex items-center gap-2.5 text-sm">
            <ThumbsUp className="size-4 text-muted" /> You&apos;re keeping your resume as it is. Run a new review any time.
          </div>
        </Card>
      ) : (
        <Card title="What would you like to do?">
          <div className="grid gap-2.5 md:grid-cols-3">
            <OptionCard on={mode === "accept"} onClick={() => setMode("accept")} icon={<Sparkles className="size-5 text-muted" />} title="Accept the changes" description={fixable.length ? `Apply all ${fixable.length} suggested edits.` : "See the suggestions."} />
            <OptionCard on={mode === "tell"} onClick={() => setMode("tell")} icon={<MessageSquareText className="size-5 text-muted" />} title="Tell the AI what to change" description="Describe it in your own words." />
            <OptionCard on={mode === "keep"} onClick={() => setMode("keep")} icon={<ThumbsUp className="size-5 text-muted" />} title="Keep my resume" description="No changes. Continue as is." />
          </div>

          <div className="mt-6">
            {mode === "accept" && (
              <>
                <ul className="space-y-3">
                  {report.issues.map((i) => (
                    <li key={i.id} className="rounded-xl border border-line p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={SEV[i.severity]}>{i.severity}</Badge>
                        <span className="text-sm font-medium">{i.title}</span>
                        {i.needsInput && <Badge tone="accent">add a real number</Badge>}
                      </div>
                      <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{i.detail}</p>
                      {i.fix && <Diff fix={i.fix} />}
                    </li>
                  ))}
                </ul>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <Button onClick={() => apply(fixable.map((i) => i.fix!))} loading={busy === "apply"} disabled={!fixable.length}>
                    <Check className="size-4" /> Accept all changes
                  </Button>
                  {report.issues.length > fixable.length && <span className="text-xs text-muted">Some suggestions need facts only you know, so they aren&apos;t applied automatically.</span>}
                </div>
              </>
            )}

            {mode === "tell" && (
              <>
                <Field label="What should change?" hint="For example: make my Shopify internship sound more backend-focused, mention that I led a team of 4, shorten the project bullets.">
                  <Textarea value={instruction} onChange={(e) => setInstruction(e.target.value)} className="min-h-28" placeholder="Tell the AI what you want…" />
                </Field>
                <Button className="mt-3" onClick={ask} loading={busy === "ask"} disabled={instruction.trim().length < 4}>
                  <Sparkles className="size-4" /> Show me the changes
                </Button>
                {proposal && (
                  <div className="fade-up mt-5 rounded-2xl bg-subtle p-4">
                    <div className="text-sm font-medium">{proposal.note || "Here's what would change"}</div>
                    {proposal.fixes.length === 0 && !proposal.skills && <p className="mt-1 text-[13px] text-muted">No edits were needed.</p>}
                    <div className="mt-2 space-y-3">
                      {proposal.fixes.map((f, k) => <Diff key={k} fix={f} />)}
                      {proposal.skills && (
                        <div className="text-[13px]">
                          <div className="mb-1 font-medium">New skills section</div>
                          {proposal.skills.map((g) => (
                            <div key={g.name}>
                              <span className="font-medium">{g.name}:</span> {g.items.join(", ")}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    {(proposal.fixes.length > 0 || proposal.skills) && (
                      <div className="mt-4 flex gap-2">
                        <Button onClick={() => apply(proposal.fixes, proposal.skills)} loading={busy === "apply"}>
                          <Check className="size-4" /> Apply these changes
                        </Button>
                        <Button variant="ghost" onClick={() => setProposal(null)}>
                          Discard
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {mode === "keep" && (
              <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[13px] leading-relaxed text-muted">Applyer keeps using your resume exactly as it is. It still tailors it for each job.</p>
                <Button variant="secondary" onClick={keep} loading={busy === "keep"}>
                  Keep my resume
                </Button>
              </div>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}

/** Base cover letter + how it gets tailored. */
export function CoverLetterSettings() {
  const { data, setData } = useApi<{ base: string }>("/api/cover");
  const { data: settings, setData: setSettings } = useApi<Settings>("/api/settings");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!data || !settings) return null;

  const saveSettings = async (patch: (s: Settings) => void) => {
    const next = structuredClone(settings);
    patch(next);
    setSettings(next);
    try {
      setSettings(await send<Settings>("/api/settings", "PUT", next));
    } catch (e) {
      toast(String(e), "error");
    }
  };
  const saveBase = async () => {
    setBusy("save");
    try {
      await send("/api/cover", "PUT", { base: data.base });
      setDirty(false);
      toast("Saved");
    } finally {
      setBusy(null);
    }
  };
  const upload = async (f: File) => {
    const fd = new FormData();
    fd.set("file", f);
    setBusy("upload");
    try {
      setData(await send<{ base: string }>("/api/cover", "PUT", fd));
      setDirty(false);
      toast("Imported your cover letter");
    } catch (e) {
      toast(String(e instanceof Error ? e.message : e), "error");
    } finally {
      setBusy(null);
    }
  };

  const off = settings.apply.coverLetter === "never";
  const t = settings.coverLetterTailoring;

  return (
    <div className="space-y-5">
      <Card title="When to include one" description="Cover letters are optional. When one is used, Applyer tailors it to the job, the same way it tailors your resume.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Use a cover letter">
            <Select
              value={settings.apply.coverLetter}
              onChange={(e) => saveSettings((s) => (s.apply.coverLetter = e.target.value as Settings["apply"]["coverLetter"]))}
              options={[
                { value: "never", label: "Never" },
                { value: "when_required", label: "Only when required" },
                { value: "always", label: "Whenever possible" },
              ]}
            />
          </Field>
          <Field label="Start from">
            <Select
              disabled={off}
              value={t.source}
              onChange={(e) => saveSettings((s) => (s.coverLetterTailoring.source = e.target.value as "base" | "scratch"))}
              options={[
                { value: "base", label: "My own letter" },
                { value: "scratch", label: "A new one each time" },
              ]}
            />
          </Field>
          <Field label="How much to change it">
            <Select
              disabled={off || t.source !== "base"}
              value={t.strength}
              onChange={(e) => saveSettings((s) => (s.coverLetterTailoring.strength = e.target.value as "light" | "full"))}
              options={[
                { value: "light", label: "A little (company, role, a line or two)" },
                { value: "full", label: "A lot (rewrite around the job)" },
              ]}
            />
          </Field>
        </div>
      </Card>
      <Card
        title="Your cover letter"
        description={!data.base.trim() && t.source === "base" ? "Until you add one, Applyer writes a new letter for each job." : "Applyer adapts this for each job."}
        actions={
          <>
            <input ref={fileRef} type="file" accept=".pdf,.docx,.txt,.md,.tex" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            <Button size="sm" variant="ghost" onClick={() => fileRef.current?.click()} loading={busy === "upload"}>
              <FileUp className="size-3.5" /> Import
            </Button>
            <Button size="sm" onClick={saveBase} loading={busy === "save"} disabled={!dirty}>
              {dirty ? "Save" : "Saved"}
            </Button>
          </>
        }
      >
        <Textarea
          value={data.base}
          onChange={(e) => (setData({ base: e.target.value }), setDirty(true))}
          className="min-h-72 leading-relaxed"
          placeholder={"Dear Hiring Team,\n\nI'm a third-year Computer Science student at …\n\nSincerely,\nYour Name"}
        />
      </Card>
    </div>
  );
}

type Preview = {
  pdf: string;
  tex: string;
  report: { score: number; keywordScore: number; matched: string[]; missing: string[]; parseChecks: { name: string; ok: boolean }[] } | null;
  cover: { text: string; score: number | null } | null;
};

/** Paste any job and see the tailored resume, its ATS score, and the cover letter. */
export function TailorTest() {
  const [jd, setJd] = useState("");
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [withCover, setWithCover] = useState(true);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Preview | null>(null);
  const go = async () => {
    setBusy(true);
    try {
      setRes(await send<Preview>("/api/resume/preview", "POST", { title: title || "Software Engineer", company, description: jd, coverLetter: withCover }));
    } catch (e) {
      toast(String(e instanceof Error ? e.message : e), "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-5">
      <Card title="Try it on any job" description="Paste a job description to see exactly what Applyer would send.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Job title">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Software Engineer Intern" />
          </Field>
          <Field label="Company">
            <Input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Stripe" />
          </Field>
        </div>
        <Field label="Job description" className="mt-4">
          <Textarea value={jd} onChange={(e) => setJd(e.target.value)} className="min-h-40" placeholder="Paste the full description…" />
        </Field>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={withCover} onChange={(e) => setWithCover(e.target.checked)} /> Include a cover letter
          </label>
          <Button onClick={go} loading={busy} disabled={!jd.trim()}>
            {busy ? "Tailoring…" : "Tailor"}
          </Button>
        </div>
      </Card>
      {res && (
        <div className="fade-up grid gap-5 lg:grid-cols-[1fr_280px]">
          <iframe src={`/api/files/${res.pdf}#view=FitH&toolbar=0`} className="h-[640px] w-full rounded-2xl border border-line bg-white" />
          <div className="space-y-4">
            {res.report && (
              <Card>
                <div className="flex items-center gap-2 text-sm font-semibold">
                  ATS score <AtsScore score={res.report.score} />
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {res.report.matched.map((k) => <Badge key={k} tone="green">{k}</Badge>)}
                  {res.report.missing.map((k) => <Badge key={k} tone="red">{k}</Badge>)}
                </div>
                <ul className="mt-3 space-y-1.5 text-[13px]">
                  {res.report.parseChecks.map((c) => (
                    <li key={c.name} className="flex items-center gap-2">
                      {c.ok ? <CheckCircle2 className="size-4 text-emerald-500" /> : <XCircle className="size-4 text-rose-500" />} {c.name}
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            <div className="flex gap-2">
              <a href={`/api/files/${res.pdf}?download`} className="flex-1">
                <Button variant="secondary" className="w-full">PDF</Button>
              </a>
              <a href={`/api/files/${res.tex}?download`} className="flex-1">
                <Button variant="secondary" className="w-full">.tex</Button>
              </a>
            </div>
          </div>
          {res.cover && (
            <Card title={<span className="flex items-center gap-2">Cover letter {res.cover.score !== null && <AtsScore score={res.cover.score} />}</span>} className="lg:col-span-2">
              <div className="whitespace-pre-wrap text-sm leading-relaxed">{res.cover.text}</div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
