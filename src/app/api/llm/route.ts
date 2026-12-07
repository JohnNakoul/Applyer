import { bad, body, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { chat, friendlyAiError, listModels, OWN_KEY_PROVIDERS, PROVIDERS, sharedPool } from "@/lib/llm";
import { getSettings, redactSettings, saveSettings } from "@/lib/store";
import type { LlmProvider, Settings } from "@/lib/types";

export const POST = withUser(async (req) => {
  const b = await body<{ action: "test" | "models" | "providers" | "save_key" | "remove_key"; llm?: Settings["llm"]; apiKey?: string; provider?: LlmProvider; model?: string }>(req);
  if (b.action === "providers") return json(PROVIDERS);

  // Your own key (Gemini, Claude, OpenAI, DeepSeek, Groq, OpenRouter): tested first, saved only if it works.
  if (b.action === "save_key") {
    const apiKey = (b.apiKey || "").trim();
    const provider = b.provider && OWN_KEY_PROVIDERS.includes(b.provider) ? b.provider : "gemini";
    if (apiKey.length < 20) return bad("That doesn't look like a complete API key. Copy the whole key and paste it again.");
    const model = b.model && (PROVIDERS[provider].models?.some((m) => m.id === b.model) ?? false) ? b.model : PROVIDERS[provider].defaultModel;
    const llm: Settings["llm"] = { provider, apiKey, model };
    try {
      await chat([{ role: "user", content: 'Reply with exactly: "ok"' }], { llm, temperature: 0 });
    } catch (e) {
      return bad(friendlyAiError(e instanceof Error ? e.message : String(e)), 400);
    }
    const s = await getSettings();
    await saveSettings({ ...s, llm });
    return json(redactSettings(await getSettings()));
  }
  // Which providers in the site's shared pool answer right now (no keys are returned).
  if ((b.action as string) === "pool_status") {
    const results = await Promise.all(
      sharedPool().map(async (t) => {
        const started = Date.now();
        try {
          await chat([{ role: "user", content: 'Reply with exactly: "ok"' }], { llm: { provider: t.provider, apiKey: t.apiKey, model: t.model, baseURL: t.baseURL }, temperature: 0 });
          return { provider: t.provider, model: t.model, ok: true, ms: Date.now() - started };
        } catch (e) {
          // The model may have been retired: list what this key can use, to pick a replacement (*_MODEL variable).
          const available = /\b404\b|does not exist|not found/i.test(String(e))
            ? await listModels({ provider: t.provider, apiKey: t.apiKey, model: t.model, baseURL: t.baseURL }).catch(() => [])
            : undefined;
          return { provider: t.provider, model: t.model, ok: false, ms: Date.now() - started, error: friendlyAiError(String(e instanceof Error ? e.message : e)).slice(0, 160), available };
        }
      }),
    );
    return json({ pool: results });
  }
  if (b.action === "remove_key") {
    const s = await getSettings();
    await saveSettings({ ...s, llm: { provider: "gemini", apiKey: "", model: PROVIDERS.gemini.defaultModel } });
    return json(redactSettings(await getSettings()));
  }

  const cur = (await getSettings()).llm;
  const cfg = cur.managed ? cur : { ...cur, ...(b.llm || {}) };
  if (!cfg.apiKey || cfg.apiKey.startsWith("••")) cfg.apiKey = cur.apiKey;
  try {
    if (b.action === "models") return json({ models: await listModels(cfg) });
    const text = await chat([{ role: "user", content: 'Reply with exactly: "Applyer connected"' }], { llm: cfg, temperature: 0 });
    return json({ ok: true, reply: text.trim().slice(0, 100) });
  } catch (e) {
    return bad(e instanceof Error ? e.message : String(e), 500);
  }
});
