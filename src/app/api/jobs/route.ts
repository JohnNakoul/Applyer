import { dynamic, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { all, get, uid } from "@/lib/db";

export const GET = withUser(async (req) => {
  await dynamic();
  const u = new URL(req.url);
  const status = u.searchParams.get("status") || "matched";
  const q = `%${(u.searchParams.get("q") || "").toLowerCase()}%`;
  const rows = await all(
    `SELECT j.id, j.source, j.company_name, j.title, j.location, j.url, j.ats, j.job_type, j.posted_at, j.discovered_at,
            uj.status, uj.match_reason, a.id AS application_id, a.status AS application_status
     FROM user_jobs uj JOIN jobs j ON j.id = uj.job_id
     LEFT JOIN applications a ON a.user_id = uj.user_id AND a.job_id = uj.job_id
     WHERE uj.user_id = ? AND (? = 'all' OR uj.status = ?) AND (lower(j.title) LIKE ? OR lower(j.company_name) LIKE ?)
     ORDER BY COALESCE(j.posted_at, j.discovered_at) DESC LIMIT 200`,
    uid(), status, status, q, q,
  );
  const counts = await all("SELECT status, COUNT(*) AS n FROM user_jobs WHERE user_id = ? GROUP BY status", uid());
  const total = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM user_jobs WHERE user_id = ?", uid()))?.n ?? 0;
  return json({ rows, counts, total });
});
