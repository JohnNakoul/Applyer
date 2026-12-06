import { bad, body, dynamic, json } from "@/lib/api";
import { kvGet, kvSet } from "@/lib/db";
import { applyFixes, rateResume, type RateFix, type RateReport } from "@/lib/resume/rate";
import { getBank, getProfile, getSettings, saveBank } from "@/lib/store";

export async function GET() {
  await dynamic();
  return json(kvGet<RateReport | null>("lastRating", null));
}

/** action=rate runs a new rating; action=apply applies accepted bullet rewrites to your resume bank. */
export async function POST(req: Request) {
  const b = await body<{ action: "rate" | "apply"; fixes?: RateFix[] }>(req);
  try {
    if (b.action === "apply") {
      const { bank, applied } = applyFixes(getBank(), b.fixes || []);
      saveBank(bank);
      // Drop applied issues from the stored report.
      const last = kvGet<RateReport | null>("lastRating", null);
      if (last) {
        const done = new Set((b.fixes || []).map((f) => `${f.itemId}:${f.index}:${f.before}`));
        last.issues = last.issues.filter((i) => !i.fix || !done.has(`${i.fix.itemId}:${i.fix.index}:${i.fix.before}`));
        kvSet("lastRating", last);
      }
      return json({ applied, bank });
    }
    const bank = getBank();
    if (!bank.items.length) return bad("Import your resume first.");
    const report = await rateResume(bank, getProfile(), getSettings());
    kvSet("lastRating", report);
    return json(report);
  } catch (e) {
    return bad(e instanceof Error ? e.message : String(e), 500);
  }
}
