/**
 * Worker loop for running Applyer on your own computer (npm run dev starts it with the website).
 * In production the worker runs on GitHub Actions instead (worker/run-once.ts).
 */
import { closeBrowsers } from "../src/lib/browser";
import { drain, heartbeat, recover } from "./core";

let busy = false;

async function tick() {
  if (busy) {
    await heartbeat(true).catch(() => {});
    return;
  }
  busy = true;
  try {
    await drain(Date.now() + 60 * 60_000);
  } catch (e) {
    console.error("Worker error:", e);
  } finally {
    busy = false;
  }
}

(async () => {
  // The database may still be starting (npm run dev starts everything at once).
  for (let attempt = 1; ; attempt++) {
    try {
      await recover();
      break;
    } catch (e) {
      if (attempt >= 30) throw e;
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  console.log("Worker started (local mode).");
  setInterval(tick, 5000);
  void tick();
})();

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, async () => {
    await closeBrowsers();
    process.exit(0);
  });
}
