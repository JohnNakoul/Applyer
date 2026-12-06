import { bad, body, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { run, uid } from "@/lib/db";
import { wakeWorker } from "@/lib/dispatch";

const ALLOWED = ["run_cycle", "discover", "process_queue"];

export const POST = withUser(async (req) => {
  const { type } = await body<{ type: string }>(req);
  if (!ALLOWED.includes(type)) return bad("Unknown command");
  await run("INSERT INTO commands(user_id, type) VALUES(?, ?)", uid(), type);
  return json({ ok: true, worker: await wakeWorker() });
});
