import { bad, body, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { chat, friendlyAiError, listModels, PROVIDERS } from "@/lib/llm";
import { getSettings, redactSettings, saveSettings } from "@/lib/store";
import type { Settings } from "@/lib/types";

export const POST = withUser(async (req) => {
  const b = await body<{ action: "test" | "models" | "providers" | "save_key" | "remove_key"; llm?: Settings["llm"]; apiKey?: string }>(req);
  if (b.action === "providers") return json(PROVIDERS);

  // Your own Gemini key: tested first, saved only if it works.
  if (b.action === "save_key") {
    const apiKey = (b.apiKey || "").trim();
    if (apiKey.length < 20) return bad("That doesn't look like a Gemini key. It starts with AIza and is about 39 characters long.");
    const llm: Settings["llm"] = { provider: "gemini", apiKey, model: PROVIDERS.gemini.defaultModel };
    try {
      await chat([{ role: "user", content: 'Reply with exactly: "ok"' }], { llm, temperature: 0 });
    } catch (e) {
      return bad(friendlyAiError(e instanceof Error ? e.message : String(e)), 400);
    }
    const s = await getSettings();
    await saveSettings({ ...s, llm });
    return json(redactSettings(await getSettings()));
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
