import { body, dynamic, json } from "@/lib/api";
import { getProfile, saveProfile } from "@/lib/store";
import type { Profile } from "@/lib/types";

export async function GET() {
  await dynamic();
  const p = getProfile();
  return json({ ...p, accountPassword: p.accountPassword ? "••••••••" : "" });
}

export async function PUT(req: Request) {
  const incoming = await body<Profile>(req);
  const cur = getProfile();
  if (!incoming.accountPassword || incoming.accountPassword.startsWith("••")) incoming.accountPassword = cur.accountPassword;
  saveProfile(incoming);
  return json({ ok: true });
}
