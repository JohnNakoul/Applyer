import { dynamic, json } from "@/lib/api";
import { all, get } from "@/lib/db";

export async function GET(req: Request) {
  await dynamic();
  const u = new URL(req.url);
  const status = u.searchParams.get("status") || "matched";
  const q = `%${(u.searchParams.get("q") || "").toLowerCase()}%`;
  const where = `WHERE (? = 'all' OR j.status = ?) AND (lower(j.title) LIKE ? OR lower(j.company_name) LIKE ?)`;
  const rows = all(
    `SELECT j.id, j.source, j.company_name, j.title, j.location, j.url, j.ats, j.job_type, j.posted_at, j.discovered_at, j.status, j.match_reason,
            a.id AS application_id, a.status AS application_status
     FROM jobs j LEFT JOIN applications a ON a.job_id = j.id ${where}
     ORDER BY COALESCE(j.posted_at, j.discovered_at) DESC LIMIT 300`,
    status, status, q, q,
  );
  const counts = all("SELECT status, COUNT(*) AS n FROM jobs GROUP BY status");
  const total = get<{ n: number }>("SELECT COUNT(*) AS n FROM jobs")?.n ?? 0;
  return json({ rows, counts, total });
}
