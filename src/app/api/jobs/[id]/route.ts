import { bad, body, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { get, run, uid } from "@/lib/db";
import { wakeWorker } from "@/lib/dispatch";

type Ctx = { params: Promise<{ id: string }> };

/** action=apply queues an application right away (your click counts as confirmation); ignore/restore hide or show it. */
export const POST = withUser<Ctx>(async (req, { params }) => {
  const jobId = decodeURIComponent((await params).id);
  const { action } = await body<{ action: "apply" | "ignore" | "restore" }>(req);
  const job = await get<{ company_id: number | null; company_name: string; title: string; url: string }>(
    "SELECT uj.company_id, j.company_name, j.title, j.url FROM user_jobs uj JOIN jobs j ON j.id = uj.job_id WHERE uj.user_id = ? AND uj.job_id = ?",
    uid(),
    jobId,
  );
  if (!job) return bad("Job not found", 404);
  if (action === "ignore") await run("UPDATE user_jobs SET status = 'ignored', match_reason = 'hidden by you' WHERE user_id = ? AND job_id = ?", uid(), jobId);
  if (action === "restore") await run("UPDATE user_jobs SET status = 'matched', match_reason = 'restored by you' WHERE user_id = ? AND job_id = ?", uid(), jobId);
  if (action === "apply") {
    await run("UPDATE user_jobs SET status = 'matched' WHERE user_id = ? AND job_id = ?", uid(), jobId);
    const r = await run(
      `INSERT INTO applications(user_id, job_id, company_id, company_name, title, url, status) VALUES(?,?,?,?,?,?, 'queued')
       ON CONFLICT (user_id, job_id) DO UPDATE SET status = 'queued', updated_at = now() RETURNING id`,
      uid(), jobId, job.company_id, job.company_name, job.title, job.url,
    );
    await run("INSERT INTO commands(user_id, type, payload) VALUES(?, 'process_application', ?)", uid(), JSON.stringify({ id: r.rows[0].id }));
    await wakeWorker();
  }
  return json({ ok: true });
});
