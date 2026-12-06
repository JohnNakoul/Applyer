import { dynamic, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { all, uid } from "@/lib/db";

export const GET = withUser(async (req) => {
  await dynamic();
  const status = new URL(req.url).searchParams.get("status") || "all";
  const statuses = status === "needs_you" ? ["awaiting_confirmation", "awaiting_review", "manual_required", "ready_manual"] : status.split(",");
  const rows = await all(
    `SELECT a.id, a.job_id, a.company_id, a.company_name, a.title, a.url, a.status, a.resume_pdf, a.resume_tex, a.ats_score, a.error,
            a.screenshot, a.created_at, a.updated_at, a.applied_at, a.attempts, j.location, j.source
     FROM applications a LEFT JOIN jobs j ON j.id = a.job_id
     WHERE a.user_id = ? ${status === "all" ? "" : "AND a.status = ANY(?::text[])"}
     ORDER BY a.updated_at DESC LIMIT 500`,
    ...(status === "all" ? [uid()] : [uid(), statuses]),
  );
  return json(rows);
});
