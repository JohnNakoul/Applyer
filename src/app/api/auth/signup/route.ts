import { bad, body, json } from "@/lib/api";
import { createSessionCookie, hashPassword } from "@/lib/auth";
import { get, run, runAs, seedCompaniesIfEmpty } from "@/lib/db";

export async function POST(req: Request) {
  const { email, password } = await body<{ email: string; password: string }>(req);
  const e = (email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return bad("Enter a valid email address.");
  if ((password || "").length < 8) return bad("Use at least 8 characters for your password.");
  if (await get("SELECT 1 FROM users WHERE email = ?", e)) return bad("An account with this email already exists. Sign in instead.", 409);
  const r = await run("INSERT INTO users(email, password_hash) VALUES(?, ?) RETURNING id", e, await hashPassword(password));
  const id = r.rows[0].id as number;
  await runAs(id, async () => {
    await seedCompaniesIfEmpty();
    // Start the profile with the account email.
    await run("INSERT INTO user_kv(user_id, key, value) VALUES(?, 'profile', ?) ON CONFLICT DO NOTHING", id, JSON.stringify({ email: e }));
  });
  await createSessionCookie(id);
  return json({ ok: true });
}
