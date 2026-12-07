/**
 * The background work, shared by both ways of running the worker:
 *  - worker/run-once.ts : GitHub Actions (scheduled + woken by the website), exits when done
 *  - worker/index.ts    : a loop on your own computer for development
 */
import { all, get, log, run, runAs, sysSet, kvGet, kvSet } from "../src/lib/db";
import { createApplications, matchNewJobs, processApplication, processQueue, runCycle } from "../src/lib/pipeline";
import { discoverJobs } from "../src/lib/sources/index";
import { getSettings } from "../src/lib/store";
import { cleanup } from "./cleanup";

/**
 * Sharding: with many users, GitHub Actions runs several copies of the worker side by side
 * (WORKER_SHARD = 0..WORKER_SHARDS-1). Each copy only serves users whose id % WORKER_SHARDS = WORKER_SHARD.
 */
const SHARDS = Math.max(1, (() => {
  try {
    return (JSON.parse(process.env.WORKER_SHARDS_LIST || "[0]") as unknown[]).length;
  } catch {
    return 1;
  }
})());
const SHARD = Math.min(SHARDS - 1, Math.max(0, Number(process.env.WORKER_SHARD || 0)));
const MINE = `MOD(user_id, ${SHARDS}) = ${SHARD}`;

/** Marks the current user as being worked on, so their home page shows "Working…". */
async function asWorking<T>(fn: () => Promise<T>): Promise<T> {
  await kvSet("workingSince", new Date().toISOString());
  try {
    return await fn();
  } finally {
    await kvSet("workingSince", null);
  }
}

type Command = { id: number; user_id: number; type: string; payload: string | null };

export async function heartbeat(busy: boolean) {
  // Shards share one heartbeat; it only says "a worker is alive", per-user progress is "workingSince".
  await sysSet("workerHeartbeat", { at: new Date().toISOString(), busy });
}

/** Anything left half-done by a crashed or timed-out run goes back to the queue. */
export async function recover() {
  await run("UPDATE commands SET status = 'error' WHERE status = 'running' AND created_at < now() - interval '1 hour'");
  await run(`UPDATE applications SET status = 'queued' WHERE status = 'processing' AND updated_at < now() - interval '1 hour' AND ${MINE}`);
  await run(`DELETE FROM user_kv WHERE key = 'workingSince' AND ${MINE}`);
  // One shard is enough to keep the database small.
  if (SHARD === 0) await cleanup().catch((e) => console.error(`Cleanup failed: ${String(e).split("\n")[0].slice(0, 200)}`));
}

async function claimCommand(): Promise<Command | undefined> {
  return get<Command>(
    `UPDATE commands SET status = 'running' WHERE id = (
       SELECT id FROM commands WHERE status = 'pending' AND ${MINE} ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED
     ) RETURNING id, user_id, type, payload`,
  );
}

async function handle(cmd: Command, deadline: number) {
  const payload = cmd.payload ? JSON.parse(cmd.payload) : {};
  await runAs(cmd.user_id, () => asWorking(async () => {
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
  }));
}

/** The hour (0-23) right now in Eastern time. */
function easternHour(now = new Date()) {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Toronto", hour: "numeric", hourCycle: "h23" }).format(now));
}

/** Users whose automatic schedule is due. */
async function dueUsers(): Promise<number[]> {
  const users = await all<{ id: number }>(`SELECT id FROM users WHERE ${MINE.replace("user_id", "id")} ORDER BY id`);
  const due: number[] = [];
  for (const u of users) {
    await runAs(u.id, async () => {
      const s = await getSettings();
      if (!s.setupDone || !s.schedule.enabled) return;
      const { start, end } = s.schedule.activeHours;
      const h = easternHour();
      if (start !== end && !(start < end ? h >= start && h < end : h >= start || h < end)) return; // outside your hours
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
      await runAs(id, () =>
        asWorking(async () => {
          await kvSet("lastCycleAt", new Date().toISOString());
          await runCycle({ deadline });
        }),
      );
      await heartbeat(true);
    }
  } finally {
    await heartbeat(false);
  }
  return worked;
}
