"use client";

import { ArrowLeft, Check, ExternalLink, Lock, Plus, RefreshCw, Send, Sparkles, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { confetti, send, toast, useApi } from "@/components/hooks";
import { AtsScore, Badge, Button, Card, cx, StatusBadge, TagInput, Textarea } from "@/components/ui";
import type { AtsReport, ResumeBank, ResumeItem, TailoredResume } from "@/lib/types";

type Detail = {
  id: number;
  title: string;
  company_name: string;
  url: string;
  status: string;
  location: string | null;
  resume_pdf: string | null;
  resume_json: TailoredResume | null;
  ats_score: number | null;
  ats_report: AtsReport | null;
  cover_letter: string | null;
  error: string | null;
};

export default function Review() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, reload } = useApi<Detail>(`/api/applications/${id}`);
  const { data: bank } = useApi<ResumeBank>("/api/resume");
  const [resume, setResume] = useState<TailoredResume | null>(null);
  const [cover, setCover] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [pdfVersion, setPdfVersion] = useState(0);

  // Load server copy into the editor once (not on every poll).
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (data && !loaded) {
      const t = setTimeout(() => {
        setResume(data.resume_json);
        setCover(data.cover_letter || "");
        setLoaded(true);
      }, 0);
      return () => clearTimeout(t);
    }
  }, [data, loaded]);

  if (!data || !resume) return <div className="text-sm text-violet-900/60">Loading…</div>;

  const edit = (fn: (r: TailoredResume) => void) => {
    const c = structuredClone(resume);
    fn(c);
    setResume(c);
    setDirty(true);
  };

  const saveChanges = async () => {
    setBusy("save");
    try {
      await send(`/api/applications/${id}`, "POST", { action: "update_review", resume, coverLetter: cover });
      setDirty(false);
      setPdfVersion((v) => v + 1);
      await reload();
      toast("Preview updated");
    } catch (e) {
      toast(String(e), "error");
    } finally {
      setBusy(null);
    }
  };

  const act = async (action: string) => {
    setBusy(action);
    try {
      if (dirty) await send(`/api/applications/${id}`, "POST", { action: "update_review", resume, coverLetter: cover });
      await send(`/api/applications/${id}`, "POST", { action });
      if (action === "approve") {
        confetti();
        toast("Approved. Applyer is sending it now.");
      } else if (action === "mark_applied") {
        confetti(40);
        toast("Nice, marked as applied");
      } else toast("Skipped");
      router.push("/actions");
    } catch (e) {
      toast(String(e), "error");
      setBusy(null);
    }
  };

  const regenerateCover = async () => {
    setBusy("cover");
    try {
      const r = await send<{ coverLetter: string }>(`/api/applications/${id}`, "POST", { action: "regenerate_cover" });
      setCover(r.coverLetter);
      toast("New cover letter written");
    } catch (e) {
      toast(String(e), "error");
    } finally {
      setBusy(null);
    }
  };

  const usedIds = new Set([...resume.experiences, ...resume.projects].map((i) => i.id));
  const spare = (bank?.items || []).filter((i) => !i.disabled && !usedIds.has(i.id));
  const report = data.ats_report;
  const reviewable = ["awaiting_review", "awaiting_confirmation", "manual_required", "ready_manual", "failed", "dry_run"].includes(data.status);

  const section = (kind: "experiences" | "projects") => (
    <div className="space-y-3">
      {resume[kind].map((item, idx) => (
        <div key={item.id} className="rounded-2xl border border-violet-100 bg-violet-50/30 p-4">
          <div className="mb-2 flex items-start gap-2">
            <Lock className="mt-0.5 size-3.5 shrink-0 text-violet-300" aria-label="Names are never changed" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-violet-950">
                {item.title}
                {item.organization && <span className="font-normal text-violet-900/60"> · {item.organization}</span>}
              </div>
              {kind === "projects" && item.technologies.length > 0 && <div className="text-xs text-violet-900/50">{item.technologies.join(", ")}</div>}
            </div>
            <button onClick={() => edit((r) => r[kind].splice(idx, 1))} className="rounded-lg p-1 text-violet-900/40 hover:bg-rose-50 hover:text-rose-600" title="Remove from this resume">
              <X className="size-4" />
            </button>
          </div>
          <div className="space-y-2">
            {item.bullets.map((b, bi) => (
              <div key={bi} className="flex gap-2">
                <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-fuchsia-400" />
                <Textarea value={b} onChange={(e) => edit((r) => (r[kind][idx].bullets[bi] = e.target.value))} className="min-h-0 py-1.5 text-[13px]" rows={2} />
                <button onClick={() => edit((r) => r[kind][idx].bullets.splice(bi, 1))} className="self-start rounded-lg p-1.5 text-violet-900/30 hover:text-rose-600" title="Delete bullet">
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}
            <button onClick={() => edit((r) => r[kind][idx].bullets.push(""))} className="ml-3.5 inline-flex items-center gap-1 text-xs font-semibold text-fuchsia-700 hover:underline">
              <Plus className="size-3" /> bullet
            </button>
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start gap-4">
        <Link href="/actions" className="mt-1.5 rounded-xl p-1.5 text-violet-900/50 hover:bg-violet-100">
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-fuchsia-700">About to apply</div>
          <h1 className="font-display text-3xl font-bold text-violet-950">{data.title}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-violet-900/60">
            {data.company_name} {data.location && `· ${data.location}`}
            <StatusBadge status={data.status} />
            <a href={data.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-fuchsia-700 hover:underline">
              Posting <ExternalLink className="size-3.5" />
            </a>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.05fr_1fr]">
        <div className="space-y-6">
          <Card title="Experience" description="Company names, titles and dates are locked. Edit the bullets freely.">
            {section("experiences")}
          </Card>
          <Card title="Projects">
            {section("projects")}
          </Card>
          {spare.length > 0 && (
            <Card title="Swap in from your bank">
              <div className="flex flex-wrap gap-2">
                {spare.map((i: ResumeItem) => (
                  <button
                    key={i.id}
                    onClick={() => edit((r) => (i.kind === "experience" ? r.experiences : r.projects).push(structuredClone(i)))}
                    className="inline-flex items-center gap-1 rounded-full border border-violet-200 px-3 py-1 text-xs font-semibold text-violet-900 hover:border-fuchsia-300 hover:bg-fuchsia-50"
                  >
                    <Plus className="size-3" /> {i.title}
                  </button>
                ))}
              </div>
            </Card>
          )}
          <Card title="Skills">
            <div className="space-y-3">
              {resume.skills.map((g, gi) => (
                <div key={gi}>
                  <div className="mb-1 text-xs font-semibold text-violet-900/70">{g.name}</div>
                  <TagInput value={g.items} onChange={(v) => edit((r) => (r.skills[gi].items = v))} />
                </div>
              ))}
            </div>
          </Card>
          <Card
            title="Cover letter"
            actions={
              <Button size="sm" variant="ghost" onClick={regenerateCover} loading={busy === "cover"}>
                <Sparkles className="size-3.5" /> Rewrite
              </Button>
            }
          >
            <Textarea value={cover} onChange={(e) => (setCover(e.target.value), setDirty(true))} className="min-h-64 text-[13px] leading-relaxed" placeholder="No cover letter. It's only uploaded when the form asks for one." />
          </Card>
        </div>

        <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <Card
            title={
              <span className="flex items-center gap-2">
                Resume preview <AtsScore score={data.ats_score} />
              </span>
            }
            actions={
              <Button size="sm" variant={dirty ? "primary" : "secondary"} onClick={saveChanges} loading={busy === "save"} disabled={!dirty}>
                <RefreshCw className="size-3.5" /> {dirty ? "Update preview" : "Up to date"}
              </Button>
            }
            className="[&>div:last-child]:p-3"
          >
            {data.resume_pdf && <iframe key={pdfVersion} src={`/api/files/${data.resume_pdf}?v=${pdfVersion}#view=FitH&toolbar=0`} className="h-[600px] w-full rounded-xl border border-violet-100" />}
            {report && (
              <div className="mt-3 flex flex-wrap gap-1.5 px-1">
                {report.matched.map((k) => <Badge key={k} color="green">{k}</Badge>)}
                {report.missing.map((k) => <Badge key={k} color="red">{k}</Badge>)}
              </div>
            )}
          </Card>

          {reviewable && (
            <div className="flex flex-wrap gap-2 rounded-2xl border border-violet-100 bg-white p-3 shadow-sm">
              <Button variant="ghost" onClick={() => act("decline")} loading={busy === "decline"}>
                <X className="size-4" /> Skip
              </Button>
              <a href={data.url} target="_blank" rel="noreferrer">
                <Button variant="secondary">
                  <ExternalLink className="size-4" /> Open posting
                </Button>
              </a>
              <Button variant="secondary" onClick={() => act("mark_applied")} loading={busy === "mark_applied"} title="I submitted it myself">
                <Check className="size-4" /> Mark applied
              </Button>
              <Button className={cx("flex-1")} onClick={() => act("approve")} loading={busy === "approve"}>
                <Send className="size-4" /> Approve & send
              </Button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
