import { chromium, type Browser, type BrowserContext } from "playwright";
import { BROWSER_PROFILE_DIR } from "./paths";

/**
 * Two browsers:
 *  - a plain headless one for rendering resume PDFs
 *  - a persistent-profile one for applying, so logins (Workday accounts, etc.) survive between runs.
 */
const g = globalThis as unknown as { __renderBrowser?: Browser; __applyCtx?: { ctx: BrowserContext; headless: boolean } };

export async function renderBrowser(): Promise<Browser> {
  if (!g.__renderBrowser || !g.__renderBrowser.isConnected()) g.__renderBrowser = await chromium.launch({ headless: true });
  return g.__renderBrowser;
}

export async function applyContext(headless: boolean): Promise<BrowserContext> {
  // A visible window (e.g. you signing in) is reused for everything until you close it.
  if (g.__applyCtx && (g.__applyCtx.headless === headless || !g.__applyCtx.headless)) {
    try {
      g.__applyCtx.ctx.pages(); // throws if closed
      return g.__applyCtx.ctx;
    } catch {
      /* relaunch */
    }
  }
  if (g.__applyCtx) await g.__applyCtx.ctx.close().catch(() => {});
  const ctx = await chromium.launchPersistentContext(BROWSER_PROFILE_DIR, {
    headless,
    viewport: { width: 1280, height: 900 },
    locale: "en-US",
  });
  ctx.on("close", () => {
    if (g.__applyCtx?.ctx === ctx) g.__applyCtx = undefined;
  });
  g.__applyCtx = { ctx, headless };
  return ctx;
}

export async function closeBrowsers() {
  await g.__applyCtx?.ctx.close().catch(() => {});
  await g.__renderBrowser?.close().catch(() => {});
  g.__applyCtx = undefined;
  g.__renderBrowser = undefined;
}

/** Open a visible browser window on a sign-in page, using the same saved profile Applyer applies with. */
export async function openSignIn(url: string) {
  const ctx = await applyContext(false);
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
  await page.bringToFront().catch(() => {});
}
