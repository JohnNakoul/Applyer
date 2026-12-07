"use client";

import { Check, ChevronDown, Loader2, X } from "lucide-react";
import type React from "react";
import { useEffect, useId, useState } from "react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

// ---------------------------------------------------------------- buttons

type ButtonVariant = "primary" | "accent" | "secondary" | "ghost" | "danger";
const BTN: Record<ButtonVariant, string> = {
  primary: "bg-ink text-bg hover:opacity-90 shadow-sm",
  accent: "bg-accent text-white hover:bg-accent-hover shadow-sm",
  secondary: "bg-surface text-ink border border-line hover:border-line-strong hover:bg-subtle",
  ghost: "text-muted hover:text-ink hover:bg-subtle",
  danger: "text-rose-600 dark:text-rose-400 border border-line hover:bg-rose-500/10 hover:border-rose-500/30",
};

export function Button({
  variant = "primary",
  size = "md",
  loading,
  className,
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: "sm" | "md" | "lg"; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cx(
        "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl font-medium transition-all duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45",
        size === "sm" && "h-8 px-3 text-[13px]",
        size === "md" && "h-10 px-4 text-sm",
        size === "lg" && "h-12 px-6 text-[15px]",
        BTN[variant],
        className,
      )}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function IconButton({ label, className, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      {...rest}
      aria-label={label}
      title={label}
      className={cx("inline-flex size-9 items-center justify-center rounded-xl text-muted transition-colors hover:bg-subtle hover:text-ink disabled:opacity-40", className)}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------- layout

export function Card({
  className,
  children,
  title,
  description,
  actions,
  padded = true,
}: {
  className?: string;
  children?: React.ReactNode;
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  padded?: boolean;
}) {
  return (
    <section className={cx("rounded-2xl border border-line bg-surface", className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>
            {description && <p className="mt-1 text-[13px] leading-relaxed text-muted">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cx(padded && "p-5")}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 md:mb-8">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight md:text-[28px]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

// ---------------------------------------------------------------- form controls

// 16px text on phones prevents iOS from zooming into inputs.
const fieldCls =
  "w-full rounded-xl border border-line bg-surface px-3.5 text-base text-ink placeholder:text-faint transition-colors hover:border-line-strong focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15 sm:text-sm";

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(fieldCls, "h-10", props.className)} />;
}
/**
 * A text field with a dropdown of suggestions. Typing filters the list; anything typed is kept even if it isn't listed.
 */
export function Combobox({ value, onChange, options, placeholder, className }: { value: string; onChange: (v: string) => void; options: string[]; placeholder?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const q = value.trim().toLowerCase();
  const exact = options.some((o) => o.toLowerCase() === q);
  // Show everything when the field is empty or already holds a listed value; otherwise filter by what's typed.
  const shown = (q && !exact ? options.filter((o) => o.toLowerCase().includes(q)) : options).slice(0, 60);
  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
  };
  return (
    <div className={cx("relative", className)}>
      <input
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        onChange={(e) => (onChange(e.target.value), setOpen(true), setActive(0))}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(a + 1, shown.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter" && open && shown[active] && q && !exact) {
            e.preventDefault();
            pick(shown[active]);
          } else if (e.key === "Escape") setOpen(false);
        }}
        className={cx(fieldCls, "h-10 pr-9")}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label="Show options"
        onMouseDown={(e) => (e.preventDefault(), setOpen((o) => !o))}
        className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-faint hover:text-ink"
      >
        <ChevronDown className={cx("size-4 transition-transform", open && "rotate-180")} />
      </button>
      {open && shown.length > 0 && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-30 mt-1 max-h-60 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-lg">
          {shown.map((o, i) => (
            <li
              key={o}
              role="option"
              aria-selected={o === value}
              onMouseDown={(e) => (e.preventDefault(), pick(o))}
              onMouseEnter={() => setActive(i)}
              className={cx("flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm", i === active ? "bg-subtle" : "", o === value && "font-medium")}
            >
              {o}
              {o === value && <Check className="size-3.5 shrink-0 text-accent" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cx(fieldCls, "min-h-24 py-2.5 leading-relaxed", props.className)} />;
}
export function Select({ options, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[] }) {
  return (
    <select {...props} className={cx(fieldCls, "h-10 cursor-pointer pr-9", props.className)}>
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
    <label className={cx("block min-w-0", className)}>
      <span className="mb-1.5 block text-[13px] font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs leading-relaxed text-muted">{hint}</span>}
    </label>
  );
}

export function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: React.ReactNode; description?: React.ReactNode; disabled?: boolean }) {
  return (
    <label className={cx("flex cursor-pointer items-start justify-between gap-4", disabled && "pointer-events-none opacity-45")}>
      {(label || description) && (
        <span className="min-w-0">
          <span className="block text-sm font-medium">{label}</span>
          {description && <span className="mt-0.5 block text-[13px] leading-relaxed text-muted">{description}</span>}
        </span>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx("relative mt-0.5 inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors duration-200", checked ? "bg-accent" : "bg-line-strong")}
      >
        <span className={cx("inline-block size-5 rounded-full bg-white shadow-sm transition-transform duration-200", checked ? "translate-x-[18px]" : "translate-x-0.5")} />
      </button>
    </label>
  );
}

/** Selectable pill (multi- or single-select groups). */
export function Chip({ on, onClick, children, className }: { on: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium transition-all duration-150 active:scale-[0.98]",
        on ? "border-accent bg-accent-soft text-accent-ink" : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
        className,
      )}
    >
      {on && <Check className="size-3.5" />}
      {children}
    </button>
  );
}

/** Large selectable card used in setup and settings. */
export function OptionCard({ on, onClick, title, description, icon, className }: { on: boolean; onClick: () => void; title: React.ReactNode; description?: React.ReactNode; icon?: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cx(
        "relative flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition-all duration-150 active:scale-[0.99]",
        on ? "border-accent bg-accent-soft/60 ring-4 ring-accent/10" : "border-line bg-surface hover:border-line-strong",
        className,
      )}
    >
      {icon && <span className="mt-0.5 shrink-0 text-xl leading-none">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        {description && <span className="mt-1 block text-[13px] leading-relaxed text-muted">{description}</span>}
      </span>
      <span className={cx("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors", on ? "border-accent bg-accent text-white" : "border-line-strong")}>
        {on && <Check className="size-3" />}
      </span>
    </button>
  );
}

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode }[] }) {
  return (
    <div className="inline-flex rounded-xl bg-subtle p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cx("rounded-lg px-3 py-1.5 text-[13px] font-medium transition-all", value === o.value ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink")}
        >
          {o.label}
        </button>
      ))}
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
    <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-xl border border-line bg-surface px-2 py-1.5 transition-colors focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/15">
      {value.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-lg bg-subtle py-1 pl-2.5 pr-1 text-[13px]">
          {t}
          <button type="button" onClick={() => onChange(value.filter((x) => x !== t))} className="rounded p-0.5 text-faint hover:text-ink" aria-label={`Remove ${t}`}>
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
        placeholder={value.length ? "" : placeholder}
        className="min-w-24 flex-1 bg-transparent px-1.5 text-base outline-none placeholder:text-faint sm:text-sm"
      />
    </div>
  );
}

// ---------------------------------------------------------------- display

const TONE = {
  neutral: "bg-subtle text-muted",
  accent: "bg-accent-soft text-accent-ink",
  green: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  amber: "bg-amber-500/12 text-amber-700 dark:text-amber-400",
  red: "bg-rose-500/10 text-rose-700 dark:text-rose-400",
  violet: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
} as const;
export type Tone = keyof typeof TONE;

export function Badge({ tone = "neutral", children, className, dot }: { tone?: Tone; children: React.ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium", TONE[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export const STATUS: Record<string, { label: string; tone: Tone }> = {
  awaiting_confirmation: { label: "Confirm first", tone: "amber" },
  awaiting_review: { label: "Waiting for your OK", tone: "amber" },
  queued: { label: "Queued", tone: "accent" },
  processing: { label: "Working on it", tone: "accent" },
  applied: { label: "Applied", tone: "green" },
  dry_run: { label: "Practice run", tone: "violet" },
  ready_manual: { label: "Ready for you", tone: "amber" },
  manual_required: { label: "Needs you", tone: "amber" },
  failed: { label: "Didn't work", tone: "red" },
  declined: { label: "Skipped", tone: "neutral" },
  skipped: { label: "Skipped", tone: "neutral" },
};
export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, tone: "neutral" as Tone };
  return (
    <Badge tone={s.tone} dot>
      {s.label}
    </Badge>
  );
}

export function AtsScore({ score, label }: { score: number | null | undefined; label?: boolean }) {
  if (score == null) return <span className="text-xs text-faint">–</span>;
  const tone: Tone = score >= 80 ? "green" : score >= 65 ? "amber" : "red";
  return (
    <Badge tone={tone} className="tabular-nums">
      {label && "ATS "}
      {score}
    </Badge>
  );
}

export function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cx("h-1.5 overflow-hidden rounded-full bg-subtle", className)}>
      <div className="h-full rounded-full bg-accent transition-all duration-500" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Empty({ icon, title, children }: { icon?: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icon && <div className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-subtle text-muted">{icon}</div>}
      <p className="text-[15px] font-semibold">{title}</p>
      {children && <div className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted">{children}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("animate-pulse rounded-xl bg-subtle", className)} />;
}

export function Loading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-80" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

/** Side panel on desktop, bottom sheet on phones. */
export function Sheet({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: React.ReactNode; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", k);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-stretch md:justify-end">
      <div className="fade-up absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className={cx(
          "sheet-up relative flex max-h-[92dvh] w-full flex-col rounded-t-3xl bg-surface shadow-2xl md:slide-in md:max-h-none md:rounded-none md:rounded-l-3xl",
          wide ? "md:max-w-3xl" : "md:max-w-xl",
        )}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-line-strong md:hidden" />
        <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-3 md:pt-5">
          <div className="min-w-0 truncate text-[15px] font-semibold">{title}</div>
          <IconButton label="Close" onClick={onClose}>
            <X className="size-5" />
          </IconButton>
        </div>
        <div className="pb-safe flex-1 overflow-y-auto px-5 pb-6">{children}</div>
      </div>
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
