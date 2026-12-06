"use client";

import { FileUp, Hammer, Pin, Plus, Save, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { send, toast, useApi } from "@/components/hooks";
import { CoverLetterSettings, ResumeReviewer, TailorTest } from "@/components/ResumeExtras";
import { TemplatePicker } from "@/components/TemplatePicker";
import { Badge, Button, Card, cx, Empty, Field, Input, Loading, PageHeader, Segmented, Sheet, TagInput, Textarea, timeAgo, Toggle } from "@/components/ui";
import type { ResumeBank, ResumeItem } from "@/lib/types";

const uid = () => Math.random().toString(36).slice(2, 10);
const blank = (kind: ResumeItem["kind"]): ResumeItem => ({ id: uid(), kind, title: "", organization: "", bullets: [], technologies: [], onMainResume: false });
type Tab = "resume" | "template" | "review" | "cover" | "try";

export default function ResumePage() {
  const { data, setData } = useApi<ResumeBank>("/api/resume");
  const [tab, setTab] = useState<Tab>("resume");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<ResumeItem | null>(null);
  const [importing, setImporting] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasted, setPasted] = useState("");
  const mainRef = useRef<HTMLInputElement>(null);
  const extraRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => dirty && e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  if (!data) return <Loading />;

  const change = (fn: (b: ResumeBank) => void) => {
    const c = structuredClone(data);
    fn(c);
    setData(c);
    setDirty(true);
  };
  const save = async () => {
    setSaving(true);
    try {
      await send("/api/resume", "PUT", data);
      setDirty(false);
      toast("Saved");
    } catch (e) {
      toast(String(e), "error");
    } finally {
      setSaving(false);
    }
  };
  const upload = async (mode: "replace" | "append", file?: File, text?: string) => {
    if (dirty && !confirm("Importing will discard your unsaved edits. Continue?")) return;
    const fd = new FormData();
    fd.set("mode", mode);
    if (file) fd.set("file", file);
    if (text) fd.set("text", text);
    setImporting(mode);
    try {
      const r = await send<{ bank: ResumeBank; added?: number }>("/api/resume/import", "POST", fd);
      setData(r.bank);
      setDirty(false);
      setPasteOpen(false);
      setPasted("");
      toast(mode === "replace" ? "Resume imported" : `Added ${r.added} item${r.added === 1 ? "" : "s"}`);
    } catch (e) {
      toast(String(e instanceof Error ? e.message : e), "error");
    } finally {
      setImporting(null);
    }
  };
  const saveItem = (item: ResumeItem) => {
    change((b) => {
      const clean = { ...item, bullets: item.bullets.map((x) => x.trim()).filter(Boolean) };
      const i = b.items.findIndex((x) => x.id === item.id);
      if (i >= 0) b.items[i] = clean;
      else b.items.push(clean);
    });
    setEditing(null);
  };

  const list = (kind: ResumeItem["kind"]) => {
    const items = data.items.filter((i) => i.kind === kind);
    return (
      <Card
        title={kind === "experience" ? "Experience" : "Projects"}
        description={kind === "experience" ? "Jobs, internships, research, part-time work." : "Anything you built."}
        actions={
          <Button size="sm" variant="ghost" onClick={() => setEditing(blank(kind))}>
            <Plus className="size-3.5" /> Add
          </Button>
        }
        padded={false}
      >
        <ul className="divide-y divide-line px-5 pb-1">
          {items.length === 0 && <li className="py-4 text-[13px] text-muted">None yet.</li>}
          {items.map((i) => (
            <li key={i.id}>
              <button onClick={() => setEditing(structuredClone(i))} className={cx("w-full py-3.5 text-left", i.disabled && "opacity-50")}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">{i.title || "Untitled"}</span>
                  {i.organization && <span className="text-[13px] text-muted">{i.organization}</span>}
                  {i.onMainResume && <Badge tone="accent">On main resume</Badge>}
                  {i.pinned && (
                    <Badge tone="amber">
                      <Pin className="size-3" /> Always
                    </Badge>
                  )}
                </div>
                <div className="mt-1 line-clamp-1 text-[13px] text-muted">{i.bullets[0]}</div>
                {i.technologies.length > 0 && <div className="mt-1.5 text-xs text-faint">{i.technologies.join(" · ")}</div>}
              </button>
            </li>
          ))}
        </ul>
      </Card>
    );
  };

  return (
    <>
      <PageHeader
        title="Resume"
        description="Your main resume plus extra experiences and projects. Applyer picks the best mix for each job."
        actions={
          tab === "resume" && (
            <Button onClick={save} loading={saving} disabled={!dirty}>
              <Save className="size-4" /> {dirty ? "Save changes" : "Saved"}
            </Button>
          )
        }
      />
      <div className="-mx-4 mb-6 overflow-x-auto px-4 md:mx-0 md:px-0">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "resume", label: "My resume" },
            { value: "template", label: "Template" },
            { value: "review", label: "Review" },
            { value: "cover", label: "Cover letter" },
            { value: "try", label: "Try it" },
          ]}
        />
      </div>

      {tab === "template" && <TemplatePicker />}
      {tab === "review" && <ResumeReviewer onBankChange={(b) => (setData(b), setDirty(false))} />}
      {tab === "cover" && <CoverLetterSettings />}
      {tab === "try" && <TailorTest />}

      {tab === "resume" && (
        <div className="space-y-5">
          <Card>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold">{data.source ? data.source.filename : "No resume yet"}</div>
                <p className="mt-1 text-[13px] text-muted">
                  {data.source ? `Imported ${timeAgo(data.source.importedAt)}. Upload again to replace it.` : "PDF, Word, or the .tex file from Overleaf (Menu → Download → Source)."}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <input ref={mainRef} type="file" accept=".pdf,.docx,.tex,.txt,.md" hidden onChange={(e) => e.target.files?.[0] && upload("replace", e.target.files[0])} />
                <Button variant={data.source ? "secondary" : "primary"} onClick={() => mainRef.current?.click()} loading={importing === "replace"}>
                  <Upload className="size-4" /> {data.source ? "Replace" : "Upload resume"}
                </Button>
                <Link href="/resume/build">
                  <Button variant="secondary">
                    <Hammer className="size-4" /> {data.source ? "Rebuild" : "Build one"}
                  </Button>
                </Link>
              </div>
            </div>
          </Card>

          {!data.items.length ? (
            <Card>
              <Empty title="Nothing here yet">Upload your resume and Applyer splits it into experiences, projects and skills. No resume? Build one in about 10 minutes.</Empty>
            </Card>
          ) : (
            <>
              <div className="grid gap-5 lg:grid-cols-2">
                {list("experience")}
                {list("project")}
              </div>

              <Card title="More experiences and projects" description="Add things that aren't on your main resume. Applyer swaps them in when they fit a job better.">
                <div className="flex flex-wrap gap-2">
                  <input ref={extraRef} type="file" accept=".pdf,.docx,.tex,.txt,.md" hidden onChange={(e) => e.target.files?.[0] && upload("append", e.target.files[0])} />
                  <Button variant="secondary" size="sm" onClick={() => extraRef.current?.click()} loading={importing === "append" && !pasteOpen}>
                    <FileUp className="size-3.5" /> From a file
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setPasteOpen(true)}>
                    Paste text
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setEditing(blank("project"))}>
                    <Plus className="size-3.5" /> Type it in
                  </Button>
                </div>
              </Card>

              <Card
                title="Skills"
                actions={
                  <Button size="sm" variant="ghost" onClick={() => change((b) => void b.skills.push({ name: "New group", items: [] }))}>
                    <Plus className="size-3.5" /> Group
                  </Button>
                }
              >
                <div className="space-y-3">
                  {data.skills.map((g, gi) => (
                    <div key={gi} className="grid gap-2 sm:grid-cols-[170px_1fr_auto]">
                      <Input value={g.name} onChange={(e) => change((b) => void (b.skills[gi].name = e.target.value))} />
                      <TagInput value={g.items} onChange={(v) => change((b) => void (b.skills[gi].items = v))} placeholder="Add a skill" />
                      <Button size="sm" variant="ghost" onClick={() => change((b) => void b.skills.splice(gi, 1))} aria-label="Remove group">
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </Card>

              <Card
                title="Education"
                actions={
                  <Button size="sm" variant="ghost" onClick={() => change((b) => void b.education.push({ school: "", degree: "", field: "" }))}>
                    <Plus className="size-3.5" /> Add
                  </Button>
                }
              >
                <div className="space-y-5">
                  {data.education.map((e, i) => (
                    <div key={i} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {(["school", "degree", "field", "gpa", "startDate", "endDate"] as const).map((k) => (
                        <Field key={k} label={{ school: "School", degree: "Degree", field: "Field of study", gpa: "GPA", startDate: "Start", endDate: "Graduation" }[k]}>
                          <Input value={e[k] || ""} onChange={(ev) => change((b) => void (b.education[i][k] = ev.target.value))} />
                        </Field>
                      ))}
                    </div>
                  ))}
                </div>
              </Card>
            </>
          )}
        </div>
      )}

      <Sheet open={pasteOpen} onClose={() => setPasteOpen(false)} title="Paste experiences or projects">
        <p className="mb-3 text-[13px] leading-relaxed text-muted">Paste anything: a list of projects, an old resume, notes. Applyer pulls out each experience and project.</p>
        <Textarea value={pasted} onChange={(e) => setPasted(e.target.value)} className="min-h-72" placeholder={"Campus marketplace app\nBuilt the backend in Node and Postgres…"} />
        <Button className="mt-3 w-full" onClick={() => upload("append", undefined, pasted)} loading={importing === "append"} disabled={!pasted.trim()}>
          Add to my resume
        </Button>
      </Sheet>

      {editing && (
        <ItemEditor
          item={editing}
          onCancel={() => setEditing(null)}
          onSave={saveItem}
          onDelete={() => {
            change((b) => void (b.items = b.items.filter((x) => x.id !== editing.id)));
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

function ItemEditor({ item, onSave, onCancel, onDelete }: { item: ResumeItem; onSave: (i: ResumeItem) => void; onCancel: () => void; onDelete: () => void }) {
  const [it, setIt] = useState(item);
  const set = <K extends keyof ResumeItem>(k: K, v: ResumeItem[K]) => setIt((x) => ({ ...x, [k]: v }));
  return (
    <Sheet open onClose={onCancel} title={item.title || (item.kind === "experience" ? "New experience" : "New project")}>
      <div className="space-y-4">
        <Segmented value={it.kind} onChange={(k) => set("kind", k)} options={[{ value: "experience", label: "Experience" }, { value: "project", label: "Project" }]} />
        <Field label={it.kind === "experience" ? "Role title" : "Project name"}>
          <Input value={it.title} onChange={(e) => set("title", e.target.value)} />
        </Field>
        {it.kind === "experience" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Company"><Input value={it.organization || ""} onChange={(e) => set("organization", e.target.value)} /></Field>
            <Field label="Location"><Input value={it.location || ""} onChange={(e) => set("location", e.target.value)} /></Field>
          </div>
        ) : (
          <Field label="Link"><Input value={it.link || ""} onChange={(e) => set("link", e.target.value)} placeholder="github.com/you/project" /></Field>
        )}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Start"><Input value={it.startDate || ""} onChange={(e) => set("startDate", e.target.value)} placeholder="May 2025" /></Field>
          <Field label="End"><Input value={it.endDate || ""} onChange={(e) => set("endDate", e.target.value)} placeholder="Present" /></Field>
        </div>
        <Field label="Technologies and tools"><TagInput value={it.technologies} onChange={(v) => set("technologies", v)} placeholder="React, Python, Excel…" /></Field>
        <Field label="Bullet points" hint="One per line.">
          <Textarea value={it.bullets.join("\n")} onChange={(e) => set("bullets", e.target.value.split("\n"))} className="min-h-44" />
        </Field>
        <div className="space-y-4 rounded-2xl bg-subtle p-4">
          <Toggle checked={!!it.onMainResume} onChange={(v) => set("onMainResume", v)} label="On my main resume" description="Used as-is when tailoring is off." />
          <Toggle checked={!!it.pinned} onChange={(v) => set("pinned", v)} label="Always include" />
          <Toggle checked={!!it.disabled} onChange={(v) => set("disabled", v)} label="Never use" />
        </div>
        <div className="flex gap-2 pt-1">
          <Button className="flex-1" onClick={() => onSave(it)} disabled={!it.title.trim()}>
            Done
          </Button>
          {item.title && (
            <Button variant="danger" onClick={() => confirm(`Delete "${item.title}"?`) && onDelete()} aria-label="Delete">
              <Trash2 className="size-4" />
            </Button>
          )}
        </div>
        <p className="text-center text-xs text-muted">Press Save changes at the top to keep your edits.</p>
      </div>
    </Sheet>
  );
}
