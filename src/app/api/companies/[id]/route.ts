import { body, json } from "@/lib/api";
import { run } from "@/lib/db";

const FIELDS = ["name", "ats", "board", "workday_host", "workday_tenant", "workday_site", "careers_url", "enabled", "limit_count", "limit_window_days", "require_confirmation", "aliases"] as const;

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await body<Record<string, unknown>>(req);
  const keys = FIELDS.filter((k) => k in b);
  if (keys.length) {
    const vals = keys.map((k) => (typeof b[k] === "boolean" ? (b[k] ? 1 : 0) : b[k] === "" ? null : b[k]));
    run(`UPDATE companies SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`, ...vals, Number(id));
  }
  return json({ ok: true });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  run("DELETE FROM companies WHERE id = ?", Number(id));
  return json({ ok: true });
}
