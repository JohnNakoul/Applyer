import { bad, body, json } from "@/lib/api";
import { CATALOG, companiesForTracks, majorById } from "@/lib/catalog";
import { get, run } from "@/lib/db";
import { getSettings } from "@/lib/store";

/** Add (and select) every company in one career track, e.g. "Luxury sales". */
export async function POST(req: Request) {
  const { track } = await body<{ track: string }>(req);
  const major = majorById(getSettings().career.major);
  if (!major) return bad("Pick your major first.");
  const names = companiesForTracks(major, [track]);
  let added = 0;
  for (const name of names) {
    const row = get<{ id: number }>("SELECT id FROM companies WHERE name = ?", name);
    if (row) {
      run("UPDATE companies SET enabled = 1 WHERE id = ?", row.id);
      continue;
    }
    const c = CATALOG.find((x) => x.name === name)!;
    run(
      `INSERT INTO companies(name, ats, board, workday_host, workday_tenant, workday_site, careers_url, enabled, limit_count, limit_window_days, require_confirmation, aliases, verified)
       VALUES(?,?,?,?,?,?,?,1,?,?,?,?,?)`,
      c.name, c.ats, c.board ?? null, c.workday?.host ?? null, c.workday?.tenant ?? null, c.workday?.site ?? null, c.careersUrl ?? null,
      c.limit?.count ?? null, c.limit?.windowDays ?? null, c.requireConfirmation ? 1 : 0, JSON.stringify(c.aliases ?? []), c.verified ? 1 : 0,
    );
    added++;
  }
  return json({ selected: names.length, added });
}
