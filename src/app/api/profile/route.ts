import { body, dynamic, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { getProfile, saveProfile } from "@/lib/store";
import type { Profile } from "@/lib/types";

const MASK = "••••••••";

export const GET = withUser(async () => {
  await dynamic();
  const p = await getProfile();
  // Passwords never leave the server through this page; the extension fetches one only when it signs in for you.
  return json({ ...p, accountPassword: p.accountPassword ? MASK : "", siteLogins: (p.siteLogins || []).map((l) => ({ ...l, password: l.password ? MASK : "" })) });
});

export const PUT = withUser(async (req) => {
  const incoming = await body<Profile>(req);
  const cur = await getProfile();
  if (!incoming.accountPassword || incoming.accountPassword.startsWith("••")) incoming.accountPassword = cur.accountPassword;
  // A masked password means "unchanged": keep the saved one for that site.
  incoming.siteLogins = (incoming.siteLogins || [])
    .filter((l) => l.site?.trim())
    .map((l) => ({ site: l.site.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, ""), email: (l.email || "").trim(), password: l.password?.startsWith("••") ? (cur.siteLogins || []).find((c) => c.site === l.site.trim().toLowerCase())?.password || "" : l.password || "" }));
  await saveProfile(incoming);
  return json({ ok: true });
});
