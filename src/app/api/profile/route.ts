import { body, dynamic, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { getProfile, saveProfile } from "@/lib/store";
import type { Profile } from "@/lib/types";

export const GET = withUser(async () => {
  await dynamic();
  const p = await getProfile();
  return json({ ...p, accountPassword: p.accountPassword ? "••••••••" : "" });
});

export const PUT = withUser(async (req) => {
  const incoming = await body<Profile>(req);
  const cur = await getProfile();
  if (!incoming.accountPassword || incoming.accountPassword.startsWith("••")) incoming.accountPassword = cur.accountPassword;
  await saveProfile(incoming);
  return json({ ok: true });
});
