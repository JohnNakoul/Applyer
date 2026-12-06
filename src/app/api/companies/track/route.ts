import { bad, body, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { CATALOG, companiesForTracks, majorById } from "@/lib/catalog";
import { get, insertCompany, run, uid } from "@/lib/db";
import { getSettings } from "@/lib/store";

/** Add (and select) every company in one career track, e.g. "Luxury sales". */
export const POST = withUser(async (req) => {
  const { track } = await body<{ track: string }>(req);
  const major = majorById((await getSettings()).career.major);
  if (!major) return bad("Pick your major first.");
  const names = companiesForTracks(major, [track]);
  let added = 0;
  for (const name of names) {
    const row = await get<{ id: number }>("SELECT id FROM companies WHERE user_id = ? AND name = ?", uid(), name);
    if (row) await run("UPDATE companies SET enabled = 1 WHERE id = ?", row.id);
    else {
      await insertCompany(CATALOG.find((x) => x.name === name)!);
      added++;
    }
  }
  return json({ selected: names.length, added });
});
