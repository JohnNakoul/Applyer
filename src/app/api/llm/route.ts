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
    const text = await chat([{ role: "user", content: 'Reply with exactly: "Applyer connected"' }], { llm: cfg, temperature: 0 });
    return json({ ok: true, reply: text.trim().slice(0, 100) });
  } catch (e) {
    return bad(e instanceof Error ? e.message : String(e), 500);
  }
});
