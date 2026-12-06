import { bad, body, dynamic, json } from "@/lib/api";
import { get, run } from "@/lib/db";
import type { Application } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  await dynamic();
  const id = Number((await params).id);
  const a = get<Application & { description: string | null; location: string | null }>(
    "SELECT a.*, j.description, j.location FROM applications a LEFT JOIN jobs j ON j.id = a.job_id WHERE a.id = ?",
    id,
  );
  if (!a) return bad("Not found", 404);
  return json({
    ...a,
    resume_json: a.resume_json ? JSON.parse(a.resume_json) : null,
    ats_report: a.ats_report ? JSON.parse(a.ats_report) : null,
    answers: a.answers ? JSON.parse(a.answers) : [],
  });
}

export async function POST(req: Request, { params }: Ctx) {
  const id = Number((await params).id);
  const { action } = await body<{ action: "approve" | "decline" | "retry" | "mark_applied" | "delete" }>(req);
  const enqueue = () => run("INSERT INTO commands(type, payload) VALUES('process_application', ?)", JSON.stringify({ id }));
  switch (action) {
    case "approve":
    case "retry":
      run("UPDATE applications SET status = 'queued', updated_at = datetime('now') WHERE id = ?", id);
      enqueue();
      break;
    case "decline":
      run("UPDATE applications SET status = 'declined', updated_at = datetime('now') WHERE id = ?", id);
      break;
    case "mark_applied":
      run("UPDATE applications SET status = 'applied', applied_at = datetime('now'), error = NULL, updated_at = datetime('now') WHERE id = ?", id);
      break;
    case "delete":
      run("DELETE FROM applications WHERE id = ?", id);
      break;
    default:
      return bad("Unknown action");
  }
  return json({ ok: true });
}
