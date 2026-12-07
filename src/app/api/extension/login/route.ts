import { dynamic, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { getProfile } from "@/lib/store";

/**
 * The sign-in the extension should use on a job site: the one you saved for that site (Profile → Job-site sign-ins),
 * else your email with your default job-site password. Only the extension (with your token) can read it.
 */
export const GET = withUser(async (req) => {
  await dynamic();
  const host = (new URL(req.url).searchParams.get("host") || "").toLowerCase();
  const p = await getProfile();
  const saved = (p.siteLogins || []).filter((l) => l.site && host.endsWith(l.site)).sort((a, b) => b.site.length - a.site.length)[0];
  if (saved?.password) return json({ email: saved.email || p.email, password: saved.password, site: saved.site });
  if (p.accountPassword) return json({ email: p.email, password: p.accountPassword, site: null });
  return json({ email: p.email, password: null, site: null });
});
