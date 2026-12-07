import type { Page } from "playwright";
import { PORTAL_HOSTS } from "../sources/util";
import type { Settings } from "../types";
import type { Answer, FillContext } from "./answers";
import { CONFIRM_RE, fillPage, hasCaptcha, NeedsHuman, pause, shot, waitForOutcome, type ApplyResult } from "./engine";
import { missingRequired, scanFields } from "./fill";
import { PAGE_TEXT_JS } from "./scan";

/**
 * Step-by-step engine for career sites without a dedicated adapter, including the big-tech
 * portals (Google, Amazon, Meta, Microsoft, Apple). Uses your signed-in browser profile.
 * Flow: click Apply → fill the page → Next → … → Submit. Anything unexpected goes to "Needs you".
 */

const APPLY_RE = /^(apply( now| for this job| to this job| for this position| online| manually)?|start (your )?application|i'?m interested|apply on company site|easy apply)/i;
// "Next", "Continue to step 2", "Save & Continue", "Next: Experience", "Next >"…
const NEXT_RE = /^(?!continue with)(next|continue|save (and|&) (continue|next)|review( (my |your )?application)?|proceed|go to next)/i;
const SUBMIT_RE = /^(submit( (my )?application)?|send application|finish|complete application|submit and finish)$/i;
const LOGIN_URL_RE = /accounts\.google\.com|\/signin|\/sign-in|\/login|\/auth\b|\/oauth|idmsa\.apple\.com|login\.microsoftonline|login\.live\.com|amazon\.com\/ap\/signin|facebook\.com\/login|metacareers\.com\/login/i;

function siteName(url: string) {
  const host = new URL(url).host.replace(/^www\./, "");
  const key = Object.keys(PORTAL_HOSTS).find((h) => host.endsWith(h));
  return key ? PORTAL_HOSTS[key] : host;
}

async function looksSignedOut(page: Page) {
  if (LOGIN_URL_RE.test(page.url())) return true;
  return page.locator('input[type="password"]:visible').count().then((n) => n > 0).catch(() => false);
}

async function visibleButton(page: Page, re: RegExp) {
  for (const role of ["button", "link"] as const) {
    const l = page.getByRole(role, { name: re });
    const n = await l.count();
    for (let i = n - 1; i >= 0; i--) if (await l.nth(i).isVisible().catch(() => false)) return l.nth(i);
  }
  return null;
}

export async function multiStepFlow(
  startPage: Page,
  ctx: FillContext,
  s: Settings,
  appId: number,
  answers: Answer[],
  opts: { portal: boolean },
): Promise<ApplyResult> {
  let page = startPage;
  const site = siteName(page.url());

  // 1) Get from the job description to the application form.
  const formHere = (await scanFields(page)).filter((f) => f.kind !== "checkbox").length >= 3;
  if (!formHere) {
    const apply = await visibleButton(page, APPLY_RE);
    if (!apply) throw new NeedsHuman(`Couldn't find an Apply button on ${site}.`);
    const popup = page.context().waitForEvent("page", { timeout: 6000 }).catch(() => null);
    await apply.click();
    const newPage = await popup;
    if (newPage) {
      page = newPage;
      await page.waitForLoadState("domcontentloaded").catch(() => {});
    }
    await pause(4000);
  }

  if (await looksSignedOut(page))
    throw new NeedsHuman(
      opts.portal
        ? `${site} needs you to be signed in. The Applyer Chrome extension applies from your own browser, where you stay signed in.`
        : `${site} asks you to sign in or create an account. The Applyer Chrome extension can do it from your own browser (it uses your saved job-site password), or apply manually.`,
    );

  // 2) Fill page by page.
  let lastSignature = "";
  for (let step = 0; step < 12; step++) {
    if (await hasCaptcha(page)) throw new NeedsHuman(`${site} showed a CAPTCHA.`);
    const text = String(await page.evaluate(PAGE_TEXT_JS).catch(() => ""));
    if (CONFIRM_RE.test(text)) return { status: "applied", screenshot: await shot(page, appId, "confirmation"), answers };

    await fillPage(page, ctx, answers);
    const missing = await missingRequired(page);
    if (missing.length) throw new NeedsHuman(`${site}: couldn't fill ${missing.slice(0, 5).map((m) => `"${m.label.slice(0, 50)}"`).join(", ")}.`);

    const submit = await visibleButton(page, SUBMIT_RE);
    if (submit) {
      if (s.apply.dryRun) return { status: "dry_run", reason: `Dry run: reached the submit step on ${site} without submitting.`, screenshot: await shot(page, appId, "dryrun"), answers };
      await submit.click();
      const outcome = await waitForOutcome(page);
      if (outcome === "confirmed") return { status: "applied", screenshot: await shot(page, appId, "confirmation"), answers };
      if (outcome === "captcha") throw new NeedsHuman(`${site} asked for a CAPTCHA on submit.`);
      if (outcome === "verify_email") throw new NeedsHuman(`${site} sent a verification code to your email.`);
      throw new NeedsHuman(`Submitted on ${site}, but no confirmation was detected. Please check.`);
    }

    const next = await visibleButton(page, NEXT_RE);
    if (!next) throw new NeedsHuman(`${site}: couldn't find a Next or Submit button.`);
    const signature = page.url() + "|" + (await scanFields(page)).map((f) => f.label).join("|");
    if (signature === lastSignature) throw new NeedsHuman(`${site}: the form didn't move forward after clicking Next (a field may be invalid).`);
    lastSignature = signature;
    await next.click();
    await pause(3500);
  }
  throw new NeedsHuman(`${site}: the application had more steps than expected.`);
}
