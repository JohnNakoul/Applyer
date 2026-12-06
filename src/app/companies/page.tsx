"use client";

import { AlertTriangle, Plus, Search, Trash2, Zap } from "lucide-react";
import { useMemo, useState } from "react";
import { send, toast, useApi } from "@/components/hooks";
import { Badge, Button, Card, Chip, cx, Field, Input, Loading, PageHeader, Sheet, Toggle } from "@/components/ui";
import { majorById } from "@/lib/catalog";
import type { Settings } from "@/lib/types";

type Company = {
  id: number;
  name: string;
  ats: string;
  enabled: number;
  limit_count: number | null;
  limit_window_days: number | null;
  require_confirmation: number;
  last_error: string | null;
  matched: number;
  applied: number;
  usage: { used: number; limit: number; remaining: number; windowDays: number } | null;
};

const AUTO = new Set(["greenhouse", "lever", "ashby", "workday"]);

export default function Companies() {
  const { data, setData, reload } = useApi<Company[]>("/api/companies");
  const { data: settings } = useApi<Settings>("/api/settings");
  const [q, setQ] = useState("");
  const [show, setShow] = useState<"selected" | "all">("selected");
  const [editing, setEditing] = useState<Company | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: "", url: "" });
  const major = settings ? majorById(settings.career.major) : undefined;

  const rows = useMemo(() => (data || []).filter((c) => (show === "all" || c.enabled) && c.name.toLowerCase().includes(q.toLowerCase())), [data, q, show]);
  const selected = (data || []).filter((c) => c.enabled).length;

  const update = async (c: Company, patch: Partial<Company>) => {
    setData((d) => (d ? d.map((x) => (x.id === c.id ? { ...x, ...patch } : x)) : d));
    if (editing?.id === c.id) setEditing({ ...c, ...patch });
    try {
      await send(`/api/companies/${c.id}`, "PUT", patch);
    } catch (e) {
      toast(String(e), "error");
      reload();
    }
  };
  const addTrack = async (id: string, label: string) => {
    const r = await send<{ selected: number }>("/api/companies/track", "POST", { track: id });
    toast(`${label}: ${r.selected} companies selected`);
    reload();
  };
  const add = async () => {
    try {
      await send("/api/companies", "POST", form);
      toast(`Added ${form.name}`);
      setForm({ name: "", url: "" });
      setAdding(false);
      reload();
    } catch (e) {
      toast(String(e), "error");
    }
  };

  if (!data) return <Loading />;

  return (
    <>
      <PageHeader
        title="Companies"
        description={`Applyer applies to the ${selected} companies you've selected.`}
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus className="size-4" /> Add company
          </Button>
        }
      />

      {major && (
        <div className="mb-6">
          <div className="mb-2 text-[13px] text-muted">Add a whole group</div>
          <div className="flex flex-wrap gap-2">
            {major.tracks
              .filter((t) => !t.everything)
              .map((t) => (
                <Chip key={t.id} on={false} onClick={() => addTrack(t.id, t.label)}>
                  <Plus className="size-3.5" /> {t.label}
                </Chip>
              ))}
          </div>
        </div>
      )}

      <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3.5 top-3 size-4 text-faint" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search companies" className="pl-10" />
        </div>
        <div className="flex gap-2">
          <Chip on={show === "selected"} onClick={() => setShow("selected")}>
            Selected
          </Chip>
          <Chip on={show === "all"} onClick={() => setShow("all")}>
            All ({data.length})
          </Chip>
        </div>
      </div>

      <Card padded={false}>
        <ul className="divide-y divide-line">
          {rows.map((c) => (
            <li key={c.id} className="flex items-center gap-3 px-5 py-3">
              <button onClick={() => setEditing(c)} className="min-w-0 flex-1 text-left">
                <div className="flex items-center gap-2">
                  <span className={cx("truncate text-sm font-medium", !c.enabled && "text-muted")}>{c.name}</span>
                  {AUTO.has(c.ats) && <Zap className="size-3.5 shrink-0 text-amber-500" aria-label="Auto-apply supported" />}
                  {c.last_error && <AlertTriangle className="size-3.5 shrink-0 text-rose-500" aria-label="Job board error" />}
                </div>
                <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted">
                  {c.matched > 0 && <span>{c.matched} matching jobs</span>}
                  {c.applied > 0 && <span>{c.applied} applied</span>}
                  {c.usage && (
                    <span>
                      {c.usage.remaining} of {c.usage.limit} left
                    </span>
                  )}
                </div>
              </button>
              <Toggle checked={!!c.enabled} onChange={(v) => update(c, { enabled: v ? 1 : 0 })} />
            </li>
          ))}
          {!rows.length && <li className="px-5 py-8 text-center text-sm text-muted">No companies match.</li>}
        </ul>
      </Card>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
        <Zap className="size-3.5 text-amber-500" /> Applied to fully automatically. Others are found and tailored for, then finished by you.
      </p>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing?.name}>
        {editing && (
          <div className="space-y-6">
            <Toggle checked={!!editing.enabled} onChange={(v) => update(editing, { enabled: v ? 1 : 0 })} label="Apply to this company" />
            <div>
              <div className="mb-1 text-sm font-medium">Application limit</div>
              <p className="mb-3 text-[13px] text-muted">Some companies cap applications (Google allows 3 per 30 days). Applyer asks you before using one.</p>
              <div className="flex items-center gap-2 text-sm">
                <Input
                  type="number"
                  min={0}
                  value={editing.limit_count ?? ""}
                  placeholder="None"
                  onChange={(e) => update(editing, { limit_count: e.target.value ? Number(e.target.value) : null, limit_window_days: editing.limit_window_days ?? 30 })}
                  className="w-24"
                />
                <span className="text-muted">per</span>
                <Input type="number" min={1} value={editing.limit_window_days ?? 30} onChange={(e) => update(editing, { limit_window_days: Number(e.target.value) || 30 })} className="w-24" />
                <span className="text-muted">days</span>
              </div>
              {editing.usage && (
                <Badge className="mt-3" tone={editing.usage.remaining ? "neutral" : "red"}>
                  {editing.usage.remaining} of {editing.usage.limit} left now
                </Badge>
              )}
            </div>
            <Toggle
              checked={!!editing.require_confirmation || !!editing.limit_count}
              disabled={!!editing.limit_count}
              onChange={(v) => update(editing, { require_confirmation: v ? 1 : 0 })}
              label="Ask me before applying here"
              description={editing.limit_count ? "Always on when there's a limit." : undefined}
            />
            {editing.last_error && <div className="rounded-xl bg-rose-500/10 px-4 py-3 text-[13px] text-rose-700 dark:text-rose-400">Couldn&apos;t read this job board last time: {editing.last_error}</div>}
            <Button
              variant="danger"
              onClick={async () => {
                await send(`/api/companies/${editing.id}`, "DELETE");
                setEditing(null);
                reload();
              }}
            >
              <Trash2 className="size-4" /> Remove company
            </Button>
          </div>
        )}
      </Sheet>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a company">
        <div className="space-y-4">
          <Field label="Company name">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Shopify" />
          </Field>
          <Field label="Careers page or any job posting link" hint="Greenhouse, Lever, Ashby and Workday links are recognized automatically, so Applyer can apply there by itself.">
            <Input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://…" />
          </Field>
          <Button className="w-full" onClick={add} disabled={!form.name.trim()}>
            Add company
          </Button>
        </div>
      </Sheet>
    </>
  );
}
