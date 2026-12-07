"use client";

import { Check, ExternalLink, KeyRound } from "lucide-react";
import type React from "react";
import { useEffect, useState } from "react";
import { send, toast } from "./hooks";
import { Button, cx, Input, Select } from "./ui";
import type { LlmProvider, Settings } from "@/lib/types";

type ProviderInfo = { label: string; keyUrl?: string; free?: boolean; costPer100?: string; defaultModel: string; models?: { id: string; label: string; costPer100: string }[] };

export const GEMINI_KEY_URL = "https://aistudio.google.com/apikey";

const link = (href: string, text: string) => (
  <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
    {text} <ExternalLink className="size-3.5" />
  </a>
);
const code = (t: string) => <code className="rounded bg-subtle px-1.5 py-0.5 text-[13px]">{t}</code>;

/** Exactly where to go and what to click, per provider. */
const STEPS: Partial<Record<LlmProvider, { prefix: string; steps: React.ReactNode[] }>> = {
  gemini: {
    prefix: "AIza",
    steps: [
      <>Open {link(GEMINI_KEY_URL, "aistudio.google.com/apikey")} and sign in with any Google account (a personal Gmail works).</>,
      <>If it asks, accept the terms. Click <b>Create API key</b>. If it asks for a project, choose <b>Create API key in new project</b>.</>,
      <>Copy the key (it starts with {code("AIza")}). Free, no credit card.</>,
    ],
  },
  anthropic: {
    prefix: "sk-ant-",
    steps: [
      <>Open {link("https://platform.claude.com/keys/api-keys", "platform.claude.com/keys/api-keys")} and sign in or create an account.</>,
      <>Add credit on the {link("https://platform.claude.com/spending/billing", "Billing page")} (the minimum is $5, which covers about 1,000 applications with Claude Haiku).</>,
      <>Back on API keys, click <b>Create key</b>, give it a name, and copy it (it starts with {code("sk-ant-")}).</>,
    ],
  },
  openai: {
    prefix: "sk-",
    steps: [
      <>Open {link("https://platform.openai.com/api-keys", "platform.openai.com/api-keys")} and sign in.</>,
      <>Add a few dollars of credit under <b>Settings → Billing</b>.</>,
      <>Click <b>Create new secret key</b> and copy it (it starts with {code("sk-")}).</>,
    ],
  },
  deepseek: {
    prefix: "sk-",
    steps: [
      <>Open {link("https://platform.deepseek.com/api_keys", "platform.deepseek.com/api_keys")} and sign in.</>,
      <>Top up a few dollars under <b>Top up</b>.</>,
      <>Click <b>Create new API key</b> and copy it (it starts with {code("sk-")}).</>,
    ],
  },
  groq: {
    prefix: "gsk_",
    steps: [
      <>Open {link("https://console.groq.com/keys", "console.groq.com/keys")} and sign in (free).</>,
      <>Click <b>Create API Key</b> and copy it (it starts with {code("gsk_")}).</>,
    ],
  },
  openrouter: {
    prefix: "sk-or-",
    steps: [
      <>Open {link("https://openrouter.ai/keys", "openrouter.ai/keys")} and sign in.</>,
      <>Click <b>Create Key</b> and copy it (it starts with {code("sk-or-")}). Free models have a small daily limit; $10 of credit raises it.</>,
    ],
  },
};

/** Optional: use your own AI key (any supported provider) instead of the site's shared AI. */
export function AiKeyCard({ settings, onChange, compact }: { settings: Settings; onChange: (s: Settings) => void; compact?: boolean }) {
  const [providers, setProviders] = useState<Record<LlmProvider, ProviderInfo> | null>(null);
  const [provider, setProvider] = useState<LlmProvider>("gemini");
  const [model, setModel] = useState("");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const own = !settings.llm.managed && !!settings.llm.apiKey;
  const shared = !!settings.llm.managed;

  useEffect(() => {
    send<Record<LlmProvider, ProviderInfo>>("/api/llm", "POST", { action: "providers" }).then(setProviders).catch(() => {});
  }, []);

  const info = providers?.[provider];
  const choices = (Object.keys(STEPS) as LlmProvider[]).filter((p) => providers?.[p]);
  const chosenModel = info?.models?.find((m) => m.id === model) ?? info?.models?.[0];

  const connect = async () => {
    setBusy(true);
    setError(null);
    try {
      onChange(await send<Settings>("/api/llm", "POST", { action: "save_key", provider, model: chosenModel?.id, apiKey: key.trim() }));
      setKey("");
      toast(`Connected to ${info?.label ?? "your AI"}`);
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e).slice(0, 300));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    try {
      onChange(await send<Settings>("/api/llm", "POST", { action: "remove_key" }));
      toast(settings.llm.sharedAvailable ? "Removed. Applyer uses the shared AI again." : "Removed");
    } finally {
      setBusy(false);
    }
  };

  if (own)
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-emerald-500/10 p-4 text-sm text-emerald-800 dark:text-emerald-300">
        <span className="flex items-center gap-2 font-medium">
          <Check className="size-4" /> Using your own {providers?.[settings.llm.provider]?.label ?? settings.llm.provider} key ({settings.llm.apiKey}
          {settings.llm.model ? `, ${settings.llm.model}` : ""})
        </span>
        <Button size="sm" variant="ghost" onClick={remove} loading={busy}>
          {settings.llm.sharedAvailable ? "Go back to the shared AI" : "Remove key"}
        </Button>
      </div>
    );

  return (
    <div className="space-y-5">
      {!compact && (
        <div className="space-y-2 text-[14px] leading-relaxed text-muted">
          {shared ? (
            <p>
              Applyer already includes a <b className="text-ink">free shared AI</b>, so you can skip this. Add your own key if you want your own limits, or a specific model like Claude.
            </p>
          ) : (
            <p>Applyer needs an AI to read your resume, tailor it for each job and answer application questions.</p>
          )}
          <p>
            <b className="text-ink">How much it uses:</b> about 30,000 tokens per application (reading the job, tailoring your resume, answering questions and an optional cover letter). 100 applications ≈ 3 million tokens.
          </p>
        </div>
      )}

      {providers && (
        <div className="grid gap-2 sm:grid-cols-3">
          {choices.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => (setProvider(p), setModel(""), setError(null))}
              className={cx(
                "rounded-2xl border p-3 text-left transition-colors",
                provider === p ? "border-accent bg-accent-soft/50 ring-2 ring-accent/20" : "border-line bg-surface hover:border-line-strong",
              )}
            >
              <div className="text-sm font-semibold">{providers[p].label}</div>
              <div className={cx("mt-0.5 text-xs", providers[p].free ? "text-emerald-700 dark:text-emerald-400" : "text-muted")}>
                {p === "gemini" ? "Free · recommended" : providers[p].free ? providers[p].costPer100 : `${providers[p].costPer100} / 100 applications`}
              </div>
            </button>
          ))}
        </div>
      )}

      {info?.models && (
        <div className="max-w-sm">
          <div className="mb-1.5 text-[13px] font-medium">Model</div>
          <Select value={chosenModel?.id} onChange={(e) => setModel(e.target.value)} options={info.models.map((m) => ({ value: m.id, label: `${m.label} · ${m.costPer100} / 100 applications` }))} />
        </div>
      )}

      {info && (
        <p className="text-[13px] text-muted">
          {info.free ? (
            <>Cost: <b className="text-ink">{info.costPer100}</b>.</>
          ) : (
            <>Estimated cost: <b className="text-ink">{chosenModel?.costPer100 ?? info.costPer100}</b> per 100 applications, billed by the provider (prices change; check their pricing page).</>
          )}
        </p>
      )}

      <ol className="space-y-3">
        {[...(STEPS[provider]?.steps ?? []), <>Paste it below and click <b>Connect</b>.</>].map((s, i) => (
          <li key={i} className="flex gap-3 text-[14px] leading-relaxed">
            <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-subtle text-xs font-semibold text-muted">{i + 1}</span>
            <span>{s}</span>
          </li>
        ))}
      </ol>

      <div className="rounded-2xl border border-line bg-surface p-4">
        <div className="mb-1.5 flex items-center gap-2 text-[13px] font-medium">
          <KeyRound className="size-4 text-muted" /> Your {info?.label ?? ""} API key
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input type="password" value={key} onChange={(e) => (setKey(e.target.value), setError(null))} placeholder={`${STEPS[provider]?.prefix ?? ""}…`} autoComplete="off" spellCheck={false} />
          <Button variant="accent" onClick={connect} loading={busy} disabled={key.trim().length < 20}>
            Connect
          </Button>
        </div>
        {error && <div className="mt-3 rounded-xl bg-rose-500/10 px-3 py-2 text-[13px] text-rose-700 dark:text-rose-400">That key didn&apos;t work: {error}</div>}
      </div>
      <p className="text-xs leading-relaxed text-muted">
        Your key is stored with your account and only used for your own resumes and applications. On free tiers, the provider may use what&apos;s sent to improve its models.
      </p>
    </div>
  );
}
