import { bad, body, json } from "@/lib/api";
import { createSessionCookie, NO_PASSWORD, verifyPassword } from "@/lib/auth";
import { get } from "@/lib/db";

export async function POST(req: Request) {
  const { email, password } = await body<{ email: string; password: string }>(req);
  const user = await get<{ id: number; password_hash: string }>("SELECT id, password_hash FROM users WHERE email = ?", (email || "").trim().toLowerCase());
  if (user?.password_hash === NO_PASSWORD) return bad("This account uses Google, GitHub or Discord to sign in. Use that button above.", 401);
  if (!user || !(await verifyPassword(password || "", user.password_hash))) return bad("That email and password don't match.", 401);
  await createSessionCookie(user.id);
  return json({ ok: true });
}
