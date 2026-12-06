import { bad, body, dynamic, json } from "@/lib/api";
import { all, run } from "@/lib/db";
import { companyUsage } from "@/lib/pipeline";
import { parseCareersUrl } from "@/lib/sources/util";
import type { Company } from "@/lib/types";

export async function GET() {
  await dynamic();
  const rows = all<Company & { matched: number; applied: number }>(
    `SELECT c.*,
       (SELECT COUNT(*) FROM jobs j WHERE j.company_id = c.id AND j.status = 'matched') AS matched,
       (SELECT COUNT(*) FROM applications a WHERE a.company_id = c.id AND a.status = 'applied') AS applied
     FROM companies c ORDER BY c.name COLLATE NOCASE`,
  );
  return json(rows.map((c) => ({ ...c, usage: companyUsage(c) })));
}

/** Add a company from a name + careers URL; the ATS is detected from the URL. */
export async function POST(req: Request) {
  const b = await body<{ name: string; url?: string; limitCount?: number | null; limitWindowDays?: number | null; requireConfirmation?: boolean }>(req);
  if (!b.name?.trim()) return bad("Company name is required.");
  const p = b.url ? parseCareersUrl(b.url) : { ats: "custom" as const };
  run(
    `INSERT INTO companies(name, ats, board, workday_host, workday_tenant, workday_site, careers_url, limit_count, limit_window_days, require_confirmation)
     VALUES(?,?,?,?,?,?,?,?,?,?)`,
    b.name.trim(),
    p.ats,
    "board" in p ? p.board : null,
    p.ats === "workday" ? p.host : null,
    p.ats === "workday" ? p.tenant : null,
    p.ats === "workday" ? p.site : null,
    b.url || null,
    b.limitCount || null,
    b.limitCount ? b.limitWindowDays || 30 : null,
    b.requireConfirmation ? 1 : 0,
  );
  return json({ ok: true, detected: p });
}
