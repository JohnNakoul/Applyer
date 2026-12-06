"use client";

import { Loader2, X } from "lucide-react";
import type React from "react";
import { useEffect, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
export { cx };

export function Button({
  variant = "primary",
  size = "md",
  loading,
  className,
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger" | "success"; size?: "sm" | "md"; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cx(
        "inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold transition-all active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap",
        size === "sm" ? "h-8 px-3 text-[13px]" : "h-9 px-4 text-sm",
        variant === "primary" && "brand-gradient text-white shadow-md shadow-fuchsia-500/20 hover:brightness-110 hover:shadow-lg",
        variant === "secondary" && "bg-white text-violet-950 border border-violet-200/70 hover:border-violet-300 hover:bg-violet-50/60 shadow-sm",
        variant === "ghost" && "text-violet-900/70 hover:bg-violet-100/60 hover:text-violet-950",
        variant === "danger" && "bg-white text-red-600 border border-red-200 hover:bg-red-50",
        variant === "success" && "bg-emerald-500 text-white shadow-md shadow-emerald-500/25 hover:bg-emerald-600",
        className,
      )}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Card({ className, children, title, description, actions }: { className?: string; children?: React.ReactNode; title?: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <section className={cx("rounded-2xl border border-violet-100 bg-white/90 shadow-[0_1px_3px_rgba(76,29,149,0.06),0_8px_24px_-12px_rgba(76,29,149,0.12)]", className)}>
      {(title || actions) && (
        <header className="flex items-start justify-between gap-4 border-b border-violet-50 px-5 py-4">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-violet-950">{title}</h2>
            {description && <p className="mt-0.5 text-[13px] text-zinc-500">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-violet-950">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-violet-900/60">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

const inputCls =
  "w-full rounded-xl border border-violet-200/70 bg-white px-3 py-2 text-sm text-violet-950 placeholder:text-violet-300 focus:border-fuchsia-400 focus:outline-none focus:ring-3 focus:ring-fuchsia-100";

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputCls, "h-9 py-0", props.className)} />;
}
export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cx(inputCls, "min-h-20", props.className)} />;
}
export function Select({ options, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[] }) {
  return (
    <select {...props} className={cx(inputCls, "h-9 py-0 pr-8", props.className)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Field({ label, hint, children, className }: { label: React.ReactNode; hint?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-1.5 block text-[13px] font-semibold text-violet-950/80">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-zinc-500">{hint}</span>}
    </label>
  );
}

export function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: React.ReactNode; description?: React.ReactNode; disabled?: boolean }) {
  return (
    <label className={cx("flex items-start justify-between gap-4", disabled && "opacity-50")}>
      {(label || description) && (
        <span>
          <span className="block text-sm font-semibold text-violet-950">{label}</span>
          {description && <span className="mt-0.5 block text-[13px] text-zinc-500">{description}</span>}
        </span>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx("relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors", checked ? "brand-gradient" : "bg-violet-200")}
      >
        <span className={cx("inline-block size-4 rounded-full bg-white shadow transition-transform", checked ? "translate-x-4.5" : "translate-x-0.5")} />
      </button>
    </label>
  );
}

const BADGE: Record<string, string> = {
  gray: "bg-violet-50 text-violet-900/70",
  indigo: "bg-violet-100 text-violet-700",
  green: "bg-emerald-100 text-emerald-700",
  amber: "bg-amber-100 text-amber-800",
  red: "bg-rose-100 text-rose-700",
  blue: "bg-sky-100 text-sky-700",
  violet: "bg-fuchsia-100 text-fuchsia-700",
};
export function Badge({ color = "gray", children, className }: { color?: keyof typeof BADGE; children: React.ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold", BADGE[color], className)}>{children}</span>;
}

export const STATUS: Record<string, { label: string; color: keyof typeof BADGE }> = {
  awaiting_confirmation: { label: "Needs confirmation", color: "amber" },
  awaiting_review: { label: "Waiting for your OK", color: "amber" },
  queued: { label: "Queued", color: "blue" },
  processing: { label: "Working…", color: "indigo" },
  applied: { label: "Applied", color: "green" },
  dry_run: { label: "Dry run", color: "violet" },
  ready_manual: { label: "Ready to apply", color: "amber" },
  manual_required: { label: "Apply manually", color: "amber" },
  failed: { label: "Failed", color: "red" },
  declined: { label: "Declined", color: "gray" },
  skipped: { label: "Skipped", color: "gray" },
};
export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, color: "gray" as const };
  return <Badge color={s.color}>{s.label}</Badge>;
}

export function AtsScore({ score }: { score: number | null | undefined }) {
  if (score == null) return <span className="text-xs text-zinc-400">n/a</span>;
  const color = score >= 80 ? "text-emerald-700 bg-emerald-50" : score >= 65 ? "text-amber-800 bg-amber-50" : "text-red-700 bg-red-50";
  return <span className={cx("inline-flex min-w-9 justify-center rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums", color)}>{score}</span>;
}

export function Empty({ icon, title, children }: { icon?: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icon && <div className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-violet-100 text-violet-500">{icon}</div>}
      <p className="font-display text-base font-semibold text-violet-950">{title}</p>
      {children && <div className="mt-1 max-w-md text-[13px] text-violet-900/60">{children}</div>}
    </div>
  );
}

export function Drawer({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: React.ReactNode; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-zinc-900/20 backdrop-blur-[1px]" onClick={onClose} />
      <div className={cx("relative flex h-full w-full flex-col bg-white shadow-2xl", wide ? "max-w-3xl" : "max-w-xl")}>
        <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
          <div className="min-w-0 text-[15px] font-semibold">{title}</div>
          <button onClick={onClose} className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

/** Comma/enter separated chips editor. */
export function TagInput({ value, onChange, placeholder }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const parts = draft.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length) onChange(Array.from(new Set([...value, ...parts])));
    setDraft("");
  };
  return (
    <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-xl border border-violet-200/70 bg-white px-2 py-1.5 focus-within:border-fuchsia-400 focus-within:ring-3 focus-within:ring-fuchsia-100">
      {value.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-lg bg-violet-100 px-2 py-0.5 text-xs font-medium text-violet-800">
          {t}
          <button type="button" onClick={() => onChange(value.filter((x) => x !== t))} className="text-zinc-400 hover:text-zinc-700" aria-label={`Remove ${t}`}>
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add();
          } else if (e.key === "Backspace" && !draft && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={add}
        placeholder={placeholder}
        className="min-w-24 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-zinc-400"
      />
    </div>
  );
}

export function timeAgo(iso?: string | null) {
  if (!iso) return "never";
  const d = new Date(iso.includes("T") ? iso : iso.replace(" ", "T") + "Z");
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}
