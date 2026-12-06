import { json } from "@/lib/api";
import { createExtensionToken, withUser } from "@/lib/auth";
import { run, uid } from "@/lib/db";

/** Create a token for the Chrome extension (shown once). */
export const POST = withUser(async () => json({ token: await createExtensionToken(uid()) }));

/** Disconnect every extension (revoke all tokens). */
export const DELETE = withUser(async () => {
  await run("DELETE FROM extension_tokens WHERE user_id = ?", uid());
  return json({ ok: true });
});
