import { bad, body, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { get, log, run, uid } from "@/lib/db";
import { notify } from "@/lib/notify";
import { rememberAnswers } from "@/lib/pipeline";

type Result = { applicationId: number; status: "applied" | "dry_run" | "manual_required" | "failed"; reason?: string; answers?: { label: string; value: unknown; source: string; reusable?: boolean }[] };

/** The extension reports how an application went. */
export const POST = withUser(async (req) => {
  const r = await body<Result>(req);
  const app = await get<{ id: number; title: string; company_name: string; url: string }>("SELECT id, title, company_name, url FROM applications WHERE id = ? AND user_id = ?", r.applicationId, uid());
  if (!app) return bad("Not found", 404);
  if (!["applied", "dry_run", "manual_required", "failed"].includes(r.status)) return bad("Bad status");
  await run(
    `UPDATE applications SET status = ?, error = ?, answers = COALESCE(?, answers), attempts = attempts + 1, updated_at = now()${r.status === "applied" ? ", applied_at = now()" : ""} WHERE id = ?`,
    r.status,
    r.reason ?? null,
    r.answers ? JSON.stringify(r.answers.map((a) => ({ question: a.label, answer: a.value, source: a.source }))) : null,
    app.id,
  );
  if (r.answers) await rememberAnswers(r.answers);
  await log(r.status === "failed" ? "error" : "info", `Extension: ${app.title} at ${app.company_name}: ${r.status}${r.reason ? ` (${r.reason})` : ""}`);
  if (r.status === "applied") await notify("applied", `Applied: ${app.title} at ${app.company_name}`, "Sent from your browser by the Applyer extension.", { link: app.url, applicationId: app.id });
  return json({ ok: true });
});
