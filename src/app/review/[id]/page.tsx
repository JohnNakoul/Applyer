"use client";

import { ArrowLeft, Check, ExternalLink, Lock, Plus, RefreshCw, Send, Sparkles, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { confetti, send, toast, useApi } from "@/components/hooks";
import { AtsScore, Badge, Button, Card, IconButton, Loading, Segmented, StatusBadge, TagInput, Textarea } from "@/components/ui";
import type { AtsReport, ResumeBank, TailoredResume } from "@/lib/types";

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
  prepared_answers: { question: string; answer: string }[];
};

export default function Review() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, reload } = useApi<Detail>(`/api/applications/${id}`);
  const { data: bank } = useApi<ResumeBank>("/api/resume");
  const [resume, setResume] = useState<TailoredResume | null>(null);
  const [cover, setCover] = useState("");
  const [qa, setQa] = useState<{ question: string; answer: string }[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [pdfVersion, setPdfVersion] = useState(0);
  const [view, setView] = useState<"edit" | "preview">("edit");

  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!data || loaded) return;
    const t = setTimeout(() => {
      setResume(data.resume_json);
      setCover(data.cover_letter || "");
      setQa(data.prepared_answers || []);
      setLoaded(true);
    }, 0);
    return () => clearTimeout(t);
  }, [data, loaded]);

  if (!data || !resume) return <Loading />;

  const edit = (fn: (r: TailoredResume) => void) => {
    const c = structuredClone(resume);
    fn(c);
    setResume(c);
    setDirty(true);
  };
  const saveChanges = async () => {
    setBusy("save");
    try {
      await send(`/api/applications/${id}`, "POST", { action: "update_review", resume, coverLetter: cover, preparedAnswers: qa });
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
      if (dirty) await send(`/api/applications/${id}`, "POST", { action: "update_review", resume, coverLetter: cover, preparedAnswers: qa });
      await send(`/api/applications/${id}`, "POST", { action });
      if (action === "approve") confetti();
      toast(action === "approve" ? "Approved. Sending now." : action === "mark_applied" ? "Marked as applied" : "Skipped");
      router.push("/actions");
    } catch (e) {
      toast(String(e), "error");
      setBusy(null);
    }
  };
  const rewriteCover = async () => {
    setBusy("cover");
    try {
      const r = await send<{ coverLetter: string }>(`/api/applications/${id}`, "POST", { action: "regenerate_cover" });
      setCover(r.coverLetter);
      setDirty(true);
    } catch (e) {
      toast(String(e), "error");
    } finally {
      setBusy(null);
    }
  };

  const used = new Set([...resume.experiences, ...resume.projects].map((i) => i.id));
  const spare = (bank?.items || []).filter((i) => !i.disabled && !used.has(i.id));
  const reviewable = !["applied", "processing", "queued"].includes(data.status);

  const section = (kind: "experiences" | "projects") => (
    <div className="space-y-3">
      {resume[kind].length === 0 && <p className="text-[13px] text-muted">None on this resume.</p>}
      {resume[kind].map((item, idx) => (
        <div key={item.id} className="rounded-xl border border-line p-4">
          <div className="mb-3 flex items-start gap-2">
            <Lock className="mt-0.5 size-3.5 shrink-0 text-faint" aria-label="Names and dates are never changed" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">
                {item.title}
                {item.organization && <span className="font-normal text-muted"> · {item.organization}</span>}
              </div>
              {kind === "projects" && item.technologies.length > 0 && <div className="text-xs text-muted">{item.technologies.join(", ")}</div>}
            </div>
            <IconButton label="Remove from this resume" onClick={() => edit((r) => void r[kind].splice(idx, 1))}>
              <X className="size-4" />
            </IconButton>
          </div>
          <div className="space-y-2">
            {item.bullets.map((b, bi) => (
              <div key={bi} className="flex gap-2">
                <Textarea value={b} onChange={(e) => edit((r) => void (r[kind][idx].bullets[bi] = e.target.value))} className="min-h-0 py-2 text-sm" rows={2} />
                <IconButton label="Delete bullet" onClick={() => edit((r) => void r[kind][idx].bullets.splice(bi, 1))}>
                  <Trash2 className="size-4" />
                </IconButton>
              </div>
            ))}
            <Button size="sm" variant="ghost" onClick={() => edit((r) => void r[kind][idx].bullets.push(""))}>
              <Plus className="size-3.5" /> Bullet
            </Button>
          </div>
        </div>
      ))}
    </div>
  );

  const preview = (
    <Card
      title={
        <span className="flex items-center gap-2">
          Preview <AtsScore score={data.ats_score} label />
        </span>
      }
      actions={
        <Button size="sm" variant={dirty ? "accent" : "secondary"} onClick={saveChanges} loading={busy === "save"} disabled={!dirty}>
          <RefreshCw className="size-3.5" /> {dirty ? "Update" : "Up to date"}
        </Button>
      }
    >
      {data.resume_pdf && <iframe key={pdfVersion} src={`/api/files/${data.resume_pdf}?v=${pdfVersion}#view=FitH&toolbar=0`} className="h-[70dvh] w-full rounded-xl border border-line bg-white lg:h-[620px]" />}
      {data.ats_report && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {data.ats_report.matched.map((k) => <Badge key={k} tone="green">{k}</Badge>)}
          {data.ats_report.missing.map((k) => <Badge key={k} tone="red">{k}</Badge>)}
        </div>
      )}
    </Card>
  );

  return (
    <div className="pb-24 lg:pb-0">
      <div className="mb-6 flex items-start gap-3">
        <Link href="/actions" className="mt-1 rounded-xl p-1.5 text-muted hover:bg-subtle" aria-label="Back">
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted">Ready to send</p>
          <h1 className="text-2xl font-semibold tracking-tight">{data.title}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted">
            {data.company_name}
            {data.location && ` · ${data.location}`}
            <StatusBadge status={data.status} />
            <a href={data.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
              Posting <ExternalLink className="size-3.5" />
            </a>
          </div>
        </div>
      </div>

      <div className="mb-4 lg:hidden">
        <Segmented value={view} onChange={setView} options={[{ value: "edit", label: "Edit" }, { value: "preview", label: "Preview" }]} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.05fr_1fr]">
        <div className={view === "preview" ? "hidden lg:block" : "space-y-5"}>
          <Card title="Experience" description="Company names, titles and dates stay locked. Edit the bullets however you like.">
            {section("experiences")}
          </Card>
          <Card title="Projects">{section("projects")}</Card>
          {spare.length > 0 && (
            <Card title="Swap something in">
              <div className="flex flex-wrap gap-2">
                {spare.map((i) => (
                  <Button key={i.id} size="sm" variant="secondary" onClick={() => edit((r) => void (i.kind === "experience" ? r.experiences : r.projects).push(structuredClone(i)))}>
                    <Plus className="size-3.5" /> {i.title}
                  </Button>
                ))}
              </div>
            </Card>
          )}
          <Card title="Skills">
            <div className="space-y-3">
              {resume.skills.map((g, gi) => (
                <div key={gi}>
                  <div className="mb-1.5 text-xs font-medium text-muted">{g.name}</div>
                  <TagInput value={g.items} onChange={(v) => edit((r) => void (r.skills[gi].items = v))} />
                </div>
              ))}
            </div>
          </Card>
          <Card
            title="Cover letter"
            actions={
              <Button size="sm" variant="ghost" onClick={rewriteCover} loading={busy === "cover"}>
                <Sparkles className="size-3.5" /> Rewrite
              </Button>
            }
          >
            <Textarea value={cover} onChange={(e) => (setCover(e.target.value), setDirty(true))} className="min-h-64 leading-relaxed" placeholder="No cover letter. One is only uploaded when the form asks for it." />
          </Card>
          {qa.length > 0 && (
            <Card title="Your answers to the form's questions" description="Written by the AI from your resume and the job description. Edit anything; these are exactly what gets sent.">
              <div className="space-y-5">
                {qa.map((x, i) => (
                  <div key={i}>
                    <div className="mb-1.5 text-[13px] font-medium leading-snug">{x.question}</div>
                    <Textarea
                      value={x.answer}
                      onChange={(e) => (setQa(qa.map((y, j) => (j === i ? { ...y, answer: e.target.value } : y))), setDirty(true))}
                      className="min-h-28 leading-relaxed"
                      placeholder="Leave empty to let the AI answer while applying."
                    />
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>

        <div className={view === "edit" ? "hidden lg:block" : ""}>
          <div className="space-y-4 lg:sticky lg:top-6">
            {preview}
            {reviewable && (
              <div className="hidden gap-2 lg:flex">
                <Button variant="ghost" onClick={() => act("decline")} loading={busy === "decline"}>Skip</Button>
                <Button variant="secondary" onClick={() => act("mark_applied")} loading={busy === "mark_applied"}>
                  <Check className="size-4" /> I applied myself
                </Button>
                <Button className="flex-1" onClick={() => act("approve")} loading={busy === "approve"}>
                  <Send className="size-4" /> Approve and send
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Phone action bar */}
      {reviewable && (
        <div className="pb-safe fixed inset-x-0 bottom-[57px] z-30 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur lg:hidden">
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => act("decline")} loading={busy === "decline"}>Skip</Button>
            <Button className="flex-1" onClick={() => act("approve")} loading={busy === "approve"}>
              <Send className="size-4" /> Approve and send
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
