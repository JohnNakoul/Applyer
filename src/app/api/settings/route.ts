import { body, dynamic, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { getSettings, mergeIncomingSettings, redactSettings, saveSettings } from "@/lib/store";
import type { Settings } from "@/lib/types";

export const GET = withUser(async () => {
  await dynamic();
  return json(redactSettings(await getSettings()));
});

export const PUT = withUser(async (req) => {
  const next = await mergeIncomingSettings(await body<Settings>(req));
  await saveSettings(next);
  return json(redactSettings(next));
});
