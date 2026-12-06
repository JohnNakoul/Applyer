import path from "node:path";
import { bad, body, json } from "@/lib/api";
import { renderBrowser } from "@/lib/browser";
import { DATA_DIR, RESUME_DIR } from "@/lib/paths";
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
export async function POST(req: Request) {
  const b = await body<Req>(req);
  try {
    if (b.action === "bullets") {
      if (!b.description?.trim()) return bad("Describe what you did first.");
      return json(await draftBullets({ ...b, targetRoles: getSettings().search.roleKeywords }));
    }
    if (b.action === "skills") return json({ skills: await suggestSkills(b.items, b.extra) });

    // save: replace the main-resume items, keep any extra bank items, render PDF + Jake's-template LaTeX.
    const cur = getBank();
    const bank: ResumeBank = {
      ...b.bank,
      items: [...b.bank.items.map((i) => ({ ...i, onMainResume: true })), ...cur.items.filter((i) => !i.onMainResume && !b.bank.items.some((x) => x.id === i.id))],
      source: { filename: "Built with Applyer", format: "builder", importedAt: new Date().toISOString() },
    };
    saveBank(bank);
    const profile = getProfile();
    if (bank.education.length) {
      profile.education = bank.education;
      saveProfile(profile);
    }
    const base = path.join(RESUME_DIR, `my-resume-${Date.now()}`);
    const s = getSettings();
    const { resume, pages } = await renderPdf(await renderBrowser(), mainResume(bank, s.tailoring), profile, `${base}.pdf`, false);
    writeLatex(resume, profile, `${base}.tex`);
    const rel = (p: string) => path.relative(DATA_DIR, p).replace(/\\/g, "/");
    return json({ pdf: rel(`${base}.pdf`), tex: rel(`${base}.tex`), pages });
  } catch (e) {
    return bad(e instanceof Error ? e.message : String(e), 500);
  }
}
