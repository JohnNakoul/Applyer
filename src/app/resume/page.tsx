"use client";

import { CheckCircle2, FileUp, FlaskConical, GripVertical, Hammer, Pencil, Pin, Plus, Save, Trash2, Upload, XCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { send, toast, useApi } from "@/components/hooks";
import { AtsScore, Badge, Button, Card, cx, Drawer, Empty, Field, Input, PageHeader, TagInput, Textarea, timeAgo } from "@/components/ui";
import type { ResumeBank, ResumeItem } from "@/lib/types";
import { CoverLetterCard, ResumeRater } from "@/components/ResumeExtras";

const uid = () => Math.random().toString(36).slice(2, 10);
const blank = (kind: ResumeItem["kind"]): ResumeItem => ({ id: uid(), kind, title: "", organization: "", bullets: [""], technologies: [], onMainResume: false });

export default function ResumePage() {
  const { data, setData } = useApi<ResumeBank>("/api/resume");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<ResumeItem | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const mainRef = useRef<HTMLInputElement>(null);
  const extraRef = useRef<HTMLInputElement>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasted, setPasted] = useState("");

  const change = (fn: (b: ResumeBank) => ResumeBank) => {
    setData((d) => (d ? fn(structuredClone(d)) : d));
    setDirty(true);
  };

  const save = async () => {
    if (!data) return;
    setSaving(true);
    try {
      await send("/api/resume", "PUT", data);
      setDirty(false);
      toast("Resume bank saved");
    } catch (e) {
      toast(String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  const upload = async (mode: "replace" | "append", file?: File, text?: string) => {
    if (dirty && !confirm("You have unsaved edits that the import will overwrite. Continue?")) return;
    const fd = new FormData();
    fd.set("mode", mode);
    if (file) fd.set("file", file);
    if (text) fd.set("text", text);
    setUploading(mode);
    try {
      const r = await send<{ bank: ResumeBank; added?: number }>("/api/resume/import", "POST", fd);
      setData(r.bank);
      setDirty(false);
      toast(mode === "replace" ? "Resume imported. Review it below." : `Added ${r.added} item(s)`);
      setPasteOpen(false);
      setPasted("");
    } catch (e) {
      toast(String(e instanceof Error ? e.message : e), "error");
    } finally {
      setUploading(null);
    }
  };

  // Warn before leaving with unsaved edits.
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => dirty && e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  if (!data) return <div className="text-sm text-violet-900/60">Loading…</div>;
  const exps = data.items.filter((i) => i.kind === "experience");
  const projs = data.items.filter((i) => i.kind === "project");

  const saveItem = (item: ResumeItem) => {
    change((b) => {
      const clean = { ...item, bullets: item.bullets.map((x) => x.trim()).filter(Boolean) };
      const idx = b.items.findIndex((i) => i.id === item.id);
      if (idx >= 0) b.items[idx] = clean;
      else b.items.push(clean);
      return b;
    });
    setEditing(null);
  };

  const ItemCard = ({ item }: { item: ResumeItem }) => (
    <div className={cx("group rounded-2xl border p-3.5", item.disabled ? "border-dashed border-violet-100 opacity-50" : "border-violet-100")}>
      <div className="flex items-start gap-2">
        <GripVertical className="mt-0.5 size-4 shrink-0 text-violet-200" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-medium">{item.title || "Untitled"}</span>
            {item.organization && <span className="text-[13px] text-violet-900/60">· {item.organization}</span>}
            {item.onMainResume && <Badge color="indigo">Main resume</Badge>}
            {item.pinned && <Badge color="amber">Pinned</Badge>}
          </div>
          <div className="text-xs text-violet-900/60">{[item.startDate, item.endDate].filter(Boolean).join(" – ")}</div>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[13px] text-violet-900/70">
            {item.bullets.slice(0, 3).map((b, i) => (
              <li key={i} className="line-clamp-1">{b}</li>
            ))}
            {item.bullets.length > 3 && <li className="list-none text-violet-900/40">+{item.bullets.length - 3} more</li>}
          </ul>
          {item.technologies.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {item.technologies.map((t) => (
                <span key={t} className="rounded bg-violet-100 px-1.5 py-0.5 text-[11px] text-violet-900/70">{t}</span>
              ))}
            </div>
          )}
        </div>
        <div className="flex shrink-0 gap-0.5 opacity-60 group-hover:opacity-100">
          <button title={item.pinned ? "Unpin" : "Always include"} onClick={() => change((b) => (b.items.find((i) => i.id === item.id)!.pinned = !item.pinned, b))} className={cx("rounded p-1.5 hover:bg-violet-100", item.pinned && "text-amber-600")}>
            <Pin className="size-3.5" />
          </button>
          <button title="Edit" onClick={() => setEditing(structuredClone(item))} className="rounded p-1.5 hover:bg-violet-100">
            <Pencil className="size-3.5" />
          </button>
          <button title="Delete" onClick={() => confirm(`Delete "${item.title}"?`) && change((b) => ({ ...b, items: b.items.filter((i) => i.id !== item.id) }))} className="rounded p-1.5 hover:bg-red-50 hover:text-red-600">
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <PageHeader
        title="Resume"
        description="Your main resume plus a bank of extra experiences and projects. Tailoring picks the best ones for each job."
        actions={
          <Button onClick={save} loading={saving} disabled={!dirty}>
            <Save className="size-4" /> {dirty ? "Save changes" : "Saved"}
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 md:grid-cols-2">
        <Card title="Main resume" description="PDF, Word (.docx), LaTeX (.tex from Overleaf), Markdown or text.">
          {data.source ? (
            <p className="mb-3 text-[13px] text-violet-900/70">
              Imported <b>{data.source.filename}</b> ({data.source.format}) {timeAgo(data.source.importedAt)}.
            </p>
          ) : (
            <p className="mb-3 text-[13px] text-violet-900/60">No resume imported yet.</p>
          )}
          <input ref={mainRef} type="file" accept=".pdf,.docx,.tex,.txt,.md" hidden onChange={(e) => e.target.files?.[0] && upload("replace", e.target.files[0])} />
          <Button onClick={() => mainRef.current?.click()} loading={uploading === "replace"}>
            <Upload className="size-4" /> {data.source ? "Re-import resume" : "Import resume"}
          </Button>
          <p className="mt-2 text-xs text-violet-900/60">Tip for Overleaf: Menu → Download → Source, then upload the main .tex file.</p>
          <Link href="/resume/build" className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-fuchsia-700 hover:underline">
            <Hammer className="size-3.5" /> {data.source ? "Rebuild it step by step" : "No resume? Build one step by step"}
          </Link>
        </Card>
        <Card title="Extra experiences & projects" description="Things that can be swapped onto your resume when they fit a job better.">
          <input ref={extraRef} type="file" accept=".pdf,.docx,.tex,.txt,.md" hidden onChange={(e) => e.target.files?.[0] && upload("append", e.target.files[0])} />
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => extraRef.current?.click()} loading={uploading === "append" && !pasteOpen}>
              <FileUp className="size-4" /> From a file
            </Button>
            <Button variant="secondary" onClick={() => setPasteOpen(true)}>
              Paste text
            </Button>
            <Button variant="secondary" onClick={() => setEditing(blank("project"))}>
              <Plus className="size-4" /> Add manually
            </Button>
          </div>
        </Card>
      </div>

      {!data.items.length ? (
        <Card>
          <Empty title="Your resume bank is empty">
            Import your resume and Applyer splits it into experiences, projects and skills. No resume yet?
            <div className="mt-4">
              <Link href="/resume/build">
                <Button>
                  <Hammer className="size-4" /> Build my resume
                </Button>
              </Link>
            </div>
          </Empty>
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card title={`Experience (${exps.length})`} actions={<Button size="sm" variant="ghost" onClick={() => setEditing(blank("experience"))}><Plus className="size-3.5" /> Add</Button>}>
              <div className="space-y-2.5">{exps.map((i) => <ItemCard key={i.id} item={i} />)}</div>
            </Card>
            <Card title={`Projects (${projs.length})`} actions={<Button size="sm" variant="ghost" onClick={() => setEditing(blank("project"))}><Plus className="size-3.5" /> Add</Button>}>
              <div className="space-y-2.5">{projs.map((i) => <ItemCard key={i.id} item={i} />)}</div>
            </Card>
          </div>

          <Card title="Technical skills" description="Groups as they appear on your resume. Tailoring reorders them per job." actions={<Button size="sm" variant="ghost" onClick={() => change((b) => (b.skills.push({ name: "New group", items: [] }), b))}><Plus className="size-3.5" /> Group</Button>}>
            <div className="space-y-3">
              {data.skills.map((g, gi) => (
                <div key={gi} className="grid gap-3 md:grid-cols-[180px_1fr_auto]">
                  <Input value={g.name} onChange={(e) => change((b) => ((b.skills[gi].name = e.target.value), b))} />
                  <TagInput value={g.items} onChange={(v) => change((b) => ((b.skills[gi].items = v), b))} placeholder="Add skill, press Enter" />
                  <Button size="sm" variant="ghost" onClick={() => change((b) => (b.skills.splice(gi, 1), b))}>
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Education" actions={<Button size="sm" variant="ghost" onClick={() => change((b) => (b.education.push({ school: "", degree: "", field: "" }), b))}><Plus className="size-3.5" /> Add</Button>}>
            <div className="space-y-4">
              {data.education.map((e, i) => (
                <div key={i} className="grid gap-3 md:grid-cols-6">
                  {(["school", "degree", "field", "gpa", "startDate", "endDate"] as const).map((k) => (
                    <Field key={k} label={{ school: "School", degree: "Degree", field: "Field", gpa: "GPA", startDate: "Start", endDate: "Graduation" }[k]}>
                      <Input value={e[k] || ""} onChange={(ev) => change((b) => ((b.education[i][k] = ev.target.value), b))} />
                    </Field>
                  ))}
                </div>
              ))}
            </div>
          </Card>

          <ResumeRater onBankChange={(b) => (setData(b), setDirty(false))} />

          <CoverLetterCard />

          <TailorTest />
        </div>
      )}

      <Drawer open={pasteOpen} onClose={() => setPasteOpen(false)} title="Paste experiences or projects">
        <p className="mb-3 text-[13px] text-violet-900/60">Paste anything: a list of projects, an old resume, notes. AI extracts each experience/project with its technologies.</p>
        <Textarea value={pasted} onChange={(e) => setPasted(e.target.value)} className="min-h-80 font-mono text-xs" placeholder={"Project: Distributed cache in Go\n- Built a consistent-hashing cache...\nTech: Go, gRPC, Docker"} />
        <div className="mt-3 flex justify-end">
          <Button onClick={() => upload("append", undefined, pasted)} loading={uploading === "append"} disabled={!pasted.trim()}>
            Extract & add
          </Button>
        </div>
      </Drawer>

      {editing && <ItemEditor item={editing} onCancel={() => setEditing(null)} onSave={saveItem} />}
    </>
  );
}

function ItemEditor({ item, onSave, onCancel }: { item: ResumeItem; onSave: (i: ResumeItem) => void; onCancel: () => void }) {
  const [it, setIt] = useState(item);
  const set = <K extends keyof ResumeItem>(k: K, v: ResumeItem[K]) => setIt((x) => ({ ...x, [k]: v }));
  return (
    <Drawer open onClose={onCancel} title={item.title ? `Edit ${item.title}` : `New ${item.kind}`}>
      <div className="space-y-4">
        <div className="flex rounded-lg border border-violet-100 p-0.5 text-[13px]">
          {(["experience", "project"] as const).map((k) => (
            <button key={k} onClick={() => set("kind", k)} className={cx("flex-1 rounded-md py-1.5 capitalize", it.kind === k ? "bg-[#1b1236] text-white" : "text-violet-900/70")}>
              {k}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={it.kind === "experience" ? "Role title" : "Project name"} className="col-span-2">
            <Input value={it.title} onChange={(e) => set("title", e.target.value)} />
          </Field>
          {it.kind === "experience" ? (
            <>
              <Field label="Company">
                <Input value={it.organization || ""} onChange={(e) => set("organization", e.target.value)} />
              </Field>
              <Field label="Location">
                <Input value={it.location || ""} onChange={(e) => set("location", e.target.value)} />
              </Field>
            </>
          ) : (
            <Field label="Link" className="col-span-2">
              <Input value={it.link || ""} onChange={(e) => set("link", e.target.value)} placeholder="github.com/you/project" />
            </Field>
          )}
          <Field label="Start">
            <Input value={it.startDate || ""} onChange={(e) => set("startDate", e.target.value)} placeholder="May 2025" />
          </Field>
          <Field label="End">
            <Input value={it.endDate || ""} onChange={(e) => set("endDate", e.target.value)} placeholder="Aug 2025 / Present" />
          </Field>
        </div>
        <Field label="Technologies">
          <TagInput value={it.technologies} onChange={(v) => set("technologies", v)} placeholder="React, Node.js, PostgreSQL…" />
        </Field>
        <Field label="Bullet points" hint="One per line.">
          <Textarea value={it.bullets.join("\n")} onChange={(e) => set("bullets", e.target.value.split("\n"))} className="min-h-44" />
        </Field>
        <div className="space-y-3 rounded-lg bg-violet-50/50 p-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!!it.onMainResume} onChange={(e) => set("onMainResume", e.target.checked)} /> On my main resume (used when tailoring is off)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!!it.pinned} onChange={(e) => set("pinned", e.target.checked)} /> Pinned (always include)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!!it.disabled} onChange={(e) => set("disabled", e.target.checked)} /> Hidden (never use)
          </label>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button onClick={() => onSave(it)} disabled={!it.title.trim()}>Done</Button>
        </div>
        <p className="text-xs text-violet-900/60">Changes are applied to the list. Press “Save changes” at the top to keep them.</p>
      </div>
    </Drawer>
  );
}

type Preview = {
  cover: { text: string; score: number | null; matched: string[]; missing: string[] } | null;
  pdf: string;
  tex: string;
  report: { score: number; keywordScore: number; matched: string[]; missing: string[]; parseChecks: { name: string; ok: boolean; detail?: string }[] } | null;
};

function TailorTest() {
  const [jd, setJd] = useState("");
  const [title, setTitle] = useState("Software Engineer Intern");
  const [company, setCompany] = useState("");
  const [busy, setBusy] = useState(false);
  const [withCover, setWithCover] = useState(true);
  const [res, setRes] = useState<Preview | null>(null);

  const go = async () => {
    setBusy(true);
    try {
      setRes(await send<Preview>("/api/resume/preview", "POST", { title, company, description: jd, coverLetter: withCover }));
    } catch (e) {
      toast(String(e instanceof Error ? e.message : e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title={<span className="flex items-center gap-2"><FlaskConical className="size-4 text-fuchsia-600" /> Test tailoring</span>} description="Paste any job description to see the tailored resume, its ATS score and the tailored cover letter. Save resume changes first.">
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Job title"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Company"><Input value={company} onChange={(e) => setCompany(e.target.value)} /></Field>
      </div>
      <Field label="Job description" className="mt-3">
        <Textarea value={jd} onChange={(e) => setJd(e.target.value)} className="min-h-40" placeholder="Paste the full job description…" />
      </Field>
      <div className="mt-3 flex items-center justify-end gap-4">
        <label className="flex items-center gap-2 text-sm text-violet-900/75">
          <input type="checkbox" className="accent-fuchsia-600" checked={withCover} onChange={(e) => setWithCover(e.target.checked)} /> Also tailor my cover letter
        </label>
        <Button onClick={go} loading={busy} disabled={!jd.trim()}>
          {busy ? "Tailoring (can take ~30s)…" : "Tailor"}
        </Button>
      </div>
      {res && (
        <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_300px]">
          <iframe src={`/api/files/${res.pdf}#view=FitH&toolbar=0`} className="h-[640px] w-full rounded-lg border border-violet-100" />
          <div className="space-y-4 text-[13px]">
            {res.report && (
              <>
                <div className="flex items-center gap-2 text-sm font-semibold">
                  ATS score <AtsScore score={res.report.score} />
                </div>
                <div>
                  <div className="mb-1 text-violet-900/60">Keywords matched ({res.report.keywordScore}%)</div>
                  <div className="flex flex-wrap gap-1">{res.report.matched.map((k) => <Badge key={k} color="green">{k}</Badge>)}</div>
                </div>
                {res.report.missing.length > 0 && (
                  <div>
                    <div className="mb-1 text-violet-900/60">Missing</div>
                    <div className="flex flex-wrap gap-1">{res.report.missing.map((k) => <Badge key={k} color="red">{k}</Badge>)}</div>
                  </div>
                )}
                <ul className="space-y-1">
                  {res.report.parseChecks.map((c) => (
                    <li key={c.name} className="flex items-center gap-1.5">
                      {c.ok ? <CheckCircle2 className="size-4 text-emerald-500" /> : <XCircle className="size-4 text-red-500" />} {c.name}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <div className="flex gap-3">
              <a className="text-fuchsia-700 hover:underline" href={`/api/files/${res.pdf}?download`}>Download PDF</a>
              <a className="text-fuchsia-700 hover:underline" href={`/api/files/${res.tex}?download`}>Download .tex</a>
            </div>
          </div>
          {res.cover && (
            <div className="lg:col-span-2">
              <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-violet-950">
                Tailored cover letter {res.cover.score !== null && <AtsScore score={res.cover.score} />}
                <span className="text-xs font-normal text-violet-900/50">keyword coverage</span>
              </div>
              <div className="whitespace-pre-wrap rounded-xl border border-violet-100 bg-violet-50/40 p-4 text-[13px] leading-relaxed text-violet-950">{res.cover.text}</div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
