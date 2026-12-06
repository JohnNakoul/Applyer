import path from "node:path";
import { bad, body, dynamic, json } from "@/lib/api";
import { renderBrowser } from "@/lib/browser";
import { get, run } from "@/lib/db";
import { DATA_DIR } from "@/lib/paths";
import { appOutBase, writeCoverLetter } from "@/lib/pipeline";
import { scoreResume } from "@/lib/resume/ats";
import { renderPdf, writeLatex } from "@/lib/resume/render";
import { getProfile, getSettings } from "@/lib/store";
import type { Application, AtsReport, Job, TailoredResume } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  await dynamic();
  const id = Number((await params).id);
  const a = get<Application & { description: string | null; location: string | null }>(
    "SELECT a.*, j.description, j.location FROM applications a LEFT JOIN jobs j ON j.id = a.job_id WHERE a.id = ?",
    id,
  );
  if (!a) return bad("Not found", 404);
  return json({
    ...a,
    resume_json: a.resume_json ? JSON.parse(a.resume_json) : null,
    ats_report: a.ats_report ? JSON.parse(a.ats_report) : null,
    answers: a.answers ? JSON.parse(a.answers) : [],
  });
}

type Action =
  | { action: "approve" | "decline" | "retry" | "mark_applied" | "delete" | "regenerate_cover" }
  | { action: "update_review"; resume?: TailoredResume; coverLetter?: string };

export async function POST(req: Request, { params }: Ctx) {
  const id = Number((await params).id);
  const b = await body<Action>(req);
  const app = get<Application>("SELECT * FROM applications WHERE id = ?", id);
  if (!app) return bad("Not found", 404);
  const enqueue = () => run("INSERT INTO commands(type, payload) VALUES('process_application', ?)", JSON.stringify({ id }));

  switch (b.action) {
    case "approve":
      // From the review screen this also locks in the resume you saw.
      run(
        "UPDATE applications SET status = 'queued', approved = CASE WHEN status = 'awaiting_review' THEN 1 ELSE approved END, updated_at = datetime('now') WHERE id = ?",
        id,
      );
      enqueue();
      break;
    case "retry":
      run("UPDATE applications SET status = 'queued', updated_at = datetime('now') WHERE id = ?", id);
      enqueue();
      break;
    case "decline":
      run("UPDATE applications SET status = 'declined', updated_at = datetime('now') WHERE id = ?", id);
      break;
    case "mark_applied":
      run("UPDATE applications SET status = 'applied', applied_at = datetime('now'), error = NULL, updated_at = datetime('now') WHERE id = ?", id);
      break;
    case "delete":
      run("DELETE FROM applications WHERE id = ?", id);
      break;
    case "regenerate_cover": {
      const job = get<Job>("SELECT * FROM jobs WHERE id = ?", app.job_id);
      if (!job || !app.resume_json) return bad("Nothing to write a cover letter from yet.");
      try {
        const prev = app.ats_report ? (JSON.parse(app.ats_report) as AtsReport) : null;
        const kw = prev ? { hard: [...prev.matched, ...prev.missing], soft: [], title: [] } : null;
        const text = await writeCoverLetter(job, JSON.parse(app.resume_json), getProfile(), kw);
        run("UPDATE applications SET cover_letter = ?, updated_at = datetime('now') WHERE id = ?", text, id);
        return json({ ok: true, coverLetter: text });
      } catch (e) {
        return bad(e instanceof Error ? e.message : String(e), 500);
      }
    }
    case "update_review": {
      if (b.coverLetter !== undefined) run("UPDATE applications SET cover_letter = ?, updated_at = datetime('now') WHERE id = ?", b.coverLetter, id);
      if (b.resume) {
        // Re-render your edited resume and re-score it against the same job keywords (no AI call needed).
        const s = getSettings();
        const profile = getProfile();
        const base = appOutBase(app);
        const pdf = `${base}.pdf`;
        const { resume, pages } = await renderPdf(await renderBrowser(), b.resume, profile, pdf, s.tailoring.onePage);
        writeLatex(resume, profile, `${base}.tex`);
        const prev = app.ats_report ? (JSON.parse(app.ats_report) as AtsReport) : null;
        const report = prev ? await scoreResume(pdf, { hard: [...prev.matched, ...prev.missing], soft: [], title: [] }, profile, pages, s.tailoring.onePage) : null;
        const rel = (p: string) => path.relative(DATA_DIR, p).replace(/\\/g, "/");
        run(
          "UPDATE applications SET resume_json = ?, resume_pdf = ?, resume_tex = ?, ats_score = ?, ats_report = ?, updated_at = datetime('now') WHERE id = ?",
          JSON.stringify(resume), rel(pdf), rel(`${base}.tex`), report?.score ?? app.ats_score, report ? JSON.stringify(report) : app.ats_report, id,
        );
        return json({ ok: true, resume, report, pdf: rel(pdf) });
      }
      break;
    }
    default:
      return bad("Unknown action");
  }
  return json({ ok: true });
}
