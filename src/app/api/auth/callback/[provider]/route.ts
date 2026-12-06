import { cookies } from "next/headers";
import { dynamic } from "@/lib/api";
import { createSessionCookie, createUser, NO_PASSWORD } from "@/lib/auth";
import { get, run } from "@/lib/db";
import { exchangeCode, isProvider, siteOrigin } from "@/lib/oauth";

/** Step 2: the provider sends the browser back here with a code. */
export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  await dynamic();
  const id = (await params).provider;
  const u = new URL(req.url);
  const origin = siteOrigin(req);
  const fail = (code: string) => Response.redirect(`${origin}/login?error=${code}`, 302);

  const jar = await cookies();
  const expected = jar.get("oauth_state")?.value;
  jar.delete("oauth_state");
  if (!isProvider(id)) return fail("unavailable");
  if (u.searchParams.get("error")) return fail("cancelled");
  const code = u.searchParams.get("code");
  if (!code || !expected || expected !== `${id}:${u.searchParams.get("state")}`) return fail("expired");

  try {
    const p = await exchangeCode(req, id, code);
    if (!p.email || !p.emailVerified) return fail("no_email");
    const email = p.email.toLowerCase();

    // 1) Signed in with this provider before
    let userId = (await get<{ user_id: number }>("SELECT user_id FROM user_identities WHERE provider = ? AND subject = ?", id, p.subject))?.user_id;
    // 2) Same verified email as an existing account: link them
    if (!userId) userId = (await get<{ id: number }>("SELECT id FROM users WHERE email = ?", email))?.id;
    // 3) New here
    if (!userId) userId = await createUser(email, NO_PASSWORD, { firstName: p.firstName, lastName: p.lastName });
    await run("INSERT INTO user_identities(provider, subject, user_id) VALUES(?, ?, ?) ON CONFLICT DO NOTHING", id, p.subject, userId);

    await createSessionCookie(userId);
    return Response.redirect(`${origin}/`, 302);
  } catch (e) {
    console.error(`OAuth ${id} failed:`, e);
    return fail("failed");
  }
}
