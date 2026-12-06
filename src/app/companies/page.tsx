"use client";

import { AlertTriangle, Layers, Plus, Search, Trash2 } from "lucide-react";
import { majorById } from "@/lib/catalog";
import type { Settings } from "@/lib/types";
import { useMemo, useState } from "react";
import { send, toast, useApi } from "@/components/hooks";
import { Badge, Button, Card, cx, Field, Input, PageHeader, Toggle } from "@/components/ui";

type Company = {
  id: number;
  name: string;
  ats: string;
  board: string | null;
  workday_host: string | null;
  careers_url: string | null;
  enabled: number;
  limit_count: number | null;
  limit_window_days: number | null;
  require_confirmation: number;
  verified: number;
  last_fetched_at: string | null;
  last_error: string | null;
  matched: number;
  applied: number;
  usage: { used: number; limit: number; remaining: number; windowDays: number } | null;
};

const ATS: Record<string, { label: string; color: "green" | "blue" | "violet" | "amber" | "gray" }> = {
  greenhouse: { label: "Greenhouse", color: "green" },
  lever: { label: "Lever", color: "blue" },
  ashby: { label: "Ashby", color: "violet" },
  workday: { label: "Workday", color: "amber" },
  custom: { label: "Own site", color: "gray" },
};

export default function Companies() {
  const { data, setData, reload } = useApi<Company[]>("/api/companies");
  const { data: settings } = useApi<Settings>("/api/settings");
  const major = settings ? majorById(settings.career.major) : undefined;
  const addTrack = async (id: string, label: string) => {
    try {
      const r = await send<{ selected: number; added: number }>("/api/companies/track", "POST", { track: id });
      toast(`${label}: ${r.selected} companies selected${r.added ? ` (${r.added} new)` : ""}`);
      reload();
    } catch (e) {
      toast(String(e), "error");
    }
  };
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: "", url: "", limitCount: "", limitWindowDays: "30" });

  const rows = useMemo(() => (data || []).filter((c) => c.name.toLowerCase().includes(q.toLowerCase())), [data, q]);
  const enabled = (data || []).filter((c) => c.enabled).length;

  const update = async (c: Company, patch: Partial<Company>) => {
    setData((d) => (d ? d.map((x) => (x.id === c.id ? { ...x, ...patch } : x)) : d));
    try {
      await send(`/api/companies/${c.id}`, "PUT", patch);
    } catch (e) {
      toast(String(e), "error");
      reload();
    }
  };

  const setAll = async (on: boolean) => {
    await Promise.all(rows.map((c) => send(`/api/companies/${c.id}`, "PUT", { enabled: on ? 1 : 0 })));
    reload();
  };

  const add = async () => {
    try {
      const r = await send<{ detected: { ats: string } }>("/api/companies", "POST", {
        name: form.name,
        url: form.url,
        limitCount: form.limitCount ? Number(form.limitCount) : null,
        limitWindowDays: Number(form.limitWindowDays) || 30,
      });
      toast(`Added ${form.name} (${ATS[r.detected.ats]?.label ?? r.detected.ats})`);
      setForm({ name: "", url: "", limitCount: "", limitWindowDays: "30" });
      setAdding(false);
      reload();
    } catch (e) {
      toast(String(e), "error");
    }
  };

  return (
    <>
      <PageHeader
        title="Companies"
        description={`${enabled} of ${data?.length ?? 0} companies selected. Applyer watches their job boards and only applies to selected ones.`}
        actions={
          <Button onClick={() => setAdding((a) => !a)}>
            <Plus className="size-4" /> Add company
          </Button>
        }
      />

      {adding && (
        <Card title="Add a company" description="Paste any job posting or careers-page URL. Greenhouse, Lever, Ashby and Workday are detected automatically." className="mb-5">
          <div className="grid gap-4 md:grid-cols-[1fr_2fr_auto_auto]">
            <Field label="Name">
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Shopify" />
            </Field>
            <Field label="Careers URL">
              <Input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://job-boards.greenhouse.io/company" />
            </Field>
            <Field label="Max applications" hint="optional">
              <Input type="number" min={1} value={form.limitCount} onChange={(e) => setForm({ ...form, limitCount: e.target.value })} className="w-28" />
            </Field>
            <Field label="per days">
              <Input type="number" min={1} value={form.limitWindowDays} onChange={(e) => setForm({ ...form, limitWindowDays: e.target.value })} className="w-24" />
            </Field>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button onClick={add} disabled={!form.name.trim()}>
              Add
            </Button>
          </div>
        </Card>
      )}

      {major && major.tracks.some((t) => !t.everything) && (
        <div className="mb-5 flex flex-wrap items-center gap-2 rounded-2xl border border-violet-100 bg-white p-3">
          <span className="flex items-center gap-1.5 px-1 text-[13px] font-semibold text-violet-950">
            <Layers className="size-4 text-fuchsia-600" /> Add a whole track:
          </span>
          {major.tracks.filter((t) => !t.everything).map((t) => (
            <button key={t.id} onClick={() => addTrack(t.id, t.label)} className="rounded-full border border-violet-200 px-3 py-1 text-xs font-semibold text-violet-900 transition-all hover:border-fuchsia-300 hover:bg-fuchsia-50">
              + {t.label}
            </button>
          ))}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-72">
          <Search className="absolute left-3 top-2.5 size-4 text-violet-900/40" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search companies" className="pl-9" />
        </div>
        <Button size="sm" variant="ghost" onClick={() => setAll(true)}>
          Select all{q && " shown"}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setAll(false)}>
          Deselect all{q && " shown"}
        </Button>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((c) => (
          <div key={c.id} className={cx("rounded-2xl border bg-white p-4 transition-opacity", c.enabled ? "border-violet-100" : "border-violet-100/60 opacity-60")}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{c.name}</div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge color={ATS[c.ats]?.color ?? "gray"}>{ATS[c.ats]?.label ?? c.ats}</Badge>
                  {c.matched > 0 && <span className="text-xs text-violet-900/60">{c.matched} matching</span>}
                  {c.applied > 0 && <span className="text-xs text-emerald-700">{c.applied} applied</span>}
                </div>
              </div>
              <Toggle checked={!!c.enabled} onChange={(v) => update(c, { enabled: v ? 1 : 0 })} />
            </div>

            {c.last_error && (
              <div className="mt-2 flex items-start gap-1.5 text-xs text-red-600" title={c.last_error}>
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                <span className="line-clamp-2">Couldn&apos;t read job board: {c.last_error}</span>
              </div>
            )}
            {c.ats === "custom" && <div className="mt-2 text-xs text-violet-900/60">Found via SimplifyJobs lists · you apply manually (auto-apply for this site comes later)</div>}

            <div className="mt-3 flex items-center gap-2 border-t border-violet-50 pt-3 text-xs text-violet-900/70">
              <span>Limit</span>
              <input
                type="number"
                min={0}
                value={c.limit_count ?? ""}
                placeholder="∞"
                onChange={(e) => update(c, { limit_count: e.target.value ? Number(e.target.value) : null, limit_window_days: c.limit_window_days ?? 30 })}
                className="h-7 w-12 rounded-md border border-violet-100 px-1.5 text-center"
              />
              <span>per</span>
              <input
                type="number"
                min={1}
                value={c.limit_window_days ?? 30}
                onChange={(e) => update(c, { limit_window_days: Number(e.target.value) || 30 })}
                className="h-7 w-12 rounded-md border border-violet-100 px-1.5 text-center"
              />
              <span>days</span>
              {c.usage && (
                <Badge color={c.usage.remaining === 0 ? "red" : "gray"} className="ml-auto">
                  {c.usage.remaining} left
                </Badge>
              )}
              <button
                onClick={async () => {
                  if (!confirm(`Remove ${c.name}?`)) return;
                  await send(`/api/companies/${c.id}`, "DELETE");
                  reload();
                }}
                className={cx("rounded p-1 text-violet-900/40 hover:bg-red-50 hover:text-red-600", !c.usage && "ml-auto")}
                title="Remove company"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
            <label className="mt-2 flex items-center gap-2 text-xs text-violet-900/70">
              <input type="checkbox" checked={!!c.require_confirmation || !!c.limit_count} disabled={!!c.limit_count} onChange={(e) => update(c, { require_confirmation: e.target.checked ? 1 : 0 })} />
              Ask me before applying{c.limit_count ? " (always on when a limit is set)" : ""}
            </label>
          </div>
        ))}
      </div>
    </>
  );
}
