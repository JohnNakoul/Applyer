"use client";

import { Check, ExternalLink, KeyRound } from "lucide-react";
import type React from "react";
import { useState } from "react";
import { send, toast } from "./hooks";
import { Button, Input } from "./ui";
import type { Settings } from "@/lib/types";

export const GEMINI_KEY_URL = "https://aistudio.google.com/apikey";

const STEPS: React.ReactNode[] = [
  <>
    Open{" "}
    <a href={GEMINI_KEY_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
      aistudio.google.com/apikey <ExternalLink className="size-3.5" />
    </a>{" "}
    and sign in with any Google account (a personal Gmail works).
  </>,
  <>
    If it asks, accept the terms. Then click <b>Create API key</b> (top right). If it asks for a project, choose <b>Create API key in new project</b>.
  </>,
  <>
    Click the copy button next to the key. It starts with <code className="rounded bg-subtle px-1.5 py-0.5 text-[13px]">AIza</code>.
  </>,
  <>Paste it below and click <b>Connect</b>. That&apos;s it: it&apos;s free, and no credit card is needed.</>,
];

/** Connect your own free Gemini key (setup and Settings). */
export function AiKeyCard({ settings, onChange, compact }: { settings: Settings; onChange: (s: Settings) => void; compact?: boolean }) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const own = !settings.llm.managed && !!settings.llm.apiKey;
  const shared = !!settings.llm.managed;

  const connect = async () => {
    setBusy(true);
    setError(null);
    try {
      onChange(await send<Settings>("/api/llm", "POST", { action: "save_key", apiKey: key.trim() }));
      setKey("");
      toast("Your Gemini key is connected");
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
      toast(settings.llm.sharedAvailable ? "Removed. Applyer uses the shared key now." : "Removed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {!compact && (
        <p className="text-[15px] leading-relaxed text-muted">
          Applyer uses Google&apos;s Gemini AI to read your resume, tailor it for each job and answer application questions. Your own key is free and gives you your own daily limit, so you never wait on other people. It takes about a minute.
        </p>
      )}

      {own ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-emerald-500/10 p-4 text-sm text-emerald-800 dark:text-emerald-300">
          <span className="flex items-center gap-2 font-medium">
            <Check className="size-4" /> Using your own key ({settings.llm.apiKey})
          </span>
          <Button size="sm" variant="ghost" onClick={remove} loading={busy}>
            Remove key
          </Button>
        </div>
      ) : (
        <>
          {shared && (
            <p className="rounded-2xl bg-amber-500/10 p-4 text-[13px] leading-relaxed text-amber-800 dark:text-amber-300">
              Right now you&apos;re on the shared key, which everyone uses and which has a daily limit. When it runs out, tailoring and applying pause until the next day. Your own key avoids that.
            </p>
          )}
          <ol className="space-y-3">
            {STEPS.map((s, i) => (
              <li key={i} className="flex gap-3 text-[14px] leading-relaxed">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-subtle text-xs font-semibold text-muted">{i + 1}</span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <div className="mb-1.5 flex items-center gap-2 text-[13px] font-medium">
              <KeyRound className="size-4 text-muted" /> Your Gemini API key
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input type="password" value={key} onChange={(e) => (setKey(e.target.value), setError(null))} placeholder="AIza…" autoComplete="off" spellCheck={false} />
              <Button variant="accent" onClick={connect} loading={busy} disabled={key.trim().length < 20}>
                Connect
              </Button>
            </div>
            {error && <div className="mt-3 rounded-xl bg-rose-500/10 px-3 py-2 text-[13px] text-rose-700 dark:text-rose-400">That key didn&apos;t work: {error}</div>}
          </div>
          <p className="text-xs leading-relaxed text-muted">
            Your key is stored with your account and only used for your own resumes and applications. On Google&apos;s free tier, Google may use what&apos;s sent to improve its models.
          </p>
        </>
      )}
    </div>
  );
}
