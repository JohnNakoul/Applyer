import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { dynamic } from "@/lib/api";
import { authorizeUrl, enabledProviders, isProvider, siteOrigin } from "@/lib/oauth";

/** Step 1: send the browser to Google / GitHub / Discord. */
export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  await dynamic();
  const id = (await params).provider;
  const origin = siteOrigin(req);
  if (!isProvider(id) || !enabledProviders().some((p) => p.id === id)) return Response.redirect(`${origin}/login?error=unavailable`, 302);
  // Opened from another address (e.g. a Vercel preview URL)? Move to the main one first so the
  // security cookie and the provider's callback end up on the same site.
  if (new URL(req.url).origin !== origin) return Response.redirect(`${origin}/api/auth/oauth/${id}`, 302);
  const state = randomBytes(16).toString("hex");
  (await cookies()).set("oauth_state", `${id}:${state}`, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 600 });
  return Response.redirect(authorizeUrl(req, id, state), 302);
}
