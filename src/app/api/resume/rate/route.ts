import { bad, body, dynamic, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { kvGet, kvSet } from "@/lib/db";
import { applyFixes, rateResume, reviseWithInstruction, type RateFix, type RateReport } from "@/lib/resume/rate";
import type { SkillGroup } from "@/lib/types";
import { getBank, getProfile, getSettings, saveBank } from "@/lib/store";

export const maxDuration = 300;

export const GET = withUser(async () => {
  await dynamic();
  return json(await kvGet<RateReport | null>("lastRating", null));
});

/**
 * action=rate      run a new rating
 * action=revise    turn your instruction into proposed edits (nothing is saved yet)
 * action=apply     apply accepted edits to your resume bank
 * action=dismiss   keep the resume as is and clear the suggestions
 */
export const POST = withUser(async (req) => {
  const b = await body<{ action: "rate" | "apply" | "revise" | "dismiss"; fixes?: RateFix[]; skills?: SkillGroup[]; instruction?: string }>(req);
  try {
    if (b.action === "dismiss") {
      const last = await kvGet<RateReport | null>("lastRating", null);
      if (last) await kvSet("lastRating", { ...last, issues: [], dismissed: true });
      return json({ ok: true });
    }
    if (b.action === "revise") {
      if (!b.instruction?.trim()) return bad("Tell the AI what you'd like to change.");
      return json(await reviseWithInstruction(await getBank(), await getSettings(), b.instruction));
    }
    if (b.action === "apply") {
      const { bank, applied } = applyFixes(await getBank(), b.fixes || [], b.skills);
      await saveBank(bank);
      // Drop applied issues from the stored report.
      const last = await kvGet<RateReport | null>("lastRating", null);
      if (last) {
        const done = new Set((b.fixes || []).map((f) => `${f.itemId}:${f.index}:${f.before}`));
        last.issues = last.issues.filter((i) => !i.fix || !done.has(`${i.fix.itemId}:${i.fix.index}:${i.fix.before}`));
        await kvSet("lastRating", last);
      }
      return json({ applied, bank });
    }
    const bank = await getBank();
    if (!bank.items.length) return bad("Import your resume first.");
    const report = await rateResume(bank, await getProfile(), await getSettings());
    await kvSet("lastRating", report);
    return json(report);
  } catch (e) {
    return bad(e instanceof Error ? e.message : String(e), 500);
  }
});
