"use client";

import { ExternalLink, Save } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { send, toast, useApi } from "@/components/hooks";
import { Button, Card, Field, Input, Loading, PageHeader, Select } from "@/components/ui";
import { AiKeyCard } from "@/components/AiKey";
import { ApplySection, NotificationsSection, SearchSection, SourcesSection, TailoringSection } from "@/components/SettingsSections";
import { majorById } from "@/lib/catalog";
import type { LlmProvider, Settings } from "@/lib/types";

type Providers = Record<LlmProvider, { label: string; baseURL: string; defaultModel: string; keyUrl?: string; free?: boolean }>;


export default function SettingsPage() {
  const { data, setData } = useApi<Settings>("/api/settings");
  const [providers, setProviders] = useState<Providers | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    send<Providers>("/api/llm", "POST", { action: "providers" }).then(setProviders).catch(() => {});
  }, []);

  if (!data || !providers) return <Loading />;
  const s = data;
  const up = (fn: (x: Settings) => void) => {
    const c = structuredClone(s);
    fn(c);
    setData(c);
    setDirty(true);
  };

  const save = async () => {
    setBusy("save");
    try {
      setData(await send<Settings>("/api/settings", "PUT", s));
      setDirty(false);
      toast("Settings saved");
    } catch (e) {
      toast(String(e), "error");
    } finally {
      setBusy(null);
    }
  };
  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      toast(String(e instanceof Error ? e.message : e).slice(0, 200), "error");
    } finally {
      setBusy(null);
    }
  };

  const testEmail = () =>
    run("email", async () => {
      if (dirty) await save();
      await send("/api/email", "POST");
      toast("Test email sent");
    });
  const prov = providers[s.llm.provider];
  const major = majorById(s.career.major);

  return (
    <>
      <PageHeader
        title="Settings"
        actions={
          <Button onClick={save} loading={busy === "save"} disabled={!dirty}>
            <Save className="size-4" /> {dirty ? "Save changes" : "Saved"}
          </Button>
        }
      />
      <div className="space-y-5">
        <Card
          title="Career focus"
          actions={
            <Link href="/setup">
              <Button size="sm" variant="secondary">Run setup again</Button>
            </Link>
          }
        >
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-lg">{major?.emoji}</span>
            <span className="font-medium">{major?.id === "other" ? s.career.customMajor : major?.label}</span>
            <span className="text-muted">·</span>
            {s.career.tracks.map((t) => (
              <span key={t} className="rounded-full bg-subtle px-2.5 py-0.5 text-xs">{major?.tracks.find((x) => x.id === t)?.label ?? t}</span>
            ))}
          </div>
        </Card>

        <Card title="How Applyer applies">
          <ApplySection s={s} up={up} />
        </Card>

        <Card title="What to apply to">
          <SearchSection s={s} up={up} />
        </Card>

        <Card title="Where to look">
          <SourcesSection s={s} up={up} />
        </Card>

        <Card title="Resume tailoring">
          <TailoringSection s={s} up={up} />
        </Card>

        <Card title="AI (your Gemini key)">
          <AiKeyCard settings={s} onChange={(n) => setData({ ...s, llm: n.llm })} />
        </Card>

        {!s.llm.managed && (
        <Card title="Advanced: AI provider and model" description="Only if you want another provider than Google Gemini, or a specific model.">
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="Provider">
              <Select
                value={s.llm.provider}
                onChange={(e) =>
                  up((x) => {
                    const p = e.target.value as LlmProvider;
                    x.llm = { provider: p, model: providers[p].defaultModel, apiKey: "" };
                  })
                }
                options={Object.entries(providers).map(([value, p]) => ({ value, label: p.label }))}
              />
            </Field>
            <Field
              label="API key"
              hint={
                prov.keyUrl && (
                  <a href={prov.keyUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
                    Get a key <ExternalLink className="size-3" />
                  </a>
                )
              }
            >
              <Input type="password" value={s.llm.apiKey} onChange={(e) => up((x) => (x.llm.apiKey = e.target.value))} placeholder={s.llm.provider === "ollama" ? "Not needed" : "Paste key"} autoComplete="off" />
            </Field>
            <Field
              label="Model"
              hint={
                <button className="text-accent hover:underline" onClick={() => run("models", async () => setModels((await send<{ models: string[] }>("/api/llm", "POST", { action: "models", llm: s.llm })).models))}>
                  {busy === "models" ? "Loading…" : "Show available models"}
                </button>
              }
            >
              <Input list="models" value={s.llm.model} onChange={(e) => up((x) => (x.llm.model = e.target.value))} />
              <datalist id="models">{models.map((m) => <option key={m} value={m} />)}</datalist>
            </Field>
            {s.llm.provider === "custom" && (
              <Field label="Base URL (OpenAI-compatible)" className="md:col-span-3">
                <Input value={s.llm.baseURL || ""} onChange={(e) => up((x) => (x.llm.baseURL = e.target.value))} />
              </Field>
            )}
          </div>
          <Button
            className="mt-4"
            variant="secondary"
            loading={busy === "llm"}
            onClick={() => run("llm", async () => toast(`Connected: ${(await send<{ reply: string }>("/api/llm", "POST", { action: "test", llm: s.llm })).reply}`))}
          >
            Test connection
          </Button>
        </Card>
        )}

        <Card title="Email notifications" description="Get an email when Applyer needs you, with the tailored resume attached.">
          <NotificationsSection s={s} up={up} onTestEmail={testEmail} testing={busy === "email"} />
        </Card>

        <Card title="Account" description="Start over wipes everything you entered and takes you back to setup. You keep the same login.">
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              loading={busy === "reset"}
              onClick={() =>
                confirm("Start over? This erases your profile, resume, companies, applications and settings. You stay signed in.") &&
                run("reset", async () => {
                  await send("/api/account", "POST", { action: "reset" });
                  location.href = "/setup";
                })
              }
            >
              Start over
            </Button>
            <Button
              variant="danger"
              loading={busy === "delete"}
              onClick={() =>
                confirm("Delete your account and all of its data? This can't be undone.") &&
                run("delete", async () => {
                  await send("/api/account", "POST", { action: "delete" });
                  location.href = "/login";
                })
              }
            >
              Delete account
            </Button>
          </div>
        </Card>
      </div>
    </>
  );
}
