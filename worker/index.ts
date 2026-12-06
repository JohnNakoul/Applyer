/**
 * Background worker: runs the discover → tailor → apply cycle on a schedule and
 * executes commands queued by the UI ("Run now", "Retry", "Approve").
 * Start with: npm run worker   (or npm run dev, which starts the UI and the worker together)
 */
import { all, kvGet, kvSet, log, run } from "../src/lib/db";
import { closeBrowsers, openSignIn } from "../src/lib/browser";
import { createApplications, matchNewJobs, processApplication, processQueue, runCycle } from "../src/lib/pipeline";
import { discoverJobs } from "../src/lib/sources/index";
import { getSettings } from "../src/lib/store";

type Command = { id: number; type: string; payload: string | null };

let busy = false;

async function handle(cmd: Command) {
  run("UPDATE commands SET status = 'running' WHERE id = ?", cmd.id);
  const payload = cmd.payload ? JSON.parse(cmd.payload) : {};
  try {
    if (cmd.type === "run_cycle") {
      await runCycle();
      kvSet("lastCycleAt", new Date().toISOString());
    } else if (cmd.type === "discover") {
      const s = getSettings();
      await discoverJobs(s);
      matchNewJobs(s);
      await createApplications();
    } else if (cmd.type === "process_application") {
      await processApplication(Number(payload.id));
    } else if (cmd.type === "open_signin") {
      await openSignIn(String(payload.url));
      log("info", `Opened a sign-in window for ${payload.site}. Sign in, then close the window.`);
    } else if (cmd.type === "process_queue") {
      await processQueue(getSettings());
    }
    run("UPDATE commands SET status = 'done' WHERE id = ?", cmd.id);
  } catch (e) {
    run("UPDATE commands SET status = 'error' WHERE id = ?", cmd.id);
    log("error", `Command ${cmd.type} failed: ${e}`);
  }
}

async function tick() {
  kvSet("workerHeartbeat", { at: new Date().toISOString(), busy });
  if (busy) return;
  busy = true;
  try {
    const cmds = all<Command>("SELECT id, type, payload FROM commands WHERE status = 'pending' ORDER BY id LIMIT 5");
    for (const c of cmds) await handle(c);

    const s = getSettings();
    if (s.schedule.enabled) {
      const last = kvGet<string | null>("lastCycleAt", null);
      const due = !last || Date.now() - new Date(last).getTime() > s.schedule.intervalMinutes * 60_000;
      if (due) {
        kvSet("lastCycleAt", new Date().toISOString());
        await runCycle();
      }
    }
  } catch (e) {
    log("error", `Worker tick error: ${e}`);
  } finally {
    busy = false;
  }
}

// Anything left "running"/"processing" from a crash goes back to the queue.
run("UPDATE commands SET status = 'error' WHERE status = 'running'");
run("UPDATE applications SET status = 'queued' WHERE status = 'processing'");
log("info", "Worker started.");
setInterval(tick, 3000);
tick();

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, async () => {
    await closeBrowsers();
    process.exit(0);
  });
}
