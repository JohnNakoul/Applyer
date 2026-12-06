import { body, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { run, uid } from "@/lib/db";

const FIELDS = ["name", "ats", "board", "workday_host", "workday_tenant", "workday_site", "careers_url", "enabled", "limit_count", "limit_window_days", "require_confirmation", "aliases"] as const;
type Ctx = { params: Promise<{ id: string }> };

export const PUT = withUser<Ctx>(async (req, { params }) => {
  const { id } = await params;
  const b = await body<Record<string, unknown>>(req);
  const keys = FIELDS.filter((k) => k in b);
  if (keys.length) {
    const vals = keys.map((k) => (typeof b[k] === "boolean" ? (b[k] ? 1 : 0) : b[k] === "" ? null : b[k]));
    await run(`UPDATE companies SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ? AND user_id = ?`, ...vals, Number(id), uid());
  }
  return json({ ok: true });
});

export const DELETE = withUser<Ctx>(async (_req, { params }) => {
  const { id } = await params;
  await run("DELETE FROM companies WHERE id = ? AND user_id = ?", Number(id), uid());
  return json({ ok: true });
});
