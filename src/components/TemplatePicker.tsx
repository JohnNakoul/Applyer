"use client";

import { Check, Loader2, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { send, toast, useApi } from "./hooks";
import { Badge, Button, cx, Loading } from "./ui";
import { ACCENTS, TEMPLATES } from "@/lib/resume/templates";
import type { Settings } from "@/lib/types";

/** Pick how your resume looks. Thumbnails are rendered from your own resume. */
export function TemplatePicker() {
  const { data: settings, setData, reload } = useApi<Settings>("/api/settings");
  const { data: custom, setData: setCustom } = useApi<{ sourceName: string; createdAt: string } | null>("/api/resume/templates/custom");
  const [uploading, setUploading] = useState(false);
  const [version, setVersion] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  if (!settings) return <Loading />;

  const uploadTemplate = async (f: File) => {
    const fd = new FormData();
    fd.set("file", f);
    setUploading(true);
    try {
      setCustom(await send("/api/resume/templates/custom", "POST", fd));
      setVersion((v) => v + 1);
      await reload();
      toast("Your template is ready and selected");
    } catch (e) {
      toast(String(e instanceof Error ? e.message : e), "error");
    } finally {
      setUploading(false);
    }
  };
  const removeTemplate = async () => {
    await send("/api/resume/templates/custom", "DELETE");
    setCustom(null);
    await reload();
  };
  const cur = settings.resumeTemplate;

  const choose = async (patch: Partial<Settings["resumeTemplate"]>) => {
    const next = { ...settings, resumeTemplate: { ...cur, ...patch } };
    setData(next);
    try {
      setData(await send<Settings>("/api/settings", "PUT", next));
      toast("Template updated. New resumes will use it.");
    } catch (e) {
      toast(String(e), "error");
    }
  };

  const active = TEMPLATES.find((t) => t.id === cur.id);

  return (
    <div className="space-y-5">
      <p className="text-sm leading-relaxed text-muted">
        Every resume Applyer creates uses this template. All of them produce text-based PDFs that application systems can read. Jake&apos;s Resume is recommended for most people.
      </p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {TEMPLATES.map((t) => {
          const on = t.id === cur.id;
          return (
            <button
              key={t.id}
              onClick={() => choose({ id: t.id })}
              className={cx("group overflow-hidden rounded-2xl border bg-surface text-left transition-all active:scale-[0.99]", on ? "border-accent ring-4 ring-accent/15" : "border-line hover:border-line-strong")}
            >
              <div className="relative aspect-[8.5/11] overflow-hidden border-b border-line bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/resume/templates/${t.id}?accent=${encodeURIComponent(cur.accent)}`} alt={`${t.name} preview`} loading="lazy" className="h-full w-full object-cover object-top" />
                {on && (
                  <span className="absolute right-2 top-2 flex size-6 items-center justify-center rounded-full bg-accent text-white shadow">
                    <Check className="size-3.5" />
                  </span>
                )}
              </div>
              <div className="p-3">
                <div className="flex items-center gap-1.5 text-sm font-semibold">{t.name}</div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {t.recommended && <Badge tone="accent">Recommended</Badge>}
                  <Badge tone={t.ats === "Fair" ? "amber" : "green"}>ATS: {t.ats}</Badge>
                </div>
              </div>
            </button>
          );
        })}

        {/* Your own template */}
        <div className={cx("flex flex-col overflow-hidden rounded-2xl border bg-surface", cur.id === "custom" ? "border-accent ring-4 ring-accent/15" : "border-dashed border-line-strong")}>
          <input ref={fileRef} type="file" accept=".pdf,.docx,.tex,.html,.png,.jpg,.jpeg,.webp" hidden onChange={(e) => e.target.files?.[0] && uploadTemplate(e.target.files[0])} />
          {custom ? (
            <button onClick={() => choose({ id: "custom" })} className="relative aspect-[8.5/11] overflow-hidden border-b border-line bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/resume/templates/yours?v=${version}`} alt="Your template" className="h-full w-full object-cover object-top" />
              {cur.id === "custom" && (
                <span className="absolute right-2 top-2 flex size-6 items-center justify-center rounded-full bg-accent text-white shadow">
                  <Check className="size-3.5" />
                </span>
              )}
            </button>
          ) : (
            <button onClick={() => fileRef.current?.click()} disabled={uploading} className="flex aspect-[8.5/11] flex-col items-center justify-center gap-2 border-b border-line bg-subtle/50 p-4 text-center">
              {uploading ? <Loader2 className="size-6 animate-spin text-accent" /> : <Upload className="size-6 text-muted" />}
              <span className="text-[13px] font-medium">{uploading ? "Recreating the design…" : "Upload a design"}</span>
              <span className="text-[11px] leading-snug text-muted">PDF, Word, .tex or a screenshot of any resume you like</span>
            </button>
          )}
          <div className="flex items-center gap-1 p-3">
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">Your own</div>
              <div className="truncate text-[11px] text-muted">{custom ? custom.sourceName : "Any resume style"}</div>
            </div>
            {custom && (
              <>
                <button onClick={() => fileRef.current?.click()} className="rounded-lg p-1.5 text-muted hover:bg-subtle" aria-label="Replace">
                  {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                </button>
                <button onClick={removeTemplate} className="rounded-lg p-1.5 text-muted hover:bg-subtle" aria-label="Remove">
                  <Trash2 className="size-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {cur.id === "custom" && custom && (
        <div className="rounded-2xl border border-line bg-surface p-5 text-[13px] leading-relaxed text-muted">
          <div className="text-[15px] font-semibold text-ink">Your own template</div>
          <p className="mt-1">Recreated from {custom.sourceName}. Check the preview; if something looks off, upload a clearer PDF or a screenshot. Avoid designs with text inside images, since application systems can&apos;t read those.</p>
          <Button className="mt-3" size="sm" variant="secondary" onClick={() => fileRef.current?.click()} loading={uploading}>
            Upload a different design
          </Button>
        </div>
      )}

      {active && (
        <div className="rounded-2xl border border-line bg-surface p-5">
          <div className="text-[15px] font-semibold">{active.name}</div>
          <p className="mt-1 text-[13px] leading-relaxed text-muted">
            {active.description} Inspired by {active.inspiredBy}.
          </p>
          {active.accent && (
            <div className="mt-4">
              <div className="mb-2 text-[13px] font-medium">Accent color</div>
              <div className="flex gap-2.5">
                {ACCENTS.map((a) => (
                  <button
                    key={a.value}
                    onClick={() => choose({ accent: a.value })}
                    aria-label={a.name}
                    title={a.name}
                    className={cx("size-8 rounded-full ring-offset-2 ring-offset-surface transition-all", cur.accent === a.value && "ring-2 ring-ink")}
                    style={{ background: a.value }}
                  />
                ))}
              </div>
            </div>
          )}
          <p className="mt-4 text-xs text-muted">The Overleaf (.tex) download always uses the Jake&apos;s Resume layout.</p>
        </div>
      )}
    </div>
  );
}
