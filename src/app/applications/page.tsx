"use client";

import { CheckCircle2, ChevronRight, Download, ExternalLink, FileCode2, ListChecks, RotateCcw, Search, Trash2, XCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { send, toast, useApi } from "@/components/hooks";
import { AtsScore, Badge, Button, Card, Empty, Input, Loading, PageHeader, Select, Sheet, STATUS, StatusBadge, timeAgo } from "@/components/ui";

type Row = {
  id: number;
  company_name: string;
  title: string;
  url: string;
  status: string;
  resume_pdf: string | null;
  ats_score: number | null;
  updated_at: string;
  applied_at: string | null;
  location: string | null;
};

type Detail = Row & {
  resume_tex: string | null;
  error: string | null;
  source: string | null;
  created_at: string;
  screenshot: string | null;
  description: string | null;
  cover_letter: string | null;
  ats_report: { score: number; keywordScore: number; matched: string[]; missing: string[]; parseChecks: { name: string; ok: boolean; detail?: string }[] } | null;
  answers: { question: string; answer: unknown; source: string }[];
};

export default function Applications() {
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const { data, reload } = useApi<Row[]>(`/api/applications?status=${status}`, { poll: 15000 });
  const rows = useMemo(() => (data || []).filter((r) => `${r.company_name} ${r.title}`.toLowerCase().includes(q.toLowerCase())), [data, q]);

  return (
    <>
      <PageHeader title="Applications" description="Every application, with the exact resume that was sent." />
      <div className="mb-4 flex flex-col gap-2.5 sm:flex-row">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3.5 top-3 size-4 text-faint" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search company or role" className="pl-10" />
        </div>
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="sm:w-52"
          options={[{ value: "all", label: "All statuses" }, ...Object.entries(STATUS).filter(([k]) => k !== "skipped").map(([value, s]) => ({ value, label: s.label }))]}
        />
      </div>

      {!data ? (
        <Loading />
      ) : !rows.length ? (
        <Card>
          <Empty icon={<ListChecks className="size-5" />} title="No applications yet">
            They appear here as soon as Applyer starts working through matching jobs.
          </Empty>
        </Card>
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.id}>
                <button onClick={() => setOpenId(r.id)} className="flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-subtle/60">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{r.title}</div>
                    <div className="mt-0.5 truncate text-[13px] text-muted">
                      {r.company_name}
                      {r.location ? ` · ${r.location}` : ""}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2 sm:hidden">
                      <StatusBadge status={r.status} />
                      <AtsScore score={r.ats_score} label />
                    </div>
                  </div>
                  <div className="hidden items-center gap-3 sm:flex">
                    <AtsScore score={r.ats_score} label />
                    <StatusBadge status={r.status} />
                    <span className="w-16 text-right text-xs text-faint">{timeAgo(r.applied_at || r.updated_at)}</span>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-faint" />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {openId !== null && <Detail id={openId} onClose={() => setOpenId(null)} onChange={reload} />}
    </>
  );
}

function Detail({ id, onClose, onChange }: { id: number; onClose: () => void; onChange: () => void }) {
  const { data: d, reload } = useApi<Detail>(`/api/applications/${id}`, { poll: 10000 });
  const [busy, setBusy] = useState<string | null>(null);
  const act = async (action: string, msg: string) => {
    setBusy(action);
    try {
      await send(`/api/applications/${id}`, "POST", { action });
      toast(msg);
      onChange();
      if (action === "delete") onClose();
      else reload();
    } catch (e) {
      toast(String(e), "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet open onClose={onClose} wide title={d ? d.company_name : "Loading…"}>
      {d && (
        <div className="space-y-7">
          <div>
            <h2 className="text-lg font-semibold leading-snug">{d.title}</h2>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <StatusBadge status={d.status} />
              {d.source && <Badge>{d.source}</Badge>}
              <span className="text-xs text-faint">created {timeAgo(d.created_at)}</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <a href={d.url} target="_blank" rel="noreferrer">
                <Button size="sm" variant="secondary">
                  <ExternalLink className="size-3.5" /> Posting
                </Button>
              </a>
              {d.status !== "applied" && (
                <>
                  <Button size="sm" variant="secondary" onClick={() => act("retry", "Trying again…")} loading={busy === "retry"}>
                    <RotateCcw className="size-3.5" /> Try again
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => act("mark_applied", "Marked as applied")} loading={busy === "mark_applied"}>
                    Mark applied
                  </Button>
                </>
              )}
              <Button size="sm" variant="danger" onClick={() => act("delete", "Deleted")} loading={busy === "delete"} aria-label="Delete record">
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          </div>

          {d.error && <div className="rounded-xl bg-amber-500/10 px-4 py-3 text-[13px] leading-relaxed text-amber-800 dark:text-amber-300">{d.error}</div>}

          {d.resume_pdf && (
            <section>
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="text-sm font-semibold">Resume sent</h3>
                <div className="flex gap-1">
                  <a href={`/api/files/${d.resume_pdf}?download`}>
                    <Button size="sm" variant="ghost">
                      <Download className="size-3.5" /> PDF
                    </Button>
                  </a>
                  {d.resume_tex && (
                    <a href={`/api/files/${d.resume_tex}?download`}>
                      <Button size="sm" variant="ghost">
                        <FileCode2 className="size-3.5" /> .tex
                      </Button>
                    </a>
                  )}
                </div>
              </div>
              <iframe src={`/api/files/${d.resume_pdf}#view=FitH&toolbar=0`} className="h-[480px] w-full rounded-xl border border-line bg-white" />
            </section>
          )}

          {d.ats_report && (
            <section>
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                ATS check <AtsScore score={d.ats_report.score} />
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {d.ats_report.matched.map((k) => <Badge key={k} tone="green">{k}</Badge>)}
                {d.ats_report.missing.map((k) => <Badge key={k} tone="red">{k}</Badge>)}
              </div>
              <ul className="mt-3 grid gap-1.5 text-[13px] sm:grid-cols-2">
                {d.ats_report.parseChecks.map((c) => (
                  <li key={c.name} className="flex items-center gap-2">
                    {c.ok ? <CheckCircle2 className="size-4 text-emerald-500" /> : <XCircle className="size-4 text-rose-500" />}
                    {c.name}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {d.cover_letter && (
            <section>
              <h3 className="mb-2.5 text-sm font-semibold">Cover letter</h3>
              <div className="whitespace-pre-wrap rounded-xl bg-subtle p-4 text-[13px] leading-relaxed">{d.cover_letter}</div>
            </section>
          )}

          {d.answers.length > 0 && (
            <section>
              <h3 className="mb-2.5 text-sm font-semibold">Form answers</h3>
              <dl className="divide-y divide-line rounded-xl border border-line text-[13px]">
                {d.answers.map((a, i) => (
                  <div key={i} className="grid gap-1 px-4 py-2.5 sm:grid-cols-5 sm:gap-3">
                    <dt className="text-muted sm:col-span-2">{a.question}</dt>
                    <dd className="break-words sm:col-span-3">
                      {/[\\/](resumes|uploads)[\\/]/.test(String(a.answer)) ? "Attached file" : String(a.answer)}
                      {a.source === "ai" && <Badge tone="violet" className="ml-1.5">AI</Badge>}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {d.screenshot && (
            <section>
              <h3 className="mb-2.5 text-sm font-semibold">Screenshot</h3>
              <a href={`/api/files/${d.screenshot}`} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/files/${d.screenshot}`} alt="The application page" className="max-h-[520px] w-full rounded-xl border border-line object-cover object-top" />
              </a>
            </section>
          )}

          {d.description && (
            <section>
              <h3 className="mb-2.5 text-sm font-semibold">Job description</h3>
              <div className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl bg-subtle p-4 text-[13px] leading-relaxed text-muted">{d.description}</div>
            </section>
          )}
        </div>
      )}
    </Sheet>
  );
}
