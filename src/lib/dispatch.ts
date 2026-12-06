import { log, sysGet, sysSet } from "./db";

/**
 * Wake the background worker. In production the worker is a GitHub Actions workflow; this starts a
 * run right away (instead of waiting for the next scheduled one). Throttled to once a minute.
 * Needs GITHUB_REPO ("owner/name") and GITHUB_DISPATCH_TOKEN (fine-grained token with Actions: write).
 */
export async function wakeWorker(): Promise<"started" | "throttled" | "local"> {
  const repo = process.env.GITHUB_REPO;
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!repo || !token) return "local"; // running the worker yourself (npm run dev): it polls for commands
  const last = await sysGet<number>("lastDispatch", 0);
  if (Date.now() - last < 60_000) return "throttled";
  await sysSet("lastDispatch", Date.now());
  const res = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/worker.yml/dispatches`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "applyer" },
    body: JSON.stringify({ ref: process.env.GITHUB_REF_NAME || "main" }),
  });
  if (!res.ok) await log("warn", `Couldn't start the worker on GitHub (${res.status}). It will still run on its schedule.`);
  return "started";
}
