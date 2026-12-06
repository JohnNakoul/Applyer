import fs from "node:fs";
import path from "node:path";
import { all, get, log, run } from "./db";
import { applyToJob } from "./apply/engine";
import { renderBrowser } from "./browser";
import { matchJob } from "./filters";
import { notify } from "./notify";
import { DATA_DIR, RESUME_DIR } from "./paths";
import { extractKeywords, scoreResume, type JdKeywords } from "./resume/ats";
import { renderPdf, resumeHtml, writeLatex } from "./resume/render";
import { mainResume, tailorResume } from "./resume/tailor";
import { browserDescription, fetchDescription } from "./sources/boards";
import { linkedInDescription } from "./sources/linkedin";
import { detectAts } from "./sources/util";
import { discoverJobs } from "./sources/index";
import { getBank, getProfile, getSettings, saveProfile } from "./store";
import type { Application, AtsReport, Company, Job, Profile, Settings, TailoredResume } from "./types";
import { tailorCoverLetter } from "./coverletter";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);

// ---------------- company limits ----------------

export function companyUsage(c: Pick<Company, "id" | "limit_count" | "limit_window_days">) {
  if (!c.limit_count) return null;
  const days = c.limit_window_days || 30;
  const row = get<{ n: number }>(
    `SELECT COUNT(*) AS n FROM applications WHERE company_id = ? AND (
       (status = 'applied' AND applied_at >= datetime('now', ?)) OR status IN ('queued','processing'))`,
    c.id,
    `-${days} days`,
  );
  const used = row?.n ?? 0;
  return { used, limit: c.limit_count, windowDays: days, remaining: Math.max(0, c.limit_count - used) };
}

// With auto-apply off, every application already waits for your OK, so no separate confirmation step.
const needsConfirmation = (c?: Company) => getSettings().apply.autoApply && !!c && (!!c.require_confirmation || !!c.limit_count);

export const appOutBase = (app: Pick<Application, "id" | "company_name" | "title">) =>
  path.join(RESUME_DIR, `app-${app.id}-${slug(app.company_name)}-${slug(app.title)}`);
const APP_URL = process.env.APPLYER_URL || "http://localhost:3000";

// ---------------- stages ----------------

export function matchNewJobs(s: Settings) {
  const companies = new Map(all<Company>("SELECT * FROM companies").map((c) => [c.id, c]));
  const jobs = all<Job>("SELECT * FROM jobs WHERE status = 'new'");
  let matched = 0;
  for (const j of jobs) {
    const r = matchJob(j, j.company_id ? companies.get(j.company_id) : undefined, s);
    run("UPDATE jobs SET status = ?, match_reason = ? WHERE id = ?", r.ok ? "matched" : "ignored", r.reason, j.id);
    if (r.ok) matched++;
  }
  if (jobs.length) log("info", `Matching: ${matched} of ${jobs.length} new postings match your preferences.`);
}

/** Create applications for matched jobs; companies with limits wait for your confirmation. */
export async function createApplications() {
  const jobs = all<Job & { c_id: number | null }>(
    `SELECT j.*, j.company_id AS c_id FROM jobs j LEFT JOIN applications a ON a.job_id = j.id WHERE j.status = 'matched' AND a.id IS NULL`,
  );
  for (const j of jobs) {
    const company = j.company_id ? get<Company>("SELECT * FROM companies WHERE id = ?", j.company_id) : undefined;
    const confirm = needsConfirmation(company);
    const r = run(
      "INSERT OR IGNORE INTO applications(job_id, company_id, company_name, title, url, status) VALUES(?,?,?,?,?,?)",
      j.id,
      j.company_id,
      j.company_name,
      j.title,
      j.url,
      confirm ? "awaiting_confirmation" : "queued",
    );
    if (confirm && company && r.changes) {
      const u = companyUsage(company);
      const usage = u
        ? `You have ${u.remaining} of ${u.limit} application(s) left at ${company.name} for the current ${u.windowDays}-day window.`
        : `${company.name} is set to ask before applying.`;
      await notify("confirm", `Confirm: ${j.title} at ${company.name}`, `Applyer found "${j.title}" (${j.location || "location n/a"}).\n${usage}\nApprove or decline it in Applyer.`, {
        link: j.url,
        applicationId: Number(r.lastInsertRowid),
      });
    }
  }
}

export async function processQueue(s: Settings, onlyId?: number) {
  const ids = onlyId
    ? [onlyId]
    : all<{ id: number }>("SELECT id FROM applications WHERE status = 'queued' ORDER BY created_at").map((r) => r.id);
  for (const id of ids) {
    const today = get<{ n: number }>("SELECT COUNT(*) AS n FROM applications WHERE status IN ('applied','dry_run') AND date(updated_at) = date('now')")?.n ?? 0;
    if (!onlyId && today >= s.apply.maxPerDay) {
      log("info", `Daily limit of ${s.apply.maxPerDay} applications reached; the rest stay queued.`);
      break;
    }
    if (!onlyId) {
      // LinkedIn has its own, lower daily cap.
      const app = get<{ url: string }>("SELECT url FROM applications WHERE id = ?", id);
      if (app && /linkedin\.com\/jobs/.test(app.url)) {
        const li = get<{ n: number }>("SELECT COUNT(*) AS n FROM applications WHERE status IN ('applied','dry_run') AND url LIKE '%linkedin.com/jobs%' AND date(updated_at) = date('now')")?.n ?? 0;
        if (li >= s.apply.linkedinMaxPerDay) continue;
      }
    }
    await processApplication(id);
    if (!onlyId) await sleep(s.apply.delaySeconds * 1000);
  }
}

// ---------------- one application ----------------

export async function buildResume(
  job: { title: string; company: string; description: string },
  s: Settings,
  profile: Profile,
  outBase: string,
): Promise<{ resume: TailoredResume; report: AtsReport | null; pdf: string; tex: string; keywords: JdKeywords | null }> {
  const bank = getBank();
  if (!bank.items.length && !bank.education.length) throw new Error("Import your resume first (Resume page).");
  const browser = await renderBrowser();
  const keywords = job.description ? await extractKeywords(job.description, job.title) : null;

  let best: { resume: TailoredResume; report: AtsReport | null; pdf: string } | null = null;
  let feedback: { missingKeywords: string[] } | undefined;
  const iterations = s.tailoring.enabled && job.description ? Math.max(1, s.tailoring.maxIterations) : 1;

  for (let i = 0; i < iterations; i++) {
    const draft = s.tailoring.enabled && job.description ? await tailorResume(bank, job, s.tailoring, feedback) : mainResume(bank, s.tailoring);
    const pdf = `${outBase}-v${i + 1}.pdf`;
    const { resume, pages } = await renderPdf(browser, draft, profile, pdf, s.tailoring.onePage);
    const report = keywords ? await scoreResume(pdf, keywords, profile, pages, s.tailoring.onePage) : null;
    if (!best || (report && best.report && report.score > best.report.score)) best = { resume, report, pdf };
    if (!report || report.score >= s.tailoring.minAtsScore) break;
    feedback = { missingKeywords: report.missing };
  }

  // Keep only the winning version, saved under a clean name.
  const finalPdf = `${outBase}.pdf`;
  fs.copyFileSync(best!.pdf, finalPdf);
  for (let i = 1; i <= iterations; i++) fs.rmSync(`${outBase}-v${i}.pdf`, { force: true });
  const tex = `${outBase}.tex`;
  writeLatex(best!.resume, profile, tex);
  return { resume: best!.resume, report: best!.report, pdf: finalPdf, tex, keywords };
}

export async function writeCoverLetter(job: Pick<Job, "title" | "company_name" | "description">, resume: TailoredResume, profile: Profile, keywords?: JdKeywords | null) {
  return tailorCoverLetter(job, resume, profile, getSettings(), keywords);
}

export async function coverLetterPdf(text: string, outBase: string) {
  const browser = await renderBrowser();
  const page = await browser.newPage();
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  await page.setContent(
    `<html><body style="font-family:'Times New Roman',serif;font-size:11.5pt;line-height:1.45">${esc(text)
      .split(/\n\s*\n/)
      .map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`)
      .join("")}</body></html>`,
  );
  const pdf = `${outBase}-cover-letter.pdf`;
  await page.pdf({ path: pdf, format: "Letter", margin: { top: "1in", bottom: "1in", left: "1in", right: "1in" } });
  await page.close();
  return pdf;
}

function rememberAnswers(profile: Profile, answers: { label: string; value: unknown; source: string; reusable?: boolean }[]) {
  let changed = false;
  for (const a of answers) {
    if (a.source !== "ai" || !a.reusable || typeof a.value === "boolean") continue;
    const q = a.label.trim();
    if (!q || profile.answers.some((x) => x.question.toLowerCase() === q.toLowerCase())) continue;
    profile.answers.push({ question: q, answer: Array.isArray(a.value) ? a.value.join(", ") : String(a.value), learned: true });
    changed = true;
  }
  if (changed) saveProfile(profile);
}

export async function processApplication(id: number) {
  const app = get<Application>("SELECT * FROM applications WHERE id = ?", id);
  if (!app) return;
  const job = get<Job>("SELECT * FROM jobs WHERE id = ?", app.job_id);
  if (!job) return;
  const s = getSettings();
  const profile = getProfile();
  run("UPDATE applications SET status = 'processing', attempts = attempts + 1, error = NULL, updated_at = datetime('now') WHERE id = ?", id);
  log("info", `Processing #${id}: ${app.title} at ${app.company_name}`);

  const set = (fields: Record<string, unknown>) => {
    const keys = Object.keys(fields);
    run(`UPDATE applications SET ${keys.map((k) => `${k} = ?`).join(", ")}, updated_at = datetime('now') WHERE id = ?`, ...keys.map((k) => fields[k]), id);
  };

  try {
    if (!profile.firstName || !profile.email) throw new Error("Fill in your name and email on the Profile page first.");

    if (!job.description) {
      const kind = detectAts(job.url);
      const d =
        kind === "linkedin"
          ? await linkedInDescription(job.url, s.apply.headless)
          : (await fetchDescription(job.url)) ?? (kind === "portal" || kind === "other" ? await browserDescription(job.url) : null);
      if (d) {
        job.description = d;
        run("UPDATE jobs SET description = ? WHERE id = ?", d, job.id);
      }
    }

    const outBase = appOutBase(app);
    const rel = (p: string) => path.relative(DATA_DIR, p).replace(/\\/g, "/");
    // An application you approved on the review screen keeps the exact resume you approved.
    const reuse = !!app.approved && !!app.resume_pdf && !!app.resume_json && fs.existsSync(path.join(DATA_DIR, app.resume_pdf));
    let built: { resume: TailoredResume; report: AtsReport | null; pdf: string };
    if (reuse) {
      built = { resume: JSON.parse(app.resume_json!), report: app.ats_report ? JSON.parse(app.ats_report) : null, pdf: path.join(DATA_DIR, app.resume_pdf!) };
    } else {
      const b = await buildResume({ title: job.title, company: job.company_name, description: job.description || "" }, s, profile, outBase);
      built = b;
      set({
        resume_pdf: rel(b.pdf),
        resume_tex: rel(b.tex),
        resume_json: JSON.stringify(b.resume),
        ats_score: b.report?.score ?? null,
        ats_report: b.report ? JSON.stringify(b.report) : null,
      });
      if (b.report && b.report.score < s.tailoring.minAtsScore)
        log("warn", `#${id}: best ATS score ${b.report.score} is below your target ${s.tailoring.minAtsScore} (missing: ${b.report.missing.slice(0, 8).join(", ")}).`);
    }

    let clText = app.cover_letter;
    if (!clText && s.apply.coverLetter !== "never") {
      const kw = built.report ? { hard: [...built.report.matched, ...built.report.missing], soft: [], title: [] } : null;
      clText = await writeCoverLetter(job, built.resume, profile, kw).catch(() => null);
      if (clText) set({ cover_letter: clText });
    }

    // Auto-apply off: stop here and ask for approval ("about to apply with this resume").
    if (!s.apply.autoApply && !app.approved) {
      set({ status: "awaiting_review", error: null });
      const score = built.report ? ` (ATS score ${built.report.score})` : "";
      await notify(
        "review",
        `Ready to send: ${app.title} at ${app.company_name}`,
        `Applyer is about to apply to ${app.title} at ${app.company_name} with the attached resume${score}.\nApprove it, skip it, or edit the resume and cover letter first.`,
        { link: `${APP_URL}/review/${id}`, applicationId: id, attachments: [{ filename: `${slug(profile.firstName + "-" + profile.lastName)}-resume.pdf`, path: built.pdf }] },
      );
      log("info", `#${id}: waiting for your OK.`);
      return;
    }

    const clPdf = clText ? await coverLetterPdf(clText, outBase).catch(() => null) : null;
    const cl = clText ? { text: clText, pdf: clPdf ?? undefined } : null;
    const company = app.company_id ? get<Company>("SELECT * FROM companies WHERE id = ?", app.company_id) : undefined;

    const result = await applyToJob(
      app.url,
      {
        profile,
        resume: built.resume,
        job: { title: job.title, company: job.company_name, location: job.location || "", description: job.description || "" },
        resumePath: built.pdf,
        coverLetterPath: cl?.pdf,
        coverLetterText: cl?.text,
        coverLetterAlways: s.apply.coverLetter === "always",
      },
      s,
      id,
      { greenhouseBoard: company?.ats === "greenhouse" ? company.board ?? undefined : undefined },
    );

    rememberAnswers(profile, result.answers);
    set({
      status: result.status,
      error: result.reason ?? null,
      screenshot: result.screenshot ?? null,
      answers: JSON.stringify(result.answers.map((a) => ({ question: a.label, answer: a.value, source: a.source }))),
      ...(result.status === "applied" ? { applied_at: new Date().toISOString().replace("T", " ").slice(0, 19) } : {}),
    });

    if (result.status === "applied") {
      log("info", `#${id}: applied to ${app.title} at ${app.company_name}.`);
      await notify("applied", `Applied: ${app.title} at ${app.company_name}`, `Submitted with ATS score ${built.report?.score ?? "n/a"}.`, { link: app.url, applicationId: id });
    } else if (result.status === "manual_required") {
      log("warn", `#${id}: needs you: ${result.reason}`);
      await notify("manual", `Apply manually: ${app.title} at ${app.company_name}`, `${result.reason}\nYour tailored resume is saved in Applyer.`, { link: app.url, applicationId: id });
    } else if (result.status === "failed") {
      log("error", `#${id}: failed: ${result.reason}`);
      await notify("failed", `Failed: ${app.title} at ${app.company_name}`, result.reason || "Unknown error", { link: app.url, applicationId: id });
    } else {
      log("info", `#${id}: dry run complete (not submitted).`);
    }
  } catch (e) {
    const msg = String(e instanceof Error ? e.message : e).slice(0, 500);
    set({ status: "failed", error: msg });
    log("error", `#${id}: ${msg}`);
    await notify("failed", `Failed: ${app.title} at ${app.company_name}`, msg, { link: app.url, applicationId: id });
  }
}

// ---------------- full cycle ----------------

let running = false;
export async function runCycle() {
  if (running) return;
  running = true;
  const s = getSettings();
  try {
    log("info", "Cycle started.");
    await discoverJobs(s);
    matchNewJobs(s);
    await createApplications();
    await processQueue(s);
    log("info", "Cycle finished.");
  } catch (e) {
    log("error", `Cycle error: ${e}`);
  } finally {
    running = false;
  }
}

export { resumeHtml };
