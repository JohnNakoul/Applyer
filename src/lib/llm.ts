import OpenAI from "openai";
import { sysGet, sysSet } from "./db";
import { getSettings } from "./store";
import type { LlmProvider, Settings } from "./types";

type ProviderInfo = {
  label: string;
  baseURL: string;
  defaultModel: string;
  keyUrl?: string;
  free?: boolean;
  /** Approximate cost of 100 applications (about 2.5M input + 0.5M output tokens), for the "use your own AI" step. */
  costPer100?: string;
  /** Other models worth offering in the key form. */
  models?: { id: string; label: string; costPer100: string }[];
};

/** All supported providers expose an OpenAI-compatible endpoint, so one client covers them. */
export const PROVIDERS: Record<LlmProvider, ProviderInfo> = {
  gemini: {
    label: "Google Gemini",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    defaultModel: "gemini-2.5-flash",
    keyUrl: "https://aistudio.google.com/apikey",
    free: true,
    costPer100: "Free (daily limit)",
  },
  anthropic: {
    label: "Anthropic Claude",
    baseURL: "https://api.anthropic.com/v1/",
    defaultModel: "claude-haiku-5-5",
    keyUrl: "https://platform.claude.com/keys/api-keys",
    costPer100: "about $0.50",
    models: [
      { id: "claude-haiku-5-5", label: "Claude Haiku 5.5 (fast, cheapest)", costPer100: "about $0.50" },
      { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5 (best writing)", costPer100: "about $10" },
    ],
  },
  openai: { label: "OpenAI", baseURL: "https://api.openai.com/v1", defaultModel: "gpt-5-mini", keyUrl: "https://platform.openai.com/api-keys", costPer100: "about $1.50" },
  deepseek: { label: "DeepSeek", baseURL: "https://api.deepseek.com/v1", defaultModel: "deepseek-chat", keyUrl: "https://platform.deepseek.com/api_keys", costPer100: "about $1" },
  groq: { label: "Groq", baseURL: "https://api.groq.com/openai/v1", defaultModel: "openai/gpt-oss-120b", keyUrl: "https://console.groq.com/keys", free: true, costPer100: "Free (daily limit)" },
  cerebras: { label: "Cerebras", baseURL: "https://api.cerebras.ai/v1", defaultModel: "gpt-oss-120b", keyUrl: "https://cloud.cerebras.ai/", free: true, costPer100: "Free (daily limit)" },
  openrouter: { label: "OpenRouter", baseURL: "https://openrouter.ai/api/v1", defaultModel: "deepseek/deepseek-chat-v3-0324:free", keyUrl: "https://openrouter.ai/keys", free: true, costPer100: "Free models (small daily limit)" },
  ollama: { label: "Ollama (local)", baseURL: "http://localhost:11434/v1", defaultModel: "llama3.1", free: true },
  custom: { label: "Custom (OpenAI-compatible)", baseURL: "", defaultModel: "" },
};

/** Providers a user can pick for their own key (in this order). */
export const OWN_KEY_PROVIDERS: LlmProvider[] = ["gemini", "anthropic", "openai", "deepseek", "groq", "openrouter"];

type Target = { provider: LlmProvider; baseURL: string; apiKey: string; model: string; vision: boolean };

/**
 * The site's shared AI: one account at each of several free providers, tried in order. When one is rate-limited
 * or down, the next takes over. Each needs its own key in the environment; any that are missing are skipped.
 * Models can be changed with *_MODEL variables when a provider retires one.
 */
export function sharedPool(): Target[] {
  const env = process.env;
  if (env.SHARED_AI !== "on") return []; // off by default: every user brings their own key
  const t = (provider: LlmProvider, key: string | undefined, model: string, vision = false): Target[] =>
    key ? [{ provider, baseURL: PROVIDERS[provider].baseURL, apiKey: key, model, vision }] : [];
  // gemini-2.5-flash answers in about a second; the newest model (flash-latest) often takes a minute or more (Dec 2026).
  const geminiModels = [...new Set([env.GEMINI_MODEL || "gemini-2.5-flash", "gemini-flash-lite-latest", "gemini-flash-latest"])];
  return [
    ...geminiModels.flatMap((m) => t("gemini", env.GEMINI_API_KEY, m, true)),
    // Groq retired Llama 3.3 70B (Dec 2026); these are what a free key can use now.
    ...[...new Set([env.GROQ_MODEL || "openai/gpt-oss-120b", "qwen/qwen3.8-27b"])].flatMap((m) => t("groq", env.GROQ_API_KEY, m)),
    ...t("cerebras", env.CEREBRAS_API_KEY, env.CEREBRAS_MODEL || "gpt-oss-120b"),
    ...t("openrouter", env.OPENROUTER_API_KEY, env.OPENROUTER_MODEL || "deepseek/deepseek-chat-v3-0324:free"),
  ];
}
export const sharedAiAvailable = () => sharedPool().length > 0;

function ownTargets(s: Settings["llm"]): Target[] {
  const p = PROVIDERS[s.provider];
  const baseURL = s.baseURL || p.baseURL;
  if (!baseURL) throw new Error("No base URL configured for the AI provider.");
  if (!s.apiKey && s.provider !== "ollama") throw new Error("No AI API key set. Add one in Settings → AI.");
  const primary = s.model || p.defaultModel;
  // Gemini's newest model is often overloaded; the same key also works with these steadier ones.
  const models = s.provider === "gemini" ? [...new Set([primary, "gemini-2.5-flash", "gemini-flash-lite-latest", "gemini-flash-latest"])] : [primary];
  return models.map((model) => ({ provider: s.provider, baseURL, apiKey: s.apiKey || "ollama", model, vision: ["gemini", "anthropic", "openai"].includes(s.provider) }));
}

/** Thrown when every shared provider is out of quota: the user needs their own key. */
export class SharedAiExhausted extends Error {
  constructor() {
    super("The shared AI is used up for now. Add your own AI key in Settings → AI (Google Gemini is free).");
  }
}
const EXHAUSTED_KEY = "sharedAiExhaustedAt";
let lastCleared = 0;
/** When the shared pool last ran out (null if it's working). Shown to users as a prompt to add their own key. */
export const sharedAiExhaustedAt = () => sysGet<string | null>(EXHAUSTED_KEY, null);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Emails the site owner (ADMIN_EMAIL) when the shared AI needs attention: a provider's key was rejected, or the
 * whole pool is out of quota. At most one email per problem every 6 hours. Needs the site's Gmail (GMAIL_USER).
 */
async function alertOwner(problem: string, detail: string) {
  const to = process.env.ADMIN_EMAIL;
  if (!to) return;
  try {
    const key = `ownerAlert:${problem}`;
    const last = await sysGet<string | null>(key, null);
    if (last && Date.now() - new Date(last).getTime() < 6 * 3600_000) return;
    const { emailConfigured, sendEmail } = await import("./notify");
    if (!emailConfigured()) return;
    await sysSet(key, new Date().toISOString());
    await sendEmail(
      to,
      `[Applyer] Shared AI: ${problem}`,
      `${detail}

To put in a new key:
1. Vercel → your project → Settings → Environment Variables → edit the key → Save, then Deployments → ⋯ → Redeploy.
2. GitHub → your repo → Settings → Secrets and variables → Actions → Secrets → update the same secret.

Users who added their own key aren't affected. Everyone else is asked to add one (Gemini is free) until the shared AI works again.`,
    );
  } catch {
    /* alerts must never break the AI call */
  }
}

export type ContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
export type ChatMessage = { role: "system" | "user" | "assistant"; content: string | ContentPart[] };

export async function chat(messages: ChatMessage[], opts: { json?: boolean; temperature?: number; llm?: Settings["llm"] } = {}): Promise<string> {
  const cfg = opts.llm ?? (await getSettings()).llm;
  const shared = !!cfg.managed;
  const hasImages = messages.some((m) => Array.isArray(m.content) && m.content.some((p) => p.type === "image_url"));
  let targets = shared ? sharedPool() : ownTargets(cfg);
  if (hasImages) targets = targets.filter((t) => t.vision);
  if (!targets.length) throw shared ? new SharedAiExhausted() : new Error("This AI model can't read images. Use Google Gemini, Claude or OpenAI.");

  // On the website a request can only run so long, so stop retrying in time to return a real error.
  const started = Date.now();
  const budget = process.env.VERCEL ? 240_000 : 600_000;
  const clients = new Map<string, OpenAI>();
  const clientFor = (t: Target) => {
    const k = `${t.baseURL}|${t.apiKey}`;
    if (!clients.has(k)) clients.set(k, new OpenAI({ apiKey: t.apiKey, baseURL: t.baseURL, maxRetries: 0, timeout: 120_000 }));
    return clients.get(k)!;
  };
  // Gemini "thinks" before answering by default, which makes simple extraction slow; keep it light.
  const lightThinking = new Set(targets.filter((t) => t.provider === "gemini").map((t) => t.model));
  const dead = new Set<number>(); // targets that can't work (wrong model, bad key) for the rest of this call
  let quotaOnly = true; // did every failure look like "out of quota"?
  let lastErr: unknown;
  let i = 0;
  for (let attempt = 0; attempt < targets.length * 3 && dead.size < targets.length; attempt++) {
    while (dead.has(i % targets.length)) i++;
    const idx = i % targets.length;
    const t = targets[idx];
    try {
      const res = await clientFor(t).chat.completions.create(
        {
          model: t.model,
          messages: messages as never,
          temperature: opts.temperature ?? 0.3,
          ...(opts.json && t.provider !== "anthropic" ? { response_format: { type: "json_object" as const } } : {}),
          ...(lightThinking.has(t.model) && t.provider === "gemini" ? { reasoning_effort: "low" as const } : {}),
        },
        { timeout: Math.max(10_000, Math.min(t.provider === "gemini" ? 75_000 : 120_000, budget - (Date.now() - started))) },
      );
      const text = res.choices[0]?.message?.content ?? "";
      if (!text.trim()) throw new Error("Empty response from model");
      if (shared && Date.now() - lastCleared > 10 * 60_000) {
        lastCleared = Date.now();
        if (await sysGet(EXHAUSTED_KEY, null)) await sysSet(EXHAUSTED_KEY, null);
      }
      return text;
    } catch (e) {
      lastErr = e;
      const status = (e as { status?: number }).status;
      const msg = String(e);
      // A model that doesn't accept the thinking setting: try it again without.
      if (status === 400 && lightThinking.has(t.model)) {
        lightThinking.delete(t.model);
        continue;
      }
      if (!/\b429\b|quota|rate.?limit|RESOURCE_EXHAUSTED/i.test(msg)) quotaOnly = false;
      if (Date.now() - started > budget - 10_000) break;
      if (status === 401 || status === 403 || status === 404 || status === 400) {
        if (targets.length === 1) throw e; // your own single model: tell you what's wrong
        if (shared && (status === 401 || status === 403)) await alertOwner(`${PROVIDERS[t.provider].label} key rejected`, `The shared ${PROVIDERS[t.provider].label} key was rejected (${status}): ${msg.slice(0, 200)}`);
        dead.add(idx); // shared pool: skip this one, use the others
        i++;
        continue;
      }
      const timedOut = /timed? ?out|aborted/i.test(msg);
      const retryable = timedOut || status === 429 || (!!status && status >= 500) || msg.includes("Empty response");
      if (!retryable) throw e;
      i++;
      // Tried every target once this round: wait a bit before going around again.
      if (i % targets.length === 0) {
        const wait = Math.min(30_000, 4000 * 2 ** Math.floor(i / targets.length));
        if (Date.now() - started + wait > budget) break;
        await sleep(wait);
      }
    }
  }
  // Out of quota everywhere, or every shared key rejected: users need their own key until the owner fixes it.
  if (shared && (quotaOnly || dead.size === targets.length)) {
    await sysSet(EXHAUSTED_KEY, new Date().toISOString()).catch(() => {});
    if (quotaOnly) await alertOwner("used up", `Every provider in the shared AI pool is out of quota (${[...new Set(targets.map((x) => PROVIDERS[x.provider].label))].join(", ")}). Applyer can't tailor resumes or answer questions for users without their own key.`);
    throw new SharedAiExhausted();
  }
  throw lastErr;
}

/** Turn raw AI provider errors into something a person can act on. */
export function friendlyAiError(msg: string): string {
  if (/shared AI is used up/i.test(msg)) return msg;
  if (/\b429\b|rate.?limit|quota|RESOURCE_EXHAUSTED/i.test(msg)) return "The AI is busy right now (rate limit). Wait a minute and try again.";
  if (/\b(401|403)\b|API key not valid|invalid api key|invalid x-api-key|authentication|PERMISSION_DENIED/i.test(msg)) return "The AI key was rejected. Check that you copied the whole key.";
  if (/credit balance|billing|insufficient/i.test(msg)) return "That AI account has no credit left. Add credit with the provider, or use a free Google Gemini key.";
  if (/No AI API key/i.test(msg)) return "No AI key is set up. Add one in Settings → AI.";
  if (/timed? ?out|ETIMEDOUT|aborted/i.test(msg)) return "The AI took too long to answer. Try again.";
  if (/\b5\d\d\b|overloaded|UNAVAILABLE/i.test(msg)) return "The AI service is having trouble right now. Try again in a minute.";
  return msg.slice(0, 300);
}

/** Ask for JSON and parse it robustly (strips code fences / surrounding prose). */
export async function chatJSON<T>(system: string, user: string, opts: { temperature?: number; llm?: Settings["llm"] } = {}): Promise<T> {
  const text = await chat(
    [
      { role: "system", content: system + "\n\nRespond with a single valid JSON object only. No markdown, no commentary." },
      { role: "user", content: user },
    ],
    { json: true, ...opts },
  );
  return parseJsonLoose<T>(text);
}

/** JSON reply for a prompt that includes images (e.g. a page of a resume). Needs a vision-capable model (Gemini is). */
export async function chatJSONWithImages<T>(system: string, text: string, imagesPng: Buffer[], opts: { temperature?: number } = {}): Promise<T> {
  const content: ContentPart[] = [{ type: "text", text }, ...imagesPng.map((b) => ({ type: "image_url" as const, image_url: { url: `data:image/png;base64,${b.toString("base64")}` } }))];
  const reply = await chat(
    [
      { role: "system", content: `${system}\n\nRespond with a single valid JSON object only. No markdown, no commentary.` },
      { role: "user", content },
    ],
    { json: true, ...opts },
  );
  return parseJsonLoose<T>(reply);
}

export function parseJsonLoose<T>(text: string): T {
  let t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try {
    return JSON.parse(t) as T;
  } catch {
    const start = t.indexOf("{");
    const end = t.lastIndexOf("}");
    if (start >= 0 && end > start) {
      t = t.slice(start, end + 1);
      return JSON.parse(t) as T;
    }
    throw new Error("Model did not return valid JSON: " + text.slice(0, 200));
  }
}

export async function listModels(cfg: Settings["llm"]): Promise<string[]> {
  const t = ownTargets(cfg)[0];
  const c = new OpenAI({ apiKey: t.apiKey, baseURL: t.baseURL, maxRetries: 0, timeout: 30_000 });
  const out: string[] = [];
  for await (const m of c.models.list()) out.push(m.id.replace(/^models\//, ""));
  return out.sort();
}
