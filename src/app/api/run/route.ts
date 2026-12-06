import { bad, body, json } from "@/lib/api";
import { run } from "@/lib/db";

const ALLOWED = ["run_cycle", "discover", "process_queue"];

export async function POST(req: Request) {
  const { type } = await body<{ type: string }>(req);
  if (!ALLOWED.includes(type)) return bad("Unknown command");
  run("INSERT INTO commands(type) VALUES(?)", type);
  return json({ ok: true });
}
