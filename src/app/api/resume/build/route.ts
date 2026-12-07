import path from "node:path";
import { bad, body, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { uid } from "@/lib/db";
import { storeFile } from "@/lib/pipeline";
import { renderBrowser } from "@/lib/browser";
import { relPath, RESUME_DIR } from "@/lib/paths";
import { draftBullets, suggestSkills } from "@/lib/resume/build";
import { renderPdf, writeLatex } from "@/lib/resume/render";
import { mainResume } from "@/lib/resume/tailor";
import { getBank, getProfile, getSettings, saveBank, saveProfile } from "@/lib/store";
import type { ResumeBank } from "@/lib/types";

type Req =
  | { action: "bullets"; kind: "experience" | "project"; title: string; organization?: string; description: string; technologies: string[] }
  | { action: "skills"; items: { title: string; technologies: string[]; bullets: string[] }[]; extra: string }
  | { action: "save"; bank: ResumeBank };

/** Resume builder for people starting from scratch. */
export const maxDuration = 300;

export const POST = withUser(async (req) => {
  const b = await body<Req>(req);
  try {
    if (b.action === "bullets") {
      if (!b.description?.trim()) return bad("Describe what you did first.");
      return json(await draftBullets({ ...b, targetRoles: (await getSettings()).search.roleKeywords }));
    }
    if (b.action === "skills") return json({ skills: await suggestSkills(b.items, b.extra) });

    // save: replace the main-resume items, keep any extra bank items, render PDF + Jake's-template LaTeX.
    const cur = await getBank();
    const bank: ResumeBank = {
      ...b.bank,
      items: [...b.bank.items.map((i) => ({ ...i, onMainResume: true })), ...cur.items.filter((i) => !i.onMainResume && !b.bank.items.some((x) => x.id === i.id))],
      source: { filename: "Built with Applyer", format: "builder", importedAt: new Date().toISOString() },
    };
    await saveBank(bank);
    const profile = await getProfile();
    if (bank.education.length) {
      profile.education = bank.education;
      await saveProfile(profile);
    }
    const base = path.join(RESUME_DIR, `u${uid()}-my-resume-${Date.now()}`);
    const s = await getSettings();
    const { resume, pages } = await renderPdf(await renderBrowser(), mainResume(bank, s.tailoring), profile, `${base}.pdf`, false, s.resumeTemplate);
    writeLatex(resume, profile, `${base}.tex`);
    await storeFile(`${base}.pdf`);
    await storeFile(`${base}.tex`);
    return json({ pdf: relPath(`${base}.pdf`), tex: relPath(`${base}.tex`), pages });
  } catch (e) {
    return bad(e instanceof Error ? e.message : String(e), 500);
  }
});
