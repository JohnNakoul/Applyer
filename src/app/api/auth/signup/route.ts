import { bad, body, json } from "@/lib/api";
import { createSessionCookie, createUser, hashPassword } from "@/lib/auth";
import { get } from "@/lib/db";

export async function POST(req: Request) {
  const { email, password } = await body<{ email: string; password: string }>(req);
  const e = (email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return bad("Enter a valid email address.");
  if ((password || "").length < 8) return bad("Use at least 8 characters for your password.");
  if (await get("SELECT 1 FROM users WHERE email = ?", e)) return bad("An account with this email already exists. Sign in instead.", 409);
  await createSessionCookie(await createUser(e, await hashPassword(password)));
  return json({ ok: true });
}
