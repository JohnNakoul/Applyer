import fs from "node:fs";
import path from "node:path";
import { decideAnswers, type PreparedAnswer } from "./apply/answers";
import { applyToJob, previewQuestions } from "./apply/engine";
import { renderBrowser } from "./browser";
import { tailorCoverLetter } from "./coverletter";
import { all, get, log, readFile, run, saveFile, uid } from "./db";
import { matchJob } from "./filters";
import { notify } from "./notify";
import { mimeOf, relPath, RESUME_DIR, WORK_DIR } from "./paths";
import { extractKeywords, scoreResume, type JdKeywords } from "./resume/ats";
import { fontFaceCss } from "./resume/fonts";
import { renderPdf, resumeHtml, writeLatex } from "./resume/render";
import { documentName } from "./resume/filename";
import { mainResume, tailorResume } from "./resume/tailor";
import { browserDescription, fetchDescription } from "./sources/boards";
import { discoverJobs } from "./sources/index";
import { addNewCatalogCompanies, weeklySummary } from "./weekly";
import { detectAts } from "./sources/util";
import { getBank, getProfile, getSettings, saveProfile } from "./store";
import type { Application, AtsReport, Company, Job, Profile, Settings, TailoredResume } from "./types";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
export const APP_URL = process.env.APPLYER_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

/** Copy a finished local file into the database; returns its stored path. */
export async function storeFile(abs: string): Promise<string> {
  const rel = relPath(abs);
  await saveFile(rel, fs.readFileSync(abs), mimeOf(abs));
  return rel;
}
/** Get a stored file onto local disk (for uploading it into a form). */
export async function materialize(rel: string): Promise<string | null> {
  const abs = path.join(WORK_DIR, rel);
  if (fs.existsSync(abs)) return abs;
  const f = await readFile(rel);
  if (!f) return null;
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, f.data);
  return abs;
}

// ---------------- company limits ----------------

export async function companyUsage(c: Pick<Company, "id" | "limit_count" | "limit_window_days">) {
  if (!c.limit_count) return null;
  const days = c.limit_window_days || 30;
  const row = await get<{ n: number }>(
    `SELECT COUNT(*) AS n FROM applications WHERE user_id = ? AND company_id = ? AND (
       (status = 'applied' AND applied_at >= now() - make_interval(days => ?)) OR status IN ('queued','processing'))`,
    uid(),
    c.id,
    days,
  );
  const used = row?.n ?? 0;
  return { used, limit: c.limit_count, windowDays: days, remaining: Math.max(0, c.limit_count - used) };
}

export const appOutBase = (app: Pick<Application, "id" | "company_name" | "title">) => path.join(RESUME_DIR, `u${uid()}-app-${app.id}-${slug(app.company_name)}-${slug(app.title)}`);

// ---------------- stages ----------------

/** Your view of a job: the shared posting plus your status for it. */
export type UserJob = Job & { company_id: number | null; status: string; match_reason: string | null };

export async function matchNewJobs(s: Settings) {
  const companies = new Map((await all<Company>("SELECT * FROM companies WHERE user_id = ?", uid())).map((c) => [c.id, c]));
  const jobs = await all<UserJob>(
    "SELECT j.*, uj.company_id, uj.status, uj.match_reason FROM user_jobs uj JOIN jobs j ON j.id = uj.job_id WHERE uj.user_id = ? AND uj.status = 'new'",
    uid(),
  );
  let matched = 0;
  for (const j of jobs) {
    const r = matchJob(j, j.company_id ? companies.get(j.company_id) : undefined, s);
    await run("UPDATE user_jobs SET status = ?, match_reason = ? WHERE user_id = ? AND job_id = ?", r.ok ? "matched" : "ignored", r.reason, uid(), j.id);
    if (r.ok) matched++;
  }
  if (jobs.length) await log("info", `Matching: ${matched} of ${jobs.length} new postings match your preferences.`);
}

/** Create applications for matched jobs; companies with limits wait for your confirmation. */
export async function createApplications(s: Settings) {
  const jobs = await all<UserJob>(
    `SELECT j.*, uj.company_id, uj.status, uj.match_reason FROM user_jobs uj JOIN jobs j ON j.id = uj.job_id
     LEFT JOIN applications a ON a.user_id = uj.user_id AND a.job_id = uj.job_id
     WHERE uj.user_id = ? AND uj.status = 'matched' AND a.id IS NULL`,
    uid(),
  );
  for (const j of jobs) {
    const company = j.company_id ? await get<Company>("SELECT * FROM companies WHERE id = ? AND user_id = ?", j.company_id, uid()) : undefined;
    // With auto-apply off every application already waits for your OK, so no separate confirmation.
    const confirm = s.apply.autoApply && !!company && (!!company.require_confirmation || !!company.limit_count);
    const r = await run(
      `INSERT INTO applications(user_id, job_id, company_id, company_name, title, url, status) VALUES(?,?,?,?,?,?,?)
       ON CONFLICT (user_id, job_id) DO NOTHING RETURNING id`,
      uid(),
      j.id,
      j.company_id,
      j.company_name,
      j.title,
      j.url,
      confirm ? "awaiting_confirmation" : "queued",
    );
    const appId = r.rows[0]?.id as number | undefined;
    if (confirm && company && appId) {
      const u = await companyUsage(company);
      const usage = u ? `You have ${u.remaining} of ${u.limit} application(s) left at ${company.name} for the current ${u.windowDays}-day window.` : `${company.name} is set to ask before applying.`;
      await notify("confirm", `Confirm: ${j.title} at ${company.name}`, `Applyer found "${j.title}" (${j.location || "location n/a"}).\n${usage}\nApprove or skip it in Applyer.`, {
        link: `${APP_URL}/actions`,
        applicationId: appId,
      });
    }
  }
}

/** Work through queued applications. `deadline` (ms timestamp) stops early so a worker run can end on time. */
export async function processQueue(s: Settings, opts: { onlyId?: number; deadline?: number } = {}) {
  const ids = opts.onlyId
    ? [opts.onlyId]
    : (await all<{ id: number }>("SELECT id FROM applications WHERE user_id = ? AND status = 'queued' ORDER BY created_at", uid())).map((r) => r.id);
  for (const id of ids) {
    if (opts.deadline && Date.now() > opts.deadline) break;
    if (!opts.onlyId) {
      const today = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM applications WHERE user_id = ? AND status IN ('applied','dry_run') AND updated_at::date = current_date", uid()))?.n ?? 0;
      if (today >= s.apply.maxPerDay) {
        await log("info", `Daily limit of ${s.apply.maxPerDay} applications reached; the rest stay queued.`);
        break;
      }
    }
    await processApplication(id);
    if (!opts.onlyId) await sleep(s.apply.delaySeconds * 1000);
  }
}

// ---------------- one application ----------------

export async function buildResume(
  job: { title: string; company: string; description: string },
  s: Settings,
  profile: Profile,
  outBase: string,
): Promise<{ resume: TailoredResume; report: AtsReport | null; pdf: string; tex: string; keywords: JdKeywords | null }> {
  const bank = await getBank();
  if (!bank.items.length && !bank.education.length) throw new Error("Add your resume first (Resume page).");
  const browser = await renderBrowser();
  const keywords = job.description ? await extractKeywords(job.description, job.title) : null;

  let best: { resume: TailoredResume; report: AtsReport | null; pdf: string } | null = null;
  let feedback: { missingKeywords: string[] } | undefined;
  const iterations = s.tailoring.enabled && job.description ? Math.max(1, s.tailoring.maxIterations) : 1;

  for (let i = 0; i < iterations; i++) {
    const draft = s.tailoring.enabled && job.description ? await tailorResume(bank, job, s.tailoring, feedback) : mainResume(bank, s.tailoring);
    const pdf = `${outBase}-v${i + 1}.pdf`;
    const { resume, pages } = await renderPdf(browser, draft, profile, pdf, s.tailoring.onePage, s.resumeTemplate);
    const report = keywords ? await scoreResume(pdf, keywords, profile, pages, s.tailoring.onePage) : null;
    if (!best || (report && best.report && report.score > best.report.score)) best = { resume, report, pdf };
    if (!report || report.score >= s.tailoring.minAtsScore) break;
    feedback = { missingKeywords: report.missing };
  }

  // Keep only the winning version under a clean name, and store it.
  const finalPdf = `${outBase}.pdf`;
  fs.copyFileSync(best!.pdf, finalPdf);
  for (let i = 1; i <= iterations; i++) fs.rmSync(`${outBase}-v${i}.pdf`, { force: true });
  const tex = `${outBase}.tex`;
  writeLatex(best!.resume, profile, tex);
  await storeFile(finalPdf);
  await storeFile(tex);
  return { resume: best!.resume, report: best!.report, pdf: finalPdf, tex, keywords };
}

export async function writeCoverLetter(job: Pick<Job, "title" | "company_name" | "description">, resume: TailoredResume, profile: Profile, keywords?: JdKeywords | null) {
  return tailorCoverLetter(job, resume, profile, await getSettings(), keywords);
}

export async function coverLetterPdf(text: string, outBase: string) {
  const browser = await renderBrowser();
  const page = await browser.newPage();
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  await page.setContent(
    `${fontFaceCss()}<html><body style="font-family:'Times New Roman',serif;font-size:11.5pt;line-height:1.45">${esc(text)
      .split(/\n\s*\n/)
      .map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`)
      .join("")}</body></html>`,
  );
  const pdf = `${outBase}-cover-letter.pdf`;
  await page.pdf({ path: pdf, format: "Letter", margin: { top: "1in", bottom: "1in", left: "1in", right: "1in" } });
  await page.close();
  return pdf;
}

export async function rememberAnswers(answers: { label: string; value: unknown; source: string; reusable?: boolean }[]) {
  const profile = await getProfile();
  let changed = false;
  for (const a of answers) {
    if (a.source !== "ai" || !a.reusable || typeof a.value === "boolean") continue;
    const q = a.label.trim();
    if (!q || profile.answers.some((x) => x.question.toLowerCase() === q.toLowerCase())) continue;
    profile.answers.push({ question: q, answer: Array.isArray(a.value) ? a.value.join(", ") : String(a.value), learned: true });
    changed = true;
  }
  if (changed) await saveProfile(profile);
}

async function setApp(id: number, fields: Record<string, unknown>) {
  const keys = Object.keys(fields);
  await run(`UPDATE applications SET ${keys.map((k) => `${k} = ?`).join(", ")}, updated_at = now() WHERE id = ? AND user_id = ?`, ...keys.map((k) => fields[k]), id, uid());
}

/** Sites the server can't apply to (they need your signed-in browser): finished by the Chrome extension or by you. */
const needsSignedInBrowser = (url: string) => {
  const k = detectAts(url);
  // Workday shows automated browsers a Cloudflare security check, and needs an account per company anyway.
  return k === "linkedin" || k === "portal" || k === "workday";
};

/** The answers you approved/edited on the review page (read fresh: you may have edited them after this run started). */
async function freshPrepared(id: number): Promise<PreparedAnswer[] | null> {
  const r = await get<{ prepared_answers: string | null }>("SELECT prepared_answers FROM applications WHERE id = ? AND user_id = ?", id, uid());
  return r?.prepared_answers ? (JSON.parse(r.prepared_answers) as PreparedAnswer[]) : null;
}

export async function processApplication(id: number) {
  const app = await get<Application>("SELECT * FROM applications WHERE id = ? AND user_id = ?", id, uid());
  if (!app) return;
  const job = await get<Job>("SELECT * FROM jobs WHERE id = ?", app.job_id);
  if (!job) return;
  const s = await getSettings();
  const profile = await getProfile();
  await run("UPDATE applications SET status = 'processing', attempts = attempts + 1, error = NULL, updated_at = now() WHERE id = ?", id);
  await log("info", `Working on #${id}: ${app.title} at ${app.company_name}`);
  const set = (f: Record<string, unknown>) => setApp(id, f);

  try {
    if (!profile.firstName || !profile.email) throw new Error("Fill in your name and email on the Profile page first.");

    if (!job.description) {
      const kind = detectAts(job.url);
      const d = (await fetchDescription(job.url)) ?? (kind === "portal" || kind === "other" ? await browserDescription(job.url) : null);
      if (d) {
        job.description = d;
        await run("UPDATE jobs SET description = ? WHERE id = ?", d, job.id);
      }
    }

    const outBase = appOutBase(app);
    // An application you approved on the review screen keeps the exact resume you approved.
    const approvedPdf = app.approved && app.resume_pdf && app.resume_json ? await materialize(app.resume_pdf) : null;
    let built: { resume: TailoredResume; report: AtsReport | null; pdf: string };
    if (approvedPdf) {
      built = { resume: JSON.parse(app.resume_json!), report: app.ats_report ? JSON.parse(app.ats_report) : null, pdf: approvedPdf };
    } else {
      const b = await buildResume({ title: job.title, company: job.company_name, description: job.description || "" }, s, profile, outBase);
      built = b;
      await set({
        resume_pdf: relPath(b.pdf),
        resume_tex: relPath(b.tex),
        resume_json: JSON.stringify(b.resume),
        ats_score: b.report?.score ?? null,
        ats_report: b.report ? JSON.stringify(b.report) : null,
      });
      // Even the best rewording scores too low: the job asks for things your resume doesn't have.
      // Don't spend an application on it; ask you instead (apply anyway, or skip).
      if (b.report && b.report.score < s.tailoring.minAtsScore) {
        const why = `ATS score ${b.report.score} is below your target of ${s.tailoring.minAtsScore}, even after rewording. Missing: ${b.report.missing.slice(0, 8).join(", ")}. Apply anyway, or skip it.`;
        await set({ status: "awaiting_review", error: why });
        await log("warn", `#${id}: ATS score ${b.report.score} is below your target ${s.tailoring.minAtsScore}; waiting for you.`);
        await notify("review", `Low match: ${app.title} at ${app.company_name}`, why, { link: `${APP_URL}/review/${id}`, applicationId: id });
        return;
      }
    }

    let clText = app.cover_letter;
    if (!clText && s.apply.coverLetter !== "never") {
      const kw = built.report ? { hard: [...built.report.matched, ...built.report.missing], soft: [], title: [] } : null;
      clText = await writeCoverLetter(job, built.resume, profile, kw).catch(() => null);
      if (clText) await set({ cover_letter: clText });
    }

    const company = app.company_id ? await get<Company>("SELECT * FROM companies WHERE id = ? AND user_id = ?", app.company_id, uid()) : undefined;
    const greenhouseBoard = company?.ats === "greenhouse" ? company.board ?? undefined : undefined;
    const jobInfo = { title: job.title, company: job.company_name, location: job.location || "", description: job.description || "" };

    // Auto-apply off: stop here and ask for approval ("about to apply with this resume").
    if (!s.apply.autoApply && !app.approved) {
      // Answer the form's open questions now, so you can read and edit them on the review page before anything is sent.
      if (!app.prepared_answers) {
        const questions = await previewQuestions(app.url, s, { greenhouseBoard }).catch(() => []);
        if (questions.length) {
          const drafted = await decideAnswers(questions, { profile, resume: built.resume, job: jobInfo, resumePath: built.pdf, coverLetterText: clText ?? undefined }).catch(() => []);
          const prepared = questions.map((q) => ({ question: q.label, answer: String(drafted.find((d) => d.key === q.key)?.value ?? "") }));
          await set({ prepared_answers: JSON.stringify(prepared) });
        }
      }
      await set({ status: "awaiting_review", error: null });
      const score = built.report ? ` (ATS score ${built.report.score})` : "";
      await notify(
        "review",
        `Ready to send: ${app.title} at ${app.company_name}`,
        `Applyer is about to apply to ${app.title} at ${app.company_name} with the attached resume${score}.\nApprove it, skip it, or edit the resume and cover letter first.`,
        { link: `${APP_URL}/review/${id}`, applicationId: id, attachments: [{ filename: await documentName("resume"), path: built.pdf }] },
      );
      await log("info", `#${id}: waiting for your OK.`);
      return;
    }

    // Sign-in sites: everything is tailored; the Chrome extension (or you) submits it.
    if (needsSignedInBrowser(app.url)) {
      if (clText) {
        const pdf = await coverLetterPdf(clText, outBase).catch(() => null);
        if (pdf) await storeFile(pdf);
      }
      await set({ status: "manual_required", error: "This site only works from your own browser (sign-in or security check). The Applyer Chrome extension applies to it for you; or open the link and submit." });
      await notify("manual", `Ready for the extension: ${app.title} at ${app.company_name}`, "Your tailored resume is ready. Open the Applyer extension to apply, or apply yourself.", { link: app.url, applicationId: id });
      return;
    }

    const clPdf = clText ? await coverLetterPdf(clText, outBase).catch(() => null) : null;
    // Upload under your own file name ("John_Nakoul_CV.pdf"), not the internal one.
    const asUploaded = async (file: string | null, kind: "resume" | "cover") => {
      if (!file) return null;
      const dir = path.join(WORK_DIR, "upload", `u${uid()}-${id}`);
      fs.mkdirSync(dir, { recursive: true });
      const named = path.join(dir, await documentName(kind));
      fs.copyFileSync(file, named);
      return named;
    };
    const resumeUpload = (await asUploaded(built.pdf, "resume")) ?? built.pdf;
    const coverUpload = await asUploaded(clPdf, "cover");

    const result = await applyToJob(
      app.url,
      {
        profile,
        resume: built.resume,
        job: { title: job.title, company: job.company_name, location: job.location || "", description: job.description || "" },
        resumePath: resumeUpload,
        coverLetterPath: coverUpload ?? undefined,
        coverLetterText: clText ?? undefined,
        coverLetterAlways: s.apply.coverLetter === "always",
        prepared: (await freshPrepared(id)) ?? undefined,
      },
      s,
      id,
      { greenhouseBoard },
    );

    await rememberAnswers(result.answers);
    let screenshot: string | null = null;
    if (result.screenshot) {
      const abs = path.join(WORK_DIR, result.screenshot);
      if (fs.existsSync(abs)) screenshot = await storeFile(abs);
    }
    await set({
      status: result.status,
      error: result.reason ?? null,
      screenshot,
      answers: JSON.stringify(result.answers.map((a) => ({ question: a.label, answer: a.value, source: a.source }))),
      ...(result.status === "applied" ? { applied_at: new Date().toISOString() } : {}),
    });

    if (result.status === "applied") {
      await log("info", `#${id}: applied to ${app.title} at ${app.company_name}.`);
      await notify("applied", `Applied: ${app.title} at ${app.company_name}`, `Submitted with ATS score ${built.report?.score ?? "n/a"}.`, { link: app.url, applicationId: id });
    } else if (result.status === "manual_required") {
      await log("warn", `#${id}: needs you: ${result.reason}`);
      await notify("manual", `Finish this one: ${app.title} at ${app.company_name}`, `${result.reason}\nYour tailored resume is ready in Applyer.`, { link: app.url, applicationId: id });
    } else if (result.status === "failed") {
      await log("error", `#${id}: didn't work: ${result.reason}`);
      await notify("failed", `Didn't work: ${app.title} at ${app.company_name}`, result.reason || "Unknown error", { link: app.url, applicationId: id });
    } else {
      await log("info", `#${id}: practice run complete (not submitted).`);
    }
  } catch (e) {
    const msg = String(e instanceof Error ? e.message : e).slice(0, 500);
    await set({ status: "failed", error: msg });
    await log("error", `#${id}: ${msg}`);
    await notify("failed", `Didn't work: ${app.title} at ${app.company_name}`, msg, { link: app.url, applicationId: id });
  }
}

// ---------------- full cycle (for the current user) ----------------

export async function runCycle(opts: { deadline?: number } = {}) {
  const s = await getSettings();
  try {
    await log("info", "Run started.");
    await addNewCatalogCompanies().catch(() => {});
    await discoverJobs(s);
    await matchNewJobs(s);
    await createApplications(s);
    await processQueue(s, { deadline: opts.deadline });
    await weeklySummary().catch(() => {});
    await log("info", "Run finished.");
  } catch (e) {
    await log("error", `Run error: ${e}`);
  }
}

export { resumeHtml };
