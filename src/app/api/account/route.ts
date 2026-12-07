import { bad, body, json } from "@/lib/api";
import { clearSessionCookie, withUser } from "@/lib/auth";
import { get, run, seedCompaniesIfEmpty, uid } from "@/lib/db";

/**
 * reset:  wipe everything you entered (profile, resume, settings, companies, applications, files) and go back to setup.
 *         You stay signed in with the same login.
 * delete: remove the account and all of its data.
 */
export const POST = withUser(async (req) => {
  const { action } = await body<{ action: "reset" | "delete" }>(req);
  const id = uid();
  if (action === "delete") {
    await run("DELETE FROM logs WHERE user_id = ?", id);
    await run("DELETE FROM users WHERE id = ?", id); // everything else goes with it (ON DELETE CASCADE)
    await clearSessionCookie();
    return json({ ok: true });
  }
  if (action !== "reset") return bad("Unknown action");

  const user = await get<{ email: string }>("SELECT email FROM users WHERE id = ?", id);
  for (const table of ["applications", "user_jobs", "notifications", "commands", "files", "companies", "user_kv", "logs"])
    await run(`DELETE FROM ${table} WHERE user_id = ?`, id);
  await seedCompaniesIfEmpty();
  await run("INSERT INTO user_kv(user_id, key, value) VALUES(?, 'profile', ?)", id, JSON.stringify({ email: user?.email ?? "" }));
  return json({ ok: true });
});
