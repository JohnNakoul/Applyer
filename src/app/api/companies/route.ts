import { bad, body, dynamic, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { all, run, uid } from "@/lib/db";
import { companyUsage } from "@/lib/pipeline";
import { parseCareersUrl } from "@/lib/sources/util";
import type { Company } from "@/lib/types";

export const GET = withUser(async () => {
  await dynamic();
  const rows = await all<Company & { matched: number; applied: number }>(
    `SELECT c.*,
       (SELECT COUNT(*) FROM user_jobs j WHERE j.user_id = c.user_id AND j.company_id = c.id AND j.status = 'matched') AS matched,
       (SELECT COUNT(*) FROM applications a WHERE a.user_id = c.user_id AND a.company_id = c.id AND a.status = 'applied') AS applied
     FROM companies c WHERE c.user_id = ? ORDER BY lower(c.name)`,
    uid(),
  );
  return json(await Promise.all(rows.map(async (c) => ({ ...c, usage: await companyUsage(c) }))));
});

/** Add a company from a name + careers URL; the ATS is detected from the URL. */
export const POST = withUser(async (req) => {
  const b = await body<{ name: string; url?: string; limitCount?: number | null; limitWindowDays?: number | null }>(req);
  if (!b.name?.trim()) return bad("Company name is required.");
  const p = b.url ? parseCareersUrl(b.url) : { ats: "custom" as const };
  await run(
    `INSERT INTO companies(user_id, name, ats, board, workday_host, workday_tenant, workday_site, careers_url, limit_count, limit_window_days)
     VALUES(?,?,?,?,?,?,?,?,?,?)`,
    uid(),
    b.name.trim(),
    p.ats,
    "board" in p ? p.board : null,
    p.ats === "workday" ? p.host : null,
    p.ats === "workday" ? p.tenant : null,
    p.ats === "workday" ? p.site : null,
    b.url || null,
    b.limitCount || null,
    b.limitCount ? b.limitWindowDays || 30 : null,
  );
  return json({ ok: true, detected: p });
});
