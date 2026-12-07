import OpenAI from "openai";
import { getSettings } from "./store";
import type { LlmProvider, Settings } from "./types";

/** All supported providers expose an OpenAI-compatible endpoint, so one client covers them. */
export const PROVIDERS: Record<LlmProvider, { label: string; baseURL: string; defaultModel: string; keyUrl?: string; free?: boolean }> = {
  gemini: {
    label: "Google Gemini (free tier)",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    defaultModel: "gemini-flash-latest",
    keyUrl: "https://aistudio.google.com/apikey",
    free: true,
  },
  groq: {
    label: "Groq (free tier)",
    baseURL: "https://api.groq.com/openai/v1",
    defaultModel: "llama-3.3-70b-versatile",
    keyUrl: "https://console.groq.com/keys",
    free: true,
  },
  openrouter: {
    label: "OpenRouter (has free models)",
    baseURL: "https://openrouter.ai/api/v1",
    defaultModel: "deepseek/deepseek-chat:free",
    keyUrl: "https://openrouter.ai/keys",
    free: true,
  },
  deepseek: { label: "DeepSeek (very cheap)", baseURL: "https://api.deepseek.com/v1", defaultModel: "deepseek-chat", keyUrl: "https://platform.deepseek.com/api_keys" },
  ollama: { label: "Ollama (local, free)", baseURL: "http://localhost:11434/v1", defaultModel: "llama3.1", free: true },
  anthropic: { label: "Anthropic Claude", baseURL: "https://api.anthropic.com/v1/", defaultModel: "claude-sonnet-5-5", keyUrl: "https://console.anthropic.com/" },
  openai: { label: "OpenAI", baseURL: "https://api.openai.com/v1", defaultModel: "gpt-5-mini", keyUrl: "https://platform.openai.com/api-keys" },
  custom: { label: "Custom (OpenAI-compatible)", baseURL: "", defaultModel: "" },
};

function client(s: Settings["llm"]) {
  const p = PROVIDERS[s.provider];
  const baseURL = s.baseURL || p.baseURL;
  if (!baseURL) throw new Error("No base URL configured for the AI provider.");
  if (!s.apiKey && s.provider !== "ollama") throw new Error("No AI API key set. Add one in Settings → AI provider.");
  return new OpenAI({ apiKey: s.apiKey || "ollama", baseURL, maxRetries: 0, timeout: 120_000 });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type ContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
export type ChatMessage = { role: "system" | "user" | "assistant"; content: string | ContentPart[] };

export async function chat(
  messages: ChatMessage[],
  opts: { json?: boolean; temperature?: number; llm?: Settings["llm"] } = {},
): Promise<string> {
  const cfg = opts.llm ?? (await getSettings()).llm;
  const c = client(cfg);
  const primary = cfg.model || PROVIDERS[cfg.provider].defaultModel;
  // Gemini's newest model is often overloaded (503 "high demand", or it just hangs). When it is, switch to
  // these right away instead of waiting; they answer in about a second (measured December 2026).
  const models = cfg.provider === "gemini" ? [...new Set([primary, "gemini-2.5-flash", "gemini-flash-lite-latest"])] : [primary];
  // Each attempt gets a short timeout on Gemini so a hung request moves on to the next model.
  const perAttemptTimeout = cfg.provider === "gemini" ? 75_000 : 120_000;
  // On the website a request can only run so long, so stop retrying in time to return a real error.
  const started = Date.now();
  const budget = process.env.VERCEL ? 240_000 : 600_000;
  // Gemini "thinks" before answering by default, which makes simple extraction slow; keep it light.
  let lightThinking = cfg.provider === "gemini";
  let lastErr: unknown;
  let m = 0;
  for (let attempt = 0; attempt < 8; attempt++) {
    const model = models[m % models.length];
    try {
      const res = await c.chat.completions.create(
        {
          model,
          messages: messages as never,
          temperature: opts.temperature ?? 0.3,
          ...(opts.json && cfg.provider !== "anthropic" ? { response_format: { type: "json_object" as const } } : {}),
          ...(lightThinking ? { reasoning_effort: "low" as const } : {}),
        },
        { timeout: Math.max(10_000, Math.min(perAttemptTimeout, budget - (Date.now() - started))) },
      );
      const text = res.choices[0]?.message?.content ?? "";
      if (!text.trim()) throw new Error("Empty response from model");
      return text;
    } catch (e) {
      lastErr = e;
      const status = (e as { status?: number }).status;
      // A model that doesn't accept the thinking setting: try again without it.
      if (lightThinking && status === 400) {
        lightThinking = false;
        continue;
      }
      if (Date.now() - started > budget - 10_000) break;
      const timedOut = /timed? ?out|aborted/i.test(String(e));
      const retryable = timedOut || status === 429 || (status === 404 && models.length > 1) || (!!status && status >= 500) || String(e).includes("Empty response");
      if (!retryable) throw e;
      m++;
      // Tried every model once this round: wait a bit before going around again.
      if (m % models.length === 0) {
        const wait = Math.min(30_000, 4000 * 2 ** Math.floor(m / models.length));
        if (Date.now() - started + wait > budget) break;
        await sleep(wait);
      }
    }
  }
  throw lastErr;
}

/** Turn raw AI provider errors into something a person can act on. */
export function friendlyAiError(msg: string): string {
  if (/\b429\b|rate.?limit|quota|RESOURCE_EXHAUSTED/i.test(msg)) return "The AI is busy right now (free-tier rate limit). Wait a minute and try again.";
  if (/\b(401|403)\b|API key not valid|invalid api key|PERMISSION_DENIED/i.test(msg)) return "The AI key was rejected. Check GEMINI_API_KEY on Vercel (it must be a valid key from Google AI Studio).";
  if (/No AI API key/i.test(msg)) return "No AI key is set up. Add GEMINI_API_KEY on Vercel and redeploy.";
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
  const c = client(cfg);
  const out: string[] = [];
  for await (const m of c.models.list()) out.push(m.id.replace(/^models\//, ""));
  return out.sort();
}
