import { bad, body, json } from "@/lib/api";
import { aiPick, decideAnswers } from "@/lib/apply/answers";
import type { Field } from "@/lib/apply/scan";
import { withUser } from "@/lib/auth";
import { get, uid } from "@/lib/db";
import { mainResume } from "@/lib/resume/tailor";
import { getBank, getProfile, getSettings } from "@/lib/store";
import type { Application, Job } from "@/lib/types";

export const maxDuration = 300;

type Body = {
  applicationId?: number | null;
  fields?: Field[];
  /** "Fill this page": a job that isn't in Applyer, described by the page itself. */
  page?: { title: string; company: string; url: string; description: string };
  /** No option matched the wording: which of these means the same as `desired`? */
  pick?: { question: string; desired: string; options: string[] };
};

/**
 * The extension sends the fields it found on a page; this returns what to put in each one
 * (profile → saved answers → AI), exactly like the server's own form filler.
 * File fields come back as "__RESUME__" / "__COVER__"; the extension downloads those PDFs.
 */
export const POST = withUser(async (req) => {
  const b = await body<Body>(req);
  if (b.pick) return json({ choice: await aiPick(b.pick.question, b.pick.desired, b.pick.options || []) });

  const s = await getSettings();
  const profile = await getProfile();
  try {
    // A job you're applying to yourself: your main resume, no cover letter.
    if (!b.applicationId) {
      const pg = b.page || { title: "", company: "", url: "", description: "" };
      const answers = await decideAnswers((b.fields || []).slice(0, 80), {
        profile,
        resume: mainResume(await getBank(), s.tailoring),
        job: { title: pg.title.slice(0, 200), company: pg.company.slice(0, 100), location: "", description: pg.description.slice(0, 8000) },
        resumePath: "__RESUME__",
      });
      return json({ answers });
    }
    const app = await get<Application>("SELECT * FROM applications WHERE id = ? AND user_id = ?", b.applicationId, uid());
    if (!app?.resume_json) return bad("This application isn't ready yet.", 404);
    const job = await get<Job>("SELECT * FROM jobs WHERE id = ?", app.job_id);
    const answers = await decideAnswers((b.fields || []).slice(0, 80), {
      profile,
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
