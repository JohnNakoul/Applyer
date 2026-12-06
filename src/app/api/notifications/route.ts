import { dynamic, json } from "@/lib/api";
import { all, run } from "@/lib/db";

export async function GET() {
  await dynamic();
  return json(all("SELECT * FROM notifications ORDER BY id DESC LIMIT 100"));
}

export async function POST() {
  run("UPDATE notifications SET read = 1 WHERE read = 0");
  return json({ ok: true });
}
