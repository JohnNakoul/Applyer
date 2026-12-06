import type { Browser, BrowserContext } from "playwright";
import { BROWSER_PROFILE_DIR } from "./paths";

/**
 * Two browsers:
 *  - renderBrowser: headless, for turning resumes into PDFs and thumbnails. On Vercel it uses the
 *    serverless build of Chromium (@sparticuz/chromium); elsewhere Playwright's own Chromium.
 *  - applyContext: used by the worker to fill application forms (GitHub Actions or your computer).
 */
const g = globalThis as unknown as { __renderBrowser?: Browser; __applyCtx?: { ctx: BrowserContext; headless: boolean } };

const serverless = () => !!(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

export async function renderBrowser(): Promise<Browser> {
  if (g.__renderBrowser?.isConnected()) return g.__renderBrowser;
  if (serverless()) {
    const chromium = (await import("@sparticuz/chromium")).default;
    const { chromium: pw } = await import("playwright-core");
    g.__renderBrowser = (await pw.launch({ args: chromium.args, executablePath: await chromium.executablePath(), headless: true })) as unknown as Browser;
  } else {
    const { chromium } = await import("playwright");
    g.__renderBrowser = await chromium.launch({ headless: true });
  }
  return g.__renderBrowser;
}

export async function applyContext(headless: boolean): Promise<BrowserContext> {
  // A visible window is reused for everything until it's closed.
  if (g.__applyCtx && (g.__applyCtx.headless === headless || !g.__applyCtx.headless)) {
    try {
      g.__applyCtx.ctx.pages(); // throws if closed
      return g.__applyCtx.ctx;
    } catch {
      /* relaunch */
    }
  }
  if (g.__applyCtx) await g.__applyCtx.ctx.close().catch(() => {});
  const { chromium } = await import("playwright");
  const ctx = await chromium.launchPersistentContext(BROWSER_PROFILE_DIR, { headless, viewport: { width: 1280, height: 900 }, locale: "en-US" });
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
