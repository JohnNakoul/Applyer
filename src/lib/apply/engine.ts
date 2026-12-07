import path from "node:path";
import type { Page } from "playwright";
import { applyContext } from "../browser";
import { SCREENSHOT_DIR } from "../paths";
import { detectAts } from "../sources/util";
import type { Settings } from "../types";
import { decideAnswers, isOpenEnded, type Answer, type FillContext } from "./answers";
import type { Field } from "./scan";
import { fillField, missingRequired, scanFields } from "./fill";
import { CAPTCHA_JS, PAGE_TEXT_JS } from "./scan";

export type ApplyResult = {
  status: "applied" | "dry_run" | "manual_required" | "failed";
  reason?: string;
  screenshot?: string;
  answers: Answer[];
};

class NeedsHuman extends Error {}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const CONFIRM_RE =
  /thank(s| you) for (applying|your (application|interest))|application (has been |was )?(submitted|received)|we('|’)ve received your application|successfully (submitted|applied)|your application is (complete|in)/i;
const BOT_CHECK_RE = /^just a moment|security check|attention required|verify you are human|checking your browser|access denied/im;
const VERIFY_EMAIL_RE = /(verification|security) code|enter the code (we )?sent|check your email to (verify|confirm)/i;

async function shot(page: Page, appId: number, tag: string): Promise<string> {
  const file = `app-${appId}-${tag}-${Date.now()}.jpg`;
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, file), fullPage: true, type: "jpeg", quality: 60 }).catch(() => {});
  return `screenshots/${file}`;
}

async function hasCaptcha(page: Page) {
  return Boolean(await page.evaluate(CAPTCHA_JS).catch(() => false));
}

/** Scan, decide and fill every field on the current page. Two passes, since answers can reveal follow-up questions. */
export async function fillPage(page: Page, ctx: FillContext, all: Answer[], root?: string): Promise<string[]> {
  const errors: string[] = [];
  const done = new Set(all.map((a) => a.key));
  for (let pass = 0; pass < 2; pass++) {
    const fields = (await scanFields(page, root)).filter((f) => !done.has(f.key));
    if (!fields.length) break;
    // Upload files first: many ATS parse the resume and prefill fields.
    const answers = await decideAnswers(fields, ctx);
    answers.sort((a, b) => Number(fields.find((f) => f.key === b.key)?.kind === "file") - Number(fields.find((f) => f.key === a.key)?.kind === "file"));
    for (const a of answers) {
      const f = fields.find((x) => x.key === a.key)!;
      const err = await fillField(page, f, a);
      done.add(f.key);
      if (err) errors.push(`${f.label.slice(0, 80)}: ${err}`);
      else all.push(a);
    }
    for (const f of fields) done.add(f.key);
    await pause(600);
  }
  return errors;
}

async function clickSubmit(page: Page): Promise<boolean> {
  const candidates = [
    page.getByRole("button", { name: /^submit application$/i }),
    page.getByRole("button", { name: /submit (my )?application/i }),
    page.locator('button[type="submit"]:visible, input[type="submit"]:visible'),
    page.getByRole("button", { name: /^(submit|apply|send application)$/i }),
  ];
  for (const c of candidates) {
    if (await c.count()) {
      await c.last().scrollIntoViewIfNeeded().catch(() => {});
      await c.last().click();
      return true;
    }
  }
  return false;
}

async function waitForOutcome(page: Page, timeoutMs = 25000): Promise<"confirmed" | "captcha" | "verify_email" | "unknown"> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    await pause(1500);
    const text = String(await page.evaluate(PAGE_TEXT_JS).catch(() => ""));
    if (CONFIRM_RE.test(text) || /\/(confirmation|thank|success|submitted)/i.test(page.url())) return "confirmed";
    if (VERIFY_EMAIL_RE.test(text)) return "verify_email";
    if (await hasCaptcha(page)) return "captcha";
  }
  return "unknown";
}

/** Generic single-page application form (Greenhouse, Lever, Ashby all fit this shape). */
async function singlePageFlow(page: Page, ctx: FillContext, s: Settings, appId: number, answers: Answer[]): Promise<ApplyResult> {
  // Some boards show the description first with an "Apply" button.
  const applyBtn = page.getByRole("button", { name: /^apply( for this job| now)?$/i }).or(page.getByRole("link", { name: /^apply( for this job| now)?$/i }));
  const formVisible = await page.locator('input[type="file"], input[type="email"], form input[type="text"]').first().isVisible().catch(() => false);
  if (!formVisible && (await applyBtn.count())) {
    await applyBtn.first().click().catch(() => {});
    await page.waitForLoadState("domcontentloaded").catch(() => {});
    await pause(1500);
  }

  if (await hasCaptcha(page)) throw new NeedsHuman("A CAPTCHA appeared before the form could be filled.");

  const errors = await fillPage(page, ctx, answers);
  const missing = await missingRequired(page);
  if (missing.length) {
    throw new NeedsHuman(
      `Couldn't fill required field(s): ${missing.map((m) => `"${m.label.slice(0, 60)}"`).join(", ")}${errors.length ? `. Errors: ${errors.slice(0, 3).join("; ")}` : ""}`,
    );
  }

  if (s.apply.dryRun) {
    return { status: "dry_run", reason: "Dry run: form filled but not submitted.", screenshot: await shot(page, appId, "dryrun"), answers };
  }

  if (!(await clickSubmit(page))) throw new NeedsHuman("Couldn't find the submit button.");
  const outcome = await waitForOutcome(page);
  if (outcome === "confirmed") return { status: "applied", screenshot: await shot(page, appId, "confirmation"), answers };
  if (outcome === "captcha") throw new NeedsHuman("The site asked for a CAPTCHA on submit.");
  if (outcome === "verify_email") throw new NeedsHuman("The site sent a verification code to your email. Enter it to finish the application.");
  const stillMissing = await missingRequired(page).catch(() => []);
  throw new NeedsHuman(
    stillMissing.length
      ? `Submit was rejected; fields flagged: ${stillMissing.map((m) => m.label.slice(0, 50)).join(", ")}`
      : "Submitted, but no confirmation message was detected. Please check the page.",
  );
}

function normalizeApplyUrl(url: string): string {
  const ats = detectAts(url);
  try {
    const u = new URL(url);
    for (const k of [...u.searchParams.keys()]) if (/^utm_/i.test(k)) u.searchParams.delete(k);
    if (ats === "lever" && !/\/apply\/?$/.test(u.pathname)) u.pathname = u.pathname.replace(/\/$/, "") + "/apply";
    if (ats === "ashby" && !/\/application\/?$/.test(u.pathname) && u.host === "jobs.ashbyhq.com") u.pathname = u.pathname.replace(/\/$/, "") + "/application";
    return u.toString();
  } catch {
    return url;
  }
}

export async function applyToJob(
  url: string,
  ctx: FillContext,
  s: Settings,
  appId: number,
  opts: { greenhouseBoard?: string } = {},
): Promise<ApplyResult> {
  const ats = detectAts(url);
  const answers: Answer[] = [];
  if (ats === "other" && !s.apply.tryOtherSites) {
    return { status: "manual_required", reason: "This site doesn't have an auto-apply adapter yet. Your tailored resume is ready.", answers };
  }

  const context = await applyContext(s.apply.headless);
  const page = await context.newPage();
  try {
    let target = normalizeApplyUrl(url);
    // Company-site embeds of Greenhouse (…?gh_jid=123): go straight to the hosted form.
    const ghJid = new URL(target).searchParams.get("gh_jid");
    if (ats === "greenhouse" && ghJid && opts.greenhouseBoard && !target.includes("greenhouse.io"))
      target = `https://job-boards.greenhouse.io/${opts.greenhouseBoard}/jobs/${ghJid}`;

    await page.goto(target, { waitUntil: "domcontentloaded", timeout: 45000 });
    await pause(2500);
    const text = String(await page.evaluate(PAGE_TEXT_JS));
    // Bot checks (Cloudflare "Just a moment…", "Security Check"): never try to get past them; the extension uses your own browser.
    if (BOT_CHECK_RE.test(`${await page.title().catch(() => "")}
${text.slice(0, 400)}`))
      throw new NeedsHuman("This site blocks automated browsers with a security check. The Applyer Chrome extension can apply from your own browser, or open the link and apply.");
    if (/no longer (accepting|available|open)|job (is )?(closed|not found)|position has been filled|page (you are looking for )?(could not|cannot) be found/i.test(text))
      return { status: "failed", reason: "The posting is closed or no longer exists.", answers };

    if (ats === "workday") {
      const { workdayFlow } = await import("./workday");
      return await workdayFlow(page, ctx, s, appId, answers);
    }
    if (ats === "linkedin") throw new NeedsHuman("LinkedIn applications are sent from your browser with the Applyer Chrome extension.");
    if (ats === "portal" || ats === "other") {
      const { multiStepFlow } = await import("./multistep");
      return await multiStepFlow(page, ctx, s, appId, answers, { portal: ats === "portal" });
    }
    return await singlePageFlow(page, ctx, s, appId, answers);
  } catch (e) {
    const screenshot = await shot(page, appId, "stopped");
    if (e instanceof NeedsHuman) return { status: "manual_required", reason: e.message, screenshot, answers };
    return { status: "failed", reason: String(e).split("\n")[0].slice(0, 400), screenshot, answers };
  } finally {
    await page.close().catch(() => {});
  }
}

/**
 * Open an application form without touching it and return its open-ended questions, so they can be answered and
 * shown to you before you approve (Ask me first). Only single-page forms (Greenhouse, Lever, Ashby); others need an
 * account or several steps, and their questions are answered while applying. Best effort: returns [] on any problem.
 */
export async function previewQuestions(url: string, s: Settings, opts: { greenhouseBoard?: string } = {}): Promise<Field[]> {
  const ats = detectAts(url);
  if (!["greenhouse", "lever", "ashby"].includes(ats)) return [];
  const page = await (await applyContext(s.apply.headless)).newPage();
  try {
    let target = normalizeApplyUrl(url);
    const ghJid = new URL(target).searchParams.get("gh_jid");
    if (ats === "greenhouse" && ghJid && opts.greenhouseBoard && !target.includes("greenhouse.io")) target = `https://job-boards.greenhouse.io/${opts.greenhouseBoard}/jobs/${ghJid}`;
    await page.goto(target, { waitUntil: "domcontentloaded", timeout: 45000 });
    await pause(2500);
    const applyBtn = page.getByRole("button", { name: /^apply( for this job| now)?$/i }).or(page.getByRole("link", { name: /^apply( for this job| now)?$/i }));
    const formVisible = await page.locator('input[type="file"], input[type="email"], form input[type="text"]').first().isVisible().catch(() => false);
    if (!formVisible && (await applyBtn.count())) {
      await applyBtn.first().click().catch(() => {});
      await page.waitForLoadState("domcontentloaded").catch(() => {});
      await pause(1500);
    }
    return (await scanFields(page)).filter(isOpenEnded);
  } catch {
    return [];
  } finally {
    await page.close().catch(() => {});
  }
}

export { NeedsHuman, shot, hasCaptcha, pause, clickSubmit, waitForOutcome, CONFIRM_RE };
