import type { Page } from "playwright";
import type { Settings } from "../types";
import type { Answer, FillContext } from "./answers";
import { fillPage, hasCaptcha, NeedsHuman, pause, shot, type ApplyResult } from "./engine";
import { missingRequired } from "./fill";
import { PAGE_TEXT_JS } from "./scan";

/**
 * Workday (experimental): Apply → Apply Manually → sign in / create account → multi-step wizard.
 * Uses the account password from Profile. Anything unexpected falls back to the manual queue.
 */
export async function workdayFlow(page: Page, ctx: FillContext, s: Settings, appId: number, answers: Answer[]): Promise<ApplyResult> {
  const auto = (id: string) => page.locator(`[data-automation-id="${id}"]`);
  const pw = ctx.profile.accountPassword;

  await auto("adventureButton").first().click({ timeout: 15000 });
  await pause(2000);
  if (await auto("applyManually").count()) {
    await auto("applyManually").first().click();
    await pause(2500);
  }

  // ---- Sign in or create account ----
  const needsAuth = async () => (await auto("signInSubmitButton").count()) > 0 || (await auto("createAccountSubmitButton").count()) > 0 || (await auto("password").count()) > 0;
  if (await needsAuth()) {
    if (!pw) throw new NeedsHuman("Workday needs an account. Set an account password in Profile → Accounts, or sign in once with 'Show browser' enabled.");
    const signIn = async () => {
      await auto("email").first().fill(ctx.profile.email);
      await auto("password").first().fill(pw);
      // Workday overlays a click-filter div on its buttons.
      const filter = page.locator('[data-automation-id="click_filter"][aria-label="Sign In"]');
      if (await filter.count()) await filter.first().click();
      else await auto("signInSubmitButton").first().click();
      await pause(4000);
    };
    if (await auto("signInSubmitButton").count()) await signIn();
    if (await needsAuth()) {
      const create = auto("createAccountLink");
      if (await create.count()) {
        await create.first().click();
        await pause(1500);
      }
      if (await auto("createAccountSubmitButton").count()) {
        await auto("email").first().fill(ctx.profile.email);
        await auto("password").first().fill(pw);
        await auto("verifyPassword").first().fill(pw);
        const cb = auto("createAccountCheckbox");
        if (await cb.count()) await cb.first().check({ force: true });
        const filter = page.locator('[data-automation-id="click_filter"][aria-label="Create Account"]');
        if (await filter.count()) await filter.first().click();
        else await auto("createAccountSubmitButton").first().click();
        await pause(5000);
      }
      const text = String(await page.evaluate(PAGE_TEXT_JS));
      if (/verify (your )?(email|account)|verification email/i.test(text))
        throw new NeedsHuman("Workday created an account and sent a verification email. Verify it, then click Retry.");
      if (await needsAuth()) throw new NeedsHuman("Couldn't sign in to Workday (wrong password, or the account needs attention).");
    }
  }

  // ---- Wizard ----
  for (let step = 0; step < 10; step++) {
    if (await hasCaptcha(page)) throw new NeedsHuman("Workday showed a CAPTCHA.");
    const heading = (await page.locator("h2").first().innerText().catch(() => "")).trim();

    if (/review/i.test(heading)) {
      if (s.apply.dryRun) return { status: "dry_run", reason: "Dry run: reached the Workday review page without submitting.", screenshot: await shot(page, appId, "dryrun"), answers };
      await auto("pageFooterNextButton").first().click();
      await pause(6000);
      const text = String(await page.evaluate(PAGE_TEXT_JS));
      if (/application (submitted|received)|thank you|congratulations/i.test(text)) return { status: "applied", screenshot: await shot(page, appId, "confirmation"), answers };
      throw new NeedsHuman("Clicked Submit on Workday but didn't see a confirmation.");
    }

    // On "My Experience", upload the resume first (Workday parses it).
    const upload = page.locator('input[type="file"]');
    if (/experience/i.test(heading) && (await upload.count())) {
      await upload.first().setInputFiles(ctx.resumePath);
      await pause(5000);
    }

    await fillPage(page, ctx, answers);
    const missing = await missingRequired(page);
    if (missing.length) throw new NeedsHuman(`Workday step "${heading}": couldn't fill ${missing.map((m) => `"${m.label.slice(0, 50)}"`).join(", ")}`);

    const next = auto("pageFooterNextButton");
    if (!(await next.count())) throw new NeedsHuman(`Workday step "${heading}": no Next button found.`);
    await next.first().click();
    await pause(3500);

    const errs = await auto("errorMessage").allInnerTexts().catch(() => []);
    if (errs.length) throw new NeedsHuman(`Workday step "${heading}" has errors: ${errs.slice(0, 3).join("; ")}`);
  }
  throw new NeedsHuman("Workday wizard had more steps than expected.");
}
