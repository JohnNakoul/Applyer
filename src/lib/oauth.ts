/**
 * "Continue with Google / GitHub / Discord". Standard OAuth 2.0 authorization-code flow.
 * A provider shows up on the login page only when its client ID and secret are set:
 *   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET
 *   GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET   (a GitHub "OAuth App", not the worker token)
 *   DISCORD_CLIENT_ID / DISCORD_CLIENT_SECRET
 * Callback URL to register with each provider: https://<your site>/api/auth/callback/<provider>
 */

export type ProviderId = "google" | "github" | "discord";
export type OAuthProfile = { subject: string; email: string; emailVerified: boolean; firstName?: string; lastName?: string };

type Provider = {
  name: string;
  authorizeUrl: string;
  tokenUrl: string;
  scope: string;
  clientId?: string;
  clientSecret?: string;
  profile: (accessToken: string) => Promise<OAuthProfile>;
};

const getJson = async <T>(url: string, token: string, extra: Record<string, string> = {}): Promise<T> => {
  const r = await fetch(url, { headers: { authorization: `Bearer ${token}`, accept: "application/json", "user-agent": "applyer", ...extra } });
  if (!r.ok) throw new Error(`${new URL(url).host} said ${r.status}`);
  return (await r.json()) as T;
};

const splitName = (full?: string | null) => {
  const parts = (full || "").trim().split(/\s+/).filter(Boolean);
  return parts.length ? { firstName: parts[0], lastName: parts.slice(1).join(" ") || undefined } : {};
};

export const PROVIDERS: Record<ProviderId, Provider> = {
  google: {
    name: "Google",
    authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    scope: "openid email profile",
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    profile: async (t) => {
      const u = await getJson<{ sub: string; email: string; email_verified: boolean; given_name?: string; family_name?: string }>("https://openidconnect.googleapis.com/v1/userinfo", t);
      return { subject: u.sub, email: u.email, emailVerified: !!u.email_verified, firstName: u.given_name, lastName: u.family_name };
    },
  },
  github: {
    name: "GitHub",
    authorizeUrl: "https://github.com/login/oauth/authorize",
    tokenUrl: "https://github.com/login/oauth/access_token",
    scope: "read:user user:email",
    clientId: process.env.GITHUB_CLIENT_ID,
    clientSecret: process.env.GITHUB_CLIENT_SECRET,
    profile: async (t) => {
      const u = await getJson<{ id: number; name: string | null; login: string }>("https://api.github.com/user", t);
      const emails = await getJson<{ email: string; primary: boolean; verified: boolean }[]>("https://api.github.com/user/emails", t);
      const e = emails.find((x) => x.primary && x.verified) || emails.find((x) => x.verified);
      return { subject: String(u.id), email: e?.email || "", emailVerified: !!e, ...splitName(u.name) };
    },
  },
  discord: {
    name: "Discord",
    authorizeUrl: "https://discord.com/oauth2/authorize",
    tokenUrl: "https://discord.com/api/oauth2/token",
    scope: "identify email",
    clientId: process.env.DISCORD_CLIENT_ID,
    clientSecret: process.env.DISCORD_CLIENT_SECRET,
    profile: async (t) => {
      const u = await getJson<{ id: string; email: string | null; verified: boolean; global_name: string | null }>("https://discord.com/api/users/@me", t);
      return { subject: u.id, email: u.email || "", emailVerified: !!u.verified, ...splitName(u.global_name) };
    },
  },
};

export const enabledProviders = () =>
  (Object.keys(PROVIDERS) as ProviderId[]).filter((id) => PROVIDERS[id].clientId && PROVIDERS[id].clientSecret).map((id) => ({ id, name: PROVIDERS[id].name }));

export const isProvider = (id: string): id is ProviderId => id in PROVIDERS;

/**
 * The one public address sign-in uses, so it always matches what you registered with Google/GitHub/Discord.
 * Order: APPLYER_URL (custom domain) → Vercel's production domain → the address the request came to.
 * (Vercel also serves every deployment at its own preview address; those must not be used for sign-in.)
 */
export function siteOrigin(req: Request) {
  if (process.env.APPLYER_URL) return process.env.APPLYER_URL.replace(/\/$/, "");
  if (process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return new URL(req.url).origin;
}
export const callbackUrl = (req: Request, id: ProviderId) => `${siteOrigin(req)}/api/auth/callback/${id}`;

export function authorizeUrl(req: Request, id: ProviderId, state: string) {
  const p = PROVIDERS[id];
  const q = new URLSearchParams({ client_id: p.clientId!, redirect_uri: callbackUrl(req, id), response_type: "code", scope: p.scope, state });
  if (id === "google") q.set("prompt", "select_account");
  return `${p.authorizeUrl}?${q}`;
}

export async function exchangeCode(req: Request, id: ProviderId, code: string): Promise<OAuthProfile> {
  const p = PROVIDERS[id];
  const r = await fetch(p.tokenUrl, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({ client_id: p.clientId!, client_secret: p.clientSecret!, code, grant_type: "authorization_code", redirect_uri: callbackUrl(req, id) }),
  });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; error_description?: string; error?: string };
  if (!r.ok || !j.access_token) throw new Error(j.error_description || j.error || `token exchange failed (${r.status})`);
  return p.profile(j.access_token);
}
