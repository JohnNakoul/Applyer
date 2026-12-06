import type { Page } from "playwright";
import { isSignedOutUrl } from "../sources/linkedin";
import type { Settings } from "../types";
import type { Answer, FillContext } from "./answers";
import { fillPage, hasCaptcha, NeedsHuman, pause, shot, type ApplyResult } from "./engine";
import { missingRequired } from "./fill";

/**
 * LinkedIn Easy Apply, in your signed-in browser profile.
 * The Easy Apply modal is a multi-step dialog: fill → Next → … → Review → Submit application.
 * Jobs that apply on the company's site are handed to the step-by-step engine (if enabled).
 */

const DIALOG = '[role="dialog"]';

export async function linkedinFlow(page: Page, ctx: FillContext, s: Settings, appId: number, answers: Answer[]): Promise<ApplyResult> {
  if (isSignedOutUrl(page.url())) throw new NeedsHuman("Sign in to LinkedIn once from the Accounts page, then click Retry.");
  await pause(1500 + Math.random() * 2000);

  const easy = page.locator('button.jobs-apply-button:visible, button[aria-label*="Easy Apply" i]:visible').first();
  if (!(await easy.count())) {
    if (/applied \d|application submitted|you applied/i.test(await page.locator("main").innerText().catch(() => "")))
      return { status: "applied", reason: "LinkedIn shows you already applied to this job.", answers };
    const external = page.getByRole("button", { name: /^apply/i }).or(page.getByRole("link", { name: /^apply/i })).first();
    if ((await external.count()) && s.apply.tryOtherSites) {
      const popup = page.context().waitForEvent("page", { timeout: 8000 }).catch(() => null);
      await external.click();
      const p = await popup;
      if (p) {
        await p.waitForLoadState("domcontentloaded").catch(() => {});
        await pause(3000);
        const { multiStepFlow } = await import("./multistep");
        try {
          return await multiStepFlow(p, ctx, s, appId, answers, { portal: false });
        } finally {
          await p.close().catch(() => {});
        }
      }
    }
    throw new NeedsHuman("This LinkedIn job applies on the company's site, not with Easy Apply.");
  }

  await easy.click();
  await page.locator(DIALOG).first().waitFor({ timeout: 10000 });
  await pause(1500);

  for (let step = 0; step < 12; step++) {
    if (await hasCaptcha(page)) throw new NeedsHuman("LinkedIn showed a security check.");
    const dialog = page.locator(DIALOG).first();
    const text = await dialog.innerText().catch(() => "");
    if (/application (was )?sent|your application was sent/i.test(text)) {
      const screenshot = await shot(page, appId, "confirmation");
      await dialog.getByRole("button", { name: /^(done|dismiss)$/i }).first().click().catch(() => {});
      return { status: "applied", screenshot, answers };
    }

    await fillPage(page, ctx, answers, DIALOG);
    const missing = await missingRequired(page, DIALOG);
    if (missing.length) throw new NeedsHuman(`LinkedIn Easy Apply: couldn't fill ${missing.slice(0, 5).map((m) => `"${m.label.slice(0, 50)}"`).join(", ")}.`);

    const submit = dialog.getByRole("button", { name: /submit application/i });
    if (await submit.count()) {
      // Untick "Follow company" so applying doesn't subscribe you to every company page.
      const follow = dialog.locator('input[type="checkbox"][id*="follow"]');
      if ((await follow.count()) && (await follow.first().isChecked().catch(() => false))) await follow.first().uncheck({ force: true }).catch(() => {});
      if (s.apply.dryRun) {
        const screenshot = await shot(page, appId, "dryrun");
        await discard(page);
        return { status: "dry_run", reason: "Dry run: reached LinkedIn's Submit step and discarded the draft.", screenshot, answers };
      }
      await submit.first().click();
      await pause(4000);
      continue; // next loop iteration detects the "sent" confirmation
    }

    const next = dialog.getByRole("button", { name: /^(next|review|continue to next step|review your application)$/i }).or(dialog.locator('button[aria-label*="next step" i], button[aria-label*="Review" i]'));
    if (!(await next.count())) throw new NeedsHuman("LinkedIn Easy Apply: couldn't find Next or Submit.");
    await next.first().click();
    await pause(1800 + Math.random() * 1500);

    const errors = await dialog.locator('.artdeco-inline-feedback--error:visible, [role="alert"]:visible').allInnerTexts().catch(() => []);
    if (errors.filter((e) => e.trim()).length) throw new NeedsHuman(`LinkedIn Easy Apply: ${errors.filter(Boolean).slice(0, 2).join("; ")}`);
  }
  throw new NeedsHuman("LinkedIn Easy Apply had more steps than expected.");
}

async function discard(page: Page) {
  await page.locator('button[aria-label="Dismiss"]:visible').first().click().catch(() => {});
  await pause(800);
  await page.getByRole("button", { name: /^discard$/i }).first().click().catch(() => {});
}
