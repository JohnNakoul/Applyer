import { bad, body, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { chat, listModels, PROVIDERS } from "@/lib/llm";
import { getSettings } from "@/lib/store";
import type { Settings } from "@/lib/types";

export const POST = withUser(async (req) => {
  const b = await body<{ action: "test" | "models" | "providers"; llm?: Settings["llm"] }>(req);
  if (b.action === "providers") return json(PROVIDERS);
  const cur = (await getSettings()).llm;
  const cfg = cur.managed ? cur : { ...cur, ...(b.llm || {}) };
  if (!cfg.apiKey || cfg.apiKey.startsWith("••")) cfg.apiKey = cur.apiKey;
  try {
    if (b.action === "models") return json({ models: await listModels(cfg) });
    // TEMPORARY diagnostic: how long each Gemini model takes to answer a tiny prompt.
    if ((b.action as string) === "diag") {
      const OpenAI = (await import("openai")).default;
      const c = new OpenAI({ apiKey: cfg.apiKey, baseURL: PROVIDERS.gemini.baseURL, maxRetries: 0, timeout: 45_000 });
      const models = ["gemini-flash-latest", "gemini-flash-lite-latest", "gemini-2.5-flash", "gemini-2.5-flash-lite"];
      const runs = models.flatMap((model) => [undefined, "low", "none"].map((effort) => ({ model, effort })));
      const results = await Promise.all(
        runs.map(async ({ model, effort }) => {
          const t = Date.now();
          try {
            await c.chat.completions.create({ model, messages: [{ role: "user", content: "Reply with OK" }], ...(effort ? { reasoning_effort: effort as "low" } : {}) });
            return { model, effort, ms: Date.now() - t };
          } catch (e) {
            return { model, effort, ms: Date.now() - t, error: String((e as Error).message).slice(0, 160) };
          }
        }),
      );
      let available: string[] = [];
      try {
        available = (await listModels(cfg)).filter((m) => /flash/.test(m));
      } catch {}
      return json({ results, available });
    }
    const text = await chat([{ role: "user", content: 'Reply with exactly: "Applyer connected"' }], { llm: cfg, temperature: 0 });
    return json({ ok: true, reply: text.trim().slice(0, 100) });
  } catch (e) {
    return bad(e instanceof Error ? e.message : String(e), 500);
  }
});
