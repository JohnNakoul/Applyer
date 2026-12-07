/**
 * Keeps the database small enough for Neon's free plan (0.5 GB). Runs at the start of every worker run.
 * What is kept forever: your applications and the exact resume/cover letter PDF each one used.
 */
import { run } from "../src/lib/db";

const RULES: [label: string, sql: string][] = [
  // Jobs that didn't match your preferences ("Filtered"). Discovery doesn't re-add postings it already saw (see storeDiscovered).
  ["filtered jobs", "DELETE FROM user_jobs WHERE status = 'ignored' AND created_at < now() - interval '1 day'"],
  // Form screenshots are only for checking recent runs.
  ["screenshots", "DELETE FROM files WHERE path LIKE 'screenshots/%' AND created_at < now() - interval '1 day'"],
  ["screenshot links", "UPDATE applications SET screenshot = NULL WHERE screenshot IS NOT NULL AND updated_at < now() - interval '1 day'"],
  // "Try it" previews on the Resume page.
  ["template previews", "DELETE FROM files WHERE path LIKE 'thumbs/%' AND created_at < now() - interval '7 days'"],
  ["previews", "DELETE FROM files WHERE path LIKE 'resumes/%-preview-%' AND created_at < now() - interval '1 day'"],
  // Older builds of your main resume (the newest one is always kept).
  [
    "old resume builds",
    `DELETE FROM files f USING (
       SELECT user_id, path, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at DESC) AS n
       FROM files WHERE path LIKE 'resumes/%-my-resume-%.pdf' OR path LIKE 'resumes/%-my-resume-%.tex'
     ) old
     WHERE f.user_id = old.user_id AND f.path = old.path AND old.n > 2 AND f.created_at < now() - interval '1 day'`,
  ],
  // Resumes of applications that never went out (skipped, declined, failed) aren't needed after a week.
  [
    "unsent resumes",
    `DELETE FROM files f USING applications a
     WHERE a.user_id = f.user_id AND a.status IN ('declined', 'skipped', 'failed') AND a.updated_at < now() - interval '7 days'
       AND a.resume_pdf IS NOT NULL AND f.path LIKE regexp_replace(a.resume_pdf, '\\.pdf$', '') || '%'`,
  ],
  [
    "unsent resume links",
    `UPDATE applications SET resume_pdf = NULL, resume_tex = NULL
     WHERE status IN ('declined', 'skipped', 'failed') AND updated_at < now() - interval '7 days' AND resume_pdf IS NOT NULL`,
  ],
  // Shared AI results (job keywords, dropdown picks): reused across users for a month.
  ["shared AI cache", "DELETE FROM system_kv WHERE (key LIKE 'kw:%' OR key LIKE 'pick:%') AND (value::json->>'at')::timestamptz < now() - interval '30 days'"],
  ["activity logs", "DELETE FROM logs WHERE created_at < now() - interval '7 days'"],
  ["read notifications", "DELETE FROM notifications WHERE read = 1 AND created_at < now() - interval '30 days'"],
  ["old notifications", "DELETE FROM notifications WHERE created_at < now() - interval '90 days'"],
  ["finished commands", "DELETE FROM commands WHERE status IN ('done', 'error') AND created_at < now() - interval '1 day'"],
  // Shared postings nobody is tracking: drop the description (the bulky part) after a day, and the small row after
  // three weeks. Keeping the row that long is what lets discovery recognize postings it already showed you.
  [
    "unused descriptions",
    `UPDATE jobs j SET description = NULL WHERE description IS NOT NULL AND j.discovered_at < now() - interval '1 day'
       AND NOT EXISTS (SELECT 1 FROM user_jobs uj WHERE uj.job_id = j.id AND uj.status IN ('new', 'matched'))
       AND NOT EXISTS (SELECT 1 FROM applications a WHERE a.job_id = j.id AND a.status NOT IN ('applied', 'declined', 'skipped', 'failed'))`,
  ],
  [
    "unused postings",
    `DELETE FROM jobs j WHERE j.discovered_at < now() - interval '21 days'
       AND NOT EXISTS (SELECT 1 FROM user_jobs uj WHERE uj.job_id = j.id)
       AND NOT EXISTS (SELECT 1 FROM applications a WHERE a.job_id = j.id)`,
  ],
];

export async function cleanup() {
  const done: string[] = [];
  for (const [label, sql] of RULES) {
    const r = await run(sql);
    if (r.count) done.push(`${r.count} ${label}`);
  }
  if (done.length) console.log(`Cleanup: removed ${done.join(", ")}.`);
}
