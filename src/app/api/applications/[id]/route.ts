import { bad, body, dynamic, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { renderBrowser } from "@/lib/browser";
import { get, run, uid } from "@/lib/db";
import { wakeWorker } from "@/lib/dispatch";
import { relPath } from "@/lib/paths";
import { appOutBase, storeFile, writeCoverLetter } from "@/lib/pipeline";
import { scoreResume } from "@/lib/resume/ats";
import { renderPdf, writeLatex } from "@/lib/resume/render";
import { getProfile, getSettings } from "@/lib/store";
import type { Application, AtsReport, Job, TailoredResume } from "@/lib/types";

export const maxDuration = 300;
type Ctx = { params: Promise<{ id: string }> };

export const GET = withUser<Ctx>(async (_req, { params }) => {
  await dynamic();
  const id = Number((await params).id);
  const a = await get<Application & { description: string | null; location: string | null; source: string | null }>(
    "SELECT a.*, j.description, j.location, j.source FROM applications a LEFT JOIN jobs j ON j.id = a.job_id WHERE a.id = ? AND a.user_id = ?",
    id,
    uid(),
  );
  if (!a) return bad("Not found", 404);
  return json({
    ...a,
    resume_json: a.resume_json ? JSON.parse(a.resume_json) : null,
    ats_report: a.ats_report ? JSON.parse(a.ats_report) : null,
    answers: a.answers ? JSON.parse(a.answers) : [],
    prepared_answers: a.prepared_answers ? JSON.parse(a.prepared_answers) : [],
  });
});

type Action =
  | { action: "approve" | "decline" | "retry" | "mark_applied" | "delete" | "regenerate_cover" }
  | { action: "update_review"; resume?: TailoredResume; coverLetter?: string; preparedAnswers?: { question: string; answer: string }[] };

export const POST = withUser<Ctx>(async (req, { params }) => {
  const id = Number((await params).id);
  const b = await body<Action>(req);
  const app = await get<Application>("SELECT * FROM applications WHERE id = ? AND user_id = ?", id, uid());
  if (!app) return bad("Not found", 404);
  const enqueue = async () => {
    await run("INSERT INTO commands(user_id, type, payload) VALUES(?, 'process_application', ?)", uid(), JSON.stringify({ id }));
    await wakeWorker();
  };

  switch (b.action) {
    case "approve":
      // From the review screen this also locks in the resume you saw.
      await run("UPDATE applications SET status = 'queued', approved = CASE WHEN status = 'awaiting_review' THEN 1 ELSE approved END, updated_at = now() WHERE id = ?", id);
      await enqueue();
      break;
    case "retry":
      await run("UPDATE applications SET status = 'queued', updated_at = now() WHERE id = ?", id);
      await enqueue();
      break;
    case "decline":
      await run("UPDATE applications SET status = 'declined', updated_at = now() WHERE id = ?", id);
      break;
    case "mark_applied":
      await run("UPDATE applications SET status = 'applied', applied_at = now(), error = NULL, updated_at = now() WHERE id = ?", id);
      break;
    case "delete":
      await run("DELETE FROM applications WHERE id = ?", id);
      break;
    case "regenerate_cover": {
      const job = await get<Job>("SELECT * FROM jobs WHERE id = ?", app.job_id);
      if (!job || !app.resume_json) return bad("Nothing to write a cover letter from yet.");
      try {
        const prev = app.ats_report ? (JSON.parse(app.ats_report) as AtsReport) : null;
        const kw = prev ? { hard: [...prev.matched, ...prev.missing], soft: [], title: [] } : null;
        const text = await writeCoverLetter(job, JSON.parse(app.resume_json), await getProfile(), kw);
        await run("UPDATE applications SET cover_letter = ?, updated_at = now() WHERE id = ?", text, id);
        return json({ ok: true, coverLetter: text });
      } catch (e) {
        return bad(e instanceof Error ? e.message : String(e), 500);
      }
    }
    case "update_review": {
      if (b.coverLetter !== undefined) await run("UPDATE applications SET cover_letter = ?, updated_at = now() WHERE id = ?", b.coverLetter, id);
      if (b.preparedAnswers)
        await run(
          "UPDATE applications SET prepared_answers = ?, updated_at = now() WHERE id = ?",
          JSON.stringify(b.preparedAnswers.map((p) => ({ question: String(p.question).slice(0, 1000), answer: String(p.answer).slice(0, 5000) }))),
          id,
        );
      if (b.resume) {
        // Re-render your edited resume and re-score it against the same job keywords (no AI call needed).
        const s = await getSettings();
        const profile = await getProfile();
        const base = appOutBase(app);
        const pdf = `${base}.pdf`;
        const { resume, pages } = await renderPdf(await renderBrowser(), b.resume, profile, pdf, s.tailoring.onePage, s.resumeTemplate);
        writeLatex(resume, profile, `${base}.tex`);
        await storeFile(pdf);
        await storeFile(`${base}.tex`);
        const prev = app.ats_report ? (JSON.parse(app.ats_report) as AtsReport) : null;
        const report = prev ? await scoreResume(pdf, { hard: [...prev.matched, ...prev.missing], soft: [], title: [] }, profile, pages, s.tailoring.onePage) : null;
        await run(
          "UPDATE applications SET resume_json = ?, resume_pdf = ?, resume_tex = ?, ats_score = ?, ats_report = ?, updated_at = now() WHERE id = ?",
          JSON.stringify(resume),
          relPath(pdf),
          relPath(`${base}.tex`),
          report?.score ?? app.ats_score,
          report ? JSON.stringify(report) : app.ats_report,
          id,
        );
        return json({ ok: true, resume, report, pdf: relPath(pdf) });
      }
      break;
    }
    default:
      return bad("Unknown action");
  }
  return json({ ok: true });
});
