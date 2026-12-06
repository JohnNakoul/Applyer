/**
 * The background work, shared by both ways of running the worker:
 *  - worker/run-once.ts : GitHub Actions (scheduled + woken by the website), exits when done
 *  - worker/index.ts    : a loop on your own computer for development
 */
import { all, get, log, run, runAs, sysSet, kvGet, kvSet } from "../src/lib/db";
import { createApplications, matchNewJobs, processApplication, processQueue, runCycle } from "../src/lib/pipeline";
import { discoverJobs } from "../src/lib/sources/index";
import { getSettings } from "../src/lib/store";

type Command = { id: number; user_id: number; type: string; payload: string | null };

export async function heartbeat(busy: boolean) {
  await sysSet("workerHeartbeat", { at: new Date().toISOString(), busy });
}

/** Anything left half-done by a crashed or timed-out run goes back to the queue. */
export async function recover() {
  await run("UPDATE commands SET status = 'error' WHERE status = 'running' AND created_at < now() - interval '1 hour'");
  await run("UPDATE applications SET status = 'queued' WHERE status = 'processing' AND updated_at < now() - interval '1 hour'");
}

async function claimCommand(): Promise<Command | undefined> {
  return get<Command>(
    `UPDATE commands SET status = 'running' WHERE id = (
       SELECT id FROM commands WHERE status = 'pending' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED
     ) RETURNING id, user_id, type, payload`,
  );
}

async function handle(cmd: Command, deadline: number) {
  const payload = cmd.payload ? JSON.parse(cmd.payload) : {};
  await runAs(cmd.user_id, async () => {
    try {
      if (cmd.type === "run_cycle") {
        await kvSet("lastCycleAt", new Date().toISOString());
        await runCycle({ deadline });
      } else if (cmd.type === "discover") {
        const s = await getSettings();
        await discoverJobs(s);
        await matchNewJobs(s);
        await createApplications(s);
      } else if (cmd.type === "process_application") {
        await processApplication(Number(payload.id));
      } else if (cmd.type === "process_queue") {
        await processQueue(await getSettings(), { deadline });
      }
      await run("UPDATE commands SET status = 'done' WHERE id = ?", cmd.id);
    } catch (e) {
      await run("UPDATE commands SET status = 'error' WHERE id = ?", cmd.id);
      await log("error", `${cmd.type} failed: ${e}`);
    }
  });
}

/** Users whose automatic schedule is due. */
async function dueUsers(): Promise<number[]> {
  const users = await all<{ id: number }>("SELECT id FROM users ORDER BY id");
  const due: number[] = [];
  for (const u of users) {
    await runAs(u.id, async () => {
      const s = await getSettings();
      if (!s.setupDone || !s.schedule.enabled) return;
      const last = await kvGet<string | null>("lastCycleAt", null);
      if (!last || Date.now() - new Date(last).getTime() > s.schedule.intervalMinutes * 60_000 - 60_000) due.push(u.id);
    });
  }
  return due;
}

/** Do everything that's waiting, until there's nothing left or the deadline passes. Returns true if it did any work. */
export async function drain(deadline: number): Promise<boolean> {
  let worked = false;
  await heartbeat(true);
  try {
    // 1) Things people asked for (Run now, Approve, Retry…)
    for (let cmd = await claimCommand(); cmd && Date.now() < deadline; cmd = await claimCommand()) {
      worked = true;
      await handle(cmd, deadline);
      await heartbeat(true);
    }
    // 2) Scheduled runs
    for (const id of await dueUsers()) {
      if (Date.now() > deadline) break;
      worked = true;
      await runAs(id, async () => {
        await kvSet("lastCycleAt", new Date().toISOString());
        await runCycle({ deadline });
      });
      await heartbeat(true);
    }
  } finally {
    await heartbeat(false);
  }
  return worked;
}
