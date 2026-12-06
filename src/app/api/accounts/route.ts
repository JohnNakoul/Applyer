import { bad, body, json } from "@/lib/api";
import { ACCOUNTS } from "@/lib/accounts";
import { run } from "@/lib/db";


/** Ask the worker to open a visible browser window (with Applyer's saved profile) on a sign-in page. */
export async function POST(req: Request) {
  const { site, url } = await body<{ site: string; url?: string }>(req);
  const target = url || ACCOUNTS.find((a) => a.site === site)?.url;
  if (!target || !/^https:\/\//.test(target)) return bad("Unknown site");
  run("INSERT INTO commands(type, payload) VALUES('open_signin', ?)", JSON.stringify({ site, url: target }));
  return json({ ok: true });
}
