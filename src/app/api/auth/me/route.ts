import { dynamic, json } from "@/lib/api";
import { currentUserId } from "@/lib/auth";
import { get } from "@/lib/db";

export async function GET(req: Request) {
  await dynamic();
  const id = await currentUserId(req);
  if (!id) return json({ user: null });
  const u = await get<{ id: number; email: string }>("SELECT id, email FROM users WHERE id = ?", id);
  return json({ user: u ?? null });
}
