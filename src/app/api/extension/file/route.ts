import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { bad, dynamic } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { get, readFile, uid } from "@/lib/db";
import { renderBrowser } from "@/lib/browser";
import { renderPdf } from "@/lib/resume/render";
import { mainResume } from "@/lib/resume/tailor";
import { getBank, getProfile, getSettings } from "@/lib/store";

export const maxDuration = 60;

/**
 * The tailored resume (or cover letter) PDF for one application, for the extension to upload.
 * Without an application ("Fill this page"), your main resume, drawn with your template.
 */
export const GET = withUser(async (req) => {
  await dynamic();
  const u = new URL(req.url);
  const id = Number(u.searchParams.get("app"));
  const kind = u.searchParams.get("kind") === "cover" ? "cover" : "resume";
  if (!id) {
    if (kind === "cover") return bad("No cover letter for this page.", 404);
    const bank = await getBank();
    if (!bank.items.length && !bank.education.length) return bad("Add your resume in Applyer first.", 404);
    const s = await getSettings();
    const profile = await getProfile();
    const out = path.join(os.tmpdir(), `applyer-main-${uid()}-${Date.now()}.pdf`);
    try {
      await renderPdf(await renderBrowser(), mainResume(bank, s.tailoring), profile, out, s.tailoring.onePage, s.resumeTemplate);
      const name = `${[profile.firstName, profile.lastName].filter(Boolean).join("-") || "resume"}-Resume.pdf`.replace(/[^\w.-]+/g, "-");
      return new Response(new Uint8Array(fs.readFileSync(out)), { headers: { "content-type": "application/pdf", "x-filename": name } });
    } finally {
      fs.rmSync(out, { force: true });
    }
  }
  const app = await get<{ resume_pdf: string | null }>("SELECT resume_pdf FROM applications WHERE id = ? AND user_id = ?", id, uid());
  if (!app?.resume_pdf) return bad("Not found", 404);
  const rel = kind === "cover" ? app.resume_pdf.replace(/\.pdf$/, "-cover-letter.pdf") : app.resume_pdf;
  const f = await readFile(rel);
  if (!f) return bad("Not found", 404);
  return new Response(new Uint8Array(f.data), { headers: { "content-type": "application/pdf", "x-filename": path.basename(rel) } });
});
