/**
 * One worker run, for GitHub Actions (see .github/workflows/worker.yml).
 * Does all pending work for every user, keeps checking for new requests for a few minutes
 * (so "Run now" clicks right after a run still get picked up), then exits before the time limit.
 */
import { closeBrowsers } from "../src/lib/browser";
import { drain, recover } from "./core";

const MAX_MINUTES = Number(process.env.WORKER_MAX_MINUTES || 40);
const IDLE_MINUTES = Number(process.env.WORKER_IDLE_MINUTES || 3);

(async () => {
  const start = Date.now();
  const deadline = start + MAX_MINUTES * 60_000;
  let lastWork = Date.now();
  await recover();
  while (Date.now() < deadline) {
    if (await drain(deadline)) lastWork = Date.now();
    if (Date.now() - lastWork > IDLE_MINUTES * 60_000) break;
    await new Promise((r) => setTimeout(r, 10_000));
  }
  await closeBrowsers();
  console.log(`Worker run finished after ${Math.round((Date.now() - start) / 60_000)} min.`);
  process.exit(0);
})().catch(async (e) => {
  // Only the first line: these logs are public on a public repo, and details can contain user data.
  console.error(`Worker crashed: ${String(e instanceof Error ? e.message : e).split("\n")[0].slice(0, 200)}`);
  await closeBrowsers();
  process.exit(1);
});
