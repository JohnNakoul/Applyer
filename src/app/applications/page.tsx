"use client";

import { CheckCircle2, Download, ExternalLink, FileCode2, ListChecks, RotateCcw, Search, Trash2, XCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { send, toast, useApi } from "@/components/hooks";
import { AtsScore, Badge, Button, Card, Drawer, Empty, Input, PageHeader, Select, STATUS, StatusBadge, timeAgo } from "@/components/ui";

type Row = {
  id: number;
  company_name: string;
  title: string;
  url: string;
  status: string;
  resume_pdf: string | null;
  resume_tex: string | null;
  ats_score: number | null;
  error: string | null;
  created_at: string;
  updated_at: string;
  applied_at: string | null;
  location: string | null;
  source: string | null;
};

type Detail = Row & {
  screenshot: string | null;
  description: string | null;
  ats_report: { score: number; keywordScore: number; matched: string[]; missing: string[]; parseChecks: { name: string; ok: boolean; detail?: string }[] } | null;
  answers: { question: string; answer: unknown; source: string }[];
  resume_json: { experiences: { title: string; organization?: string }[]; projects: { title: string; technologies: string[] }[] } | null;
};

export default function Applications() {
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const { data, reload } = useApi<Row[]>(`/api/applications?status=${status}`, { poll: 8000 });

  const rows = useMemo(() => (data || []).filter((r) => `${r.company_name} ${r.title}`.toLowerCase().includes(q.toLowerCase())), [data, q]);

  return (
    <>
      <PageHeader title="Applications" description="Every application, with the exact resume that was sent." />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative w-72">
          <Search className="absolute left-3 top-2.5 size-4 text-violet-900/40" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search company or role" className="pl-9" />
        </div>
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="w-52"
          options={[{ value: "all", label: "All statuses" }, ...Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label }))]}
        />
      </div>

      <Card className="overflow-hidden [&>div]:p-0">
        {!rows.length ? (
          <Empty icon={<ListChecks className="size-8" />} title="No applications yet">
            They show up here as soon as Applyer starts working through matching jobs.
          </Empty>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-violet-50 bg-violet-50/50 text-left text-xs font-medium text-violet-900/60">
              <tr>
                <th className="px-5 py-2.5">Role</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">ATS</th>
                <th className="px-3 py-2.5">Updated</th>
                <th className="px-5 py-2.5 text-right">Resume</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-violet-50">
              {rows.map((r) => (
                <tr key={r.id} className="cursor-pointer hover:bg-violet-50/60" onClick={() => setOpenId(r.id)}>
                  <td className="max-w-md px-5 py-3">
                    <div className="truncate font-medium text-violet-950">{r.title}</div>
                    <div className="truncate text-[13px] text-violet-900/60">
                      {r.company_name}
                      {r.location ? ` · ${r.location}` : ""}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="px-3 py-3">
                    <AtsScore score={r.ats_score} />
                  </td>
                  <td className="px-3 py-3 text-[13px] text-violet-900/60">{timeAgo(r.applied_at || r.updated_at)}</td>
                  <td className="px-5 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                    {r.resume_pdf ? (
                      <a href={`/api/files/${r.resume_pdf}`} target="_blank" rel="noreferrer" className="text-[13px] font-medium text-fuchsia-700 hover:underline">
                        PDF
                      </a>
                    ) : (
                      <span className="text-xs text-violet-900/40">n/a</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {openId !== null && <DetailDrawer id={openId} onClose={() => setOpenId(null)} onChange={reload} />}
    </>
  );
}

function DetailDrawer({ id, onClose, onChange }: { id: number; onClose: () => void; onChange: () => void }) {
  const { data: d, reload } = useApi<Detail>(`/api/applications/${id}`, { poll: 5000 });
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
    <Drawer open onClose={onClose} wide title={d ? `${d.title} · ${d.company_name}` : "Loading…"}>
      {d && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={d.status} />
            {d.source && <Badge>{d.source}</Badge>}
            <span className="text-xs text-violet-900/60">created {timeAgo(d.created_at)}</span>
            <div className="ml-auto flex gap-2">
              <a href={d.url} target="_blank" rel="noreferrer">
                <Button size="sm" variant="secondary">
                  <ExternalLink className="size-3.5" /> Posting
                </Button>
              </a>
              {d.status !== "applied" && (
                <>
                  <Button size="sm" variant="secondary" onClick={() => act("retry", "Re-running…")} loading={busy === "retry"}>
                    <RotateCcw className="size-3.5" /> Retry
                  </Button>
                  <Button size="sm" variant="success" onClick={() => act("mark_applied", "Marked as applied")} loading={busy === "mark_applied"}>
                    Mark applied
                  </Button>
                </>
              )}
              <Button size="sm" variant="danger" onClick={() => act("delete", "Deleted")} loading={busy === "delete"} title="Delete record">
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          </div>

          {d.error && <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">{d.error}</div>}

          {d.resume_pdf && (
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold">Resume sent</h3>
                <div className="flex gap-3 text-[13px]">
                  <a href={`/api/files/${d.resume_pdf}?download`} className="inline-flex items-center gap-1 text-fuchsia-700 hover:underline">
                    <Download className="size-3.5" /> PDF
                  </a>
                  {d.resume_tex && (
                    <a href={`/api/files/${d.resume_tex}?download`} className="inline-flex items-center gap-1 text-fuchsia-700 hover:underline">
                      <FileCode2 className="size-3.5" /> LaTeX (Overleaf)
                    </a>
                  )}
                </div>
              </div>
              <iframe src={`/api/files/${d.resume_pdf}#view=FitH&toolbar=0`} className="h-[520px] w-full rounded-lg border border-violet-100" />
            </section>
          )}

          {d.ats_report && (
            <section>
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                ATS check <AtsScore score={d.ats_report.score} />
                <span className="text-xs font-normal text-violet-900/60">keyword coverage {d.ats_report.keywordScore}%</span>
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {d.ats_report.matched.map((k) => (
                  <Badge key={k} color="green">{k}</Badge>
                ))}
                {d.ats_report.missing.map((k) => (
                  <Badge key={k} color="red">{k}</Badge>
                ))}
              </div>
              <ul className="mt-3 grid grid-cols-2 gap-1.5 text-[13px]">
                {d.ats_report.parseChecks.map((c) => (
                  <li key={c.name} className="flex items-center gap-1.5">
                    {c.ok ? <CheckCircle2 className="size-4 text-emerald-500" /> : <XCircle className="size-4 text-red-500" />}
                    {c.name}
                    {c.detail && <span className="text-violet-900/40">({c.detail})</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {d.answers.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-semibold">Form answers</h3>
              <dl className="divide-y divide-violet-50 rounded-lg border border-violet-100 text-[13px]">
                {d.answers.map((a, i) => (
                  <div key={i} className="grid grid-cols-5 gap-3 px-3 py-2">
                    <dt className="col-span-2 text-violet-900/60">{a.question}</dt>
                    <dd className="col-span-3 whitespace-pre-wrap break-words">
                      {String(a.answer).includes(":\\") || String(a.answer).includes("/resumes/") ? "📎 file" : String(a.answer)}
                      {a.source === "ai" && <Badge color="violet" className="ml-1.5">AI</Badge>}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {d.screenshot && (
            <section>
              <h3 className="mb-2 text-sm font-semibold">Screenshot</h3>
              <a href={`/api/files/${d.screenshot}`} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/files/${d.screenshot}`} alt="Application page" className="max-h-[600px] w-full rounded-lg border border-violet-100 object-cover object-top" />
              </a>
            </section>
          )}

          {d.description && (
            <section>
              <h3 className="mb-2 text-sm font-semibold">Job description</h3>
              <div className="max-h-80 overflow-y-auto whitespace-pre-wrap rounded-lg bg-violet-50/50 p-3 text-[13px] text-violet-950/80">{d.description}</div>
            </section>
          )}
        </div>
      )}
    </Drawer>
  );
}
