import { body, dynamic, json } from "@/lib/api";
import { getSettings, mergeIncomingSettings, redactSettings, saveSettings } from "@/lib/store";
import type { Settings } from "@/lib/types";

export async function GET() {
  await dynamic();
  return json(redactSettings(getSettings()));
}

export async function PUT(req: Request) {
  const next = mergeIncomingSettings(await body<Settings>(req));
  saveSettings(next);
  return json(redactSettings(next));
}
