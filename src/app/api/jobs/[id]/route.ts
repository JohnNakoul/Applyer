import { bad, body, json } from "@/lib/api";
import { get, run } from "@/lib/db";
import type { Job } from "@/lib/types";

/** action=apply queues an application right away (your click counts as confirmation); action=ignore hides the job. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const jobId = decodeURIComponent(id);
  const { action } = await body<{ action: "apply" | "ignore" | "restore" }>(req);
  const job = get<Job>("SELECT * FROM jobs WHERE id = ?", jobId);
  if (!job) return bad("Job not found", 404);
  if (action === "ignore") run("UPDATE jobs SET status = 'ignored', match_reason = 'ignored by you' WHERE id = ?", jobId);
  if (action === "restore") run("UPDATE jobs SET status = 'matched', match_reason = 'restored by you' WHERE id = ?", jobId);
  if (action === "apply") {
    run("UPDATE jobs SET status = 'matched' WHERE id = ?", jobId);
    run(
      `INSERT INTO applications(job_id, company_id, company_name, title, url, status) VALUES(?,?,?,?,?, 'queued')
       ON CONFLICT(job_id) DO UPDATE SET status = 'queued', updated_at = datetime('now')`,
      jobId, job.company_id, job.company_name, job.title, job.url,
    );
    const app = get<{ id: number }>("SELECT id FROM applications WHERE job_id = ?", jobId)!;
    run("INSERT INTO commands(type, payload) VALUES('process_application', ?)", JSON.stringify({ id: app.id }));
  }
  return json({ ok: true });
}
