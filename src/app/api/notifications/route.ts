import { dynamic, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { all, run, uid } from "@/lib/db";

export const GET = withUser(async () => {
  await dynamic();
  return json(await all("SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 100", uid()));
});

export const POST = withUser(async () => {
  await run("UPDATE notifications SET read = 1 WHERE user_id = ? AND read = 0", uid());
  return json({ ok: true });
});
