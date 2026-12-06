import { dynamic, json } from "@/lib/api";
import { all } from "@/lib/db";

export async function GET(req: Request) {
  await dynamic();
  const u = new URL(req.url);
  const status = u.searchParams.get("status") || "all";
  const statuses = status === "needs_you" ? ["awaiting_confirmation", "awaiting_review", "manual_required", "ready_manual"] : status.split(",");
  const rows = all(
    `SELECT a.id, a.job_id, a.company_id, a.company_name, a.title, a.url, a.status, a.resume_pdf, a.resume_tex, a.ats_score, a.error,
            a.screenshot, a.created_at, a.updated_at, a.applied_at, a.attempts, j.location, j.source
     FROM applications a LEFT JOIN jobs j ON j.id = a.job_id
     ${status === "all" ? "" : `WHERE a.status IN (${statuses.map(() => "?").join(",")})`}
     ORDER BY a.updated_at DESC LIMIT 500`,
    ...(status === "all" ? [] : statuses),
  );
  return json(rows);
}
