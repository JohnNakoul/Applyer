"use client";

import { Check, FileUp, Gauge, PenLine, Sparkles, Trophy } from "lucide-react";
import { useRef, useState } from "react";
import { confetti, send, toast, useApi } from "./hooks";
import { Badge, Button, Card, cx, Select, Textarea, timeAgo } from "./ui";
import type { RateFix, RateReport } from "@/lib/resume/rate";
import type { ResumeBank, Settings } from "@/lib/types";

const SEV = { high: "red", medium: "amber", low: "gray" } as const;

function scoreColor(n: number) {
  return n >= 80 ? "from-emerald-400 to-teal-500" : n >= 65 ? "from-amber-400 to-orange-500" : "from-rose-400 to-pink-600";
}

/** "Rate my resume": score, estimated standing, and fixes you can apply in one click. */
export function ResumeRater({ onBankChange }: { onBankChange: (b: ResumeBank) => void }) {
  const { data: report, setData: setReport } = useApi<RateReport | null>("/api/resume/rate");
  const [busy, setBusy] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const rate = async () => {
    setBusy("rate");
    try {
      const r = await send<RateReport>("/api/resume/rate", "POST", { action: "rate" });
      setReport(r);
      setPicked(new Set(r.issues.filter((i) => i.fix).map((i) => i.id)));
    } catch (e) {
      toast(String(e instanceof Error ? e.message : e), "error");
    } finally {
      setBusy(null);
    }
  };

  const apply = async (fixes: RateFix[]) => {
    if (!fixes.length) return;
    setBusy("apply");
    try {
      const r = await send<{ applied: number; bank: ResumeBank }>("/api/resume/rate", "POST", { action: "apply", fixes });
      onBankChange(r.bank);
      setReport((rep) => (rep ? { ...rep, issues: rep.issues.filter((i) => !i.fix || !fixes.includes(i.fix)) } : rep));
      confetti(40);
      toast(`Applied ${r.applied} improvement${r.applied === 1 ? "" : "s"} to your resume`);
    } catch (e) {
      toast(String(e), "error");
    } finally {
      setBusy(null);
    }
  };

  const fixable = report?.issues.filter((i) => i.fix) ?? [];
  const chosen = fixable.filter((i) => picked.has(i.id)).map((i) => i.fix!);

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <Gauge className="size-4 text-fuchsia-600" /> Rate my resume
        </span>
      }
      description={report ? `Rated ${timeAgo(report.ratedAt)} for ${report.target}` : "A recruiter-style review of your main resume, with fixes Applyer can make for you."}
      actions={
        <Button size="sm" variant={report ? "secondary" : "primary"} onClick={rate} loading={busy === "rate"}>
          <Sparkles className="size-3.5" /> {report ? "Rate again" : "Rate my resume"}
        </Button>
      }
    >
      {!report ? (
        <p className="text-sm text-violet-900/60">Takes about 20 seconds. Save any resume edits first.</p>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-[200px_1fr]">
            <div className={cx("rounded-2xl bg-gradient-to-br p-5 text-white shadow-lg", scoreColor(report.overall))}>
              <div className="text-xs font-semibold text-white/85">Overall</div>
              <div className="font-display text-5xl font-bold">{report.overall}</div>
              <div className="mt-2 flex items-center gap-1.5 text-sm font-semibold">
                <Trophy className="size-4" /> Top {Math.max(1, 100 - report.percentile)}%
              </div>
              <div className="text-[11px] text-white/80">estimated vs. typical applicants</div>
            </div>
            <div className="space-y-2.5">
              {report.categories.map((c) => (
                <div key={c.name}>
                  <div className="flex justify-between text-[13px]">
                    <span className="font-semibold text-violet-950">{c.name}</span>
                    <span className="tabular-nums text-violet-900/60">{c.score}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-violet-100">
                    <div className={cx("h-full rounded-full bg-gradient-to-r", scoreColor(c.score))} style={{ width: `${c.score}%` }} />
                  </div>
                  <div className="mt-0.5 text-xs text-violet-900/55">{c.summary}</div>
                </div>
              ))}
            </div>
          </div>

          <p className="rounded-xl bg-violet-50 px-3 py-2 text-xs text-violet-900/70">
            <b>About the ranking:</b> {report.percentileNote} This is the AI&apos;s estimate from a recruiter&apos;s point of view. Applyer doesn&apos;t have other applicants&apos; resumes to compare against.
          </p>

          {report.strengths.length > 0 && (
            <div>
              <div className="mb-1.5 text-sm font-semibold text-violet-950">What&apos;s working</div>
              <ul className="space-y-1 text-[13px] text-violet-900/75">
                {report.strengths.map((s) => (
                  <li key={s} className="flex gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-emerald-500" /> {s}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <div className="mb-2 flex items-center justify-between">
              <div className="text-sm font-semibold text-violet-950">What to improve ({report.issues.length})</div>
              {fixable.length > 0 && (
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => apply(chosen)} loading={busy === "apply"} disabled={!chosen.length}>
                    Apply selected ({chosen.length})
                  </Button>
                  <Button size="sm" onClick={() => apply(fixable.map((i) => i.fix!))} loading={busy === "apply"}>
                    <Sparkles className="size-3.5" /> Fix all for me
                  </Button>
                </div>
              )}
            </div>
            <ul className="space-y-2.5">
              {report.issues.map((i) => (
                <li key={i.id} className="rounded-xl border border-violet-100 p-3">
                  <div className="flex items-start gap-2">
                    {i.fix && (
                      <input
                        type="checkbox"
                        className="mt-1 accent-fuchsia-600"
                        checked={picked.has(i.id)}
                        onChange={(e) => setPicked((p) => (e.target.checked ? new Set([...p, i.id]) : new Set([...p].filter((x) => x !== i.id))))}
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge color={SEV[i.severity]}>{i.severity}</Badge>
                        <span className="text-sm font-semibold text-violet-950">{i.title}</span>
                        {i.needsInput && <Badge color="blue">needs a real number from you</Badge>}
                      </div>
                      <div className="mt-1 text-[13px] text-violet-900/70">{i.detail}</div>
                      {i.fix && (
                        <div className="mt-2 grid gap-1.5 text-[13px]">
                          <div className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-rose-900 line-through decoration-rose-300">{i.fix.before}</div>
                          <div className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-emerald-900">{i.fix.after}</div>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Card>
  );
}

/** Base cover letter + how it gets tailored. */
export function CoverLetterCard() {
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
      toast("Base cover letter saved");
    } catch (e) {
      toast(String(e), "error");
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
    <Card
      title={
        <span className="flex items-center gap-2">
          <PenLine className="size-4 text-fuchsia-600" /> Cover letter
        </span>
      }
      description="Optional. When it's on, Applyer tailors your letter to each job the same way it tailors your resume."
    >
      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <div className="mb-1.5 text-[13px] font-semibold text-violet-950/80">Use a cover letter</div>
          <Select
            value={settings.apply.coverLetter}
            onChange={(e) => saveSettings((s) => (s.apply.coverLetter = e.target.value as Settings["apply"]["coverLetter"]))}
            options={[
              { value: "never", label: "Never" },
              { value: "when_required", label: "Only when the form requires one" },
              { value: "always", label: "Always, when the form has a spot" },
            ]}
          />
        </div>
        <div className={cx(off && "pointer-events-none opacity-40")}>
          <div className="mb-1.5 text-[13px] font-semibold text-violet-950/80">Start from</div>
          <Select
            value={t.source}
            onChange={(e) => saveSettings((s) => (s.coverLetterTailoring.source = e.target.value as "base" | "scratch"))}
            options={[
              { value: "base", label: "My base letter (tailored per job)" },
              { value: "scratch", label: "Write a new one each time" },
            ]}
          />
        </div>
        <div className={cx((off || t.source !== "base") && "pointer-events-none opacity-40")}>
          <div className="mb-1.5 text-[13px] font-semibold text-violet-950/80">How much to change</div>
          <Select
            value={t.strength}
            onChange={(e) => saveSettings((s) => (s.coverLetterTailoring.strength = e.target.value as "light" | "full"))}
            options={[
              { value: "light", label: "Light: company, role and a line or two" },
              { value: "full", label: "Full: reorder and rewrite around the job" },
            ]}
          />
        </div>
      </div>

      <div className={cx("mt-5", (off || t.source !== "base") && "pointer-events-none opacity-40")}>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[13px] font-semibold text-violet-950/80">Your base cover letter</span>
          <div className="flex gap-2">
            <input ref={fileRef} type="file" accept=".pdf,.docx,.txt,.md,.tex" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            <Button size="sm" variant="ghost" onClick={() => fileRef.current?.click()} loading={busy === "upload"}>
              <FileUp className="size-3.5" /> Import file
            </Button>
            <Button size="sm" onClick={saveBase} loading={busy === "save"} disabled={!dirty}>
              {dirty ? "Save" : "Saved"}
            </Button>
          </div>
        </div>
        <Textarea
          value={data.base}
          onChange={(e) => (setData({ base: e.target.value }), setDirty(true))}
          className="min-h-56 text-[13px] leading-relaxed"
          placeholder={"Dear Hiring Team,\n\nI'm a third-year Computer Science student at …\n\nSincerely,\nYour Name"}
        />
        {!data.base.trim() && t.source === "base" && <p className="mt-1.5 text-xs text-violet-900/55">No base letter yet, so Applyer writes one from scratch for each job until you add yours.</p>}
      </div>
    </Card>
  );
}
