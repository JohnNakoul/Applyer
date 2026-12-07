import { bad, body, json } from "@/lib/api";
import { decideAnswers } from "@/lib/apply/answers";
import type { Field } from "@/lib/apply/scan";
import { withUser } from "@/lib/auth";
import { get, uid } from "@/lib/db";
import { getProfile, getSettings } from "@/lib/store";
import type { Application, Job } from "@/lib/types";

export const maxDuration = 300;

/**
 * The extension sends the fields it found on a page; this returns what to put in each one
 * (profile → saved answers → AI), exactly like the server's own form filler.
 * File fields come back as "__RESUME__" / "__COVER__"; the extension downloads those PDFs.
 */
export const POST = withUser(async (req) => {
  const { applicationId, fields } = await body<{ applicationId: number; fields: Field[] }>(req);
  const app = await get<Application>("SELECT * FROM applications WHERE id = ? AND user_id = ?", applicationId, uid());
  if (!app?.resume_json) return bad("This application isn't ready yet.", 404);
  const job = await get<Job>("SELECT * FROM jobs WHERE id = ?", app.job_id);
  const s = await getSettings();
  try {
    const answers = await decideAnswers((fields || []).slice(0, 80), {
      profile: await getProfile(),
      resume: JSON.parse(app.resume_json),
      job: { title: app.title, company: app.company_name, location: job?.location || "", description: job?.description || "" },
      resumePath: "__RESUME__",
      coverLetterPath: app.cover_letter ? "__COVER__" : undefined,
      coverLetterText: app.cover_letter ?? undefined,
      coverLetterAlways: s.apply.coverLetter === "always",
      prepared: app.prepared_answers ? JSON.parse(app.prepared_answers) : undefined,
    });
    return json({ answers });
  } catch (e) {
    return bad(e instanceof Error ? e.message : String(e), 500);
  }
});
