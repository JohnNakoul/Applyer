import { kvGet, kvSet } from "./db";
import { chat } from "./llm";
import { dictionaryKeywords, type JdKeywords } from "./resume/ats";
import type { Profile, Settings, TailoredResume } from "./types";
import { WRITING_RULES } from "./writing";

/** Your own base cover letter, adapted for each job (like the resume tailorer). */
export const getCoverBase = () => kvGet<string>("coverBase", "");
export const saveCoverBase = (t: string) => kvSet("coverBase", t);

type Job = { title: string; company_name: string; description: string | null };

const resumeSummary = (r: TailoredResume) =>
  JSON.stringify({
    exp: r.experiences.map((e) => [e.title, e.organization, e.bullets]),
    proj: r.projects.map((p) => [p.title, p.technologies, p.bullets]),
    skills: r.skills.flatMap((g) => g.items),
    edu: r.education,
  });

/**
 * Write the cover letter for one job.
 * - With a base letter: keep your structure, voice and true stories; swap in the company/role,
 *   the most relevant experiences and the job's keywords. "light" changes as little as possible.
 * - Without one (or source = scratch): write a new letter from the tailored resume.
 */
export async function tailorCoverLetter(job: Job, resume: TailoredResume, profile: Profile, s: Settings, keywords?: JdKeywords | null): Promise<string> {
  const base = (await getCoverBase()).trim();
  const cfg = s.coverLetterTailoring;
  const kw = (keywords?.hard?.length ? keywords.hard : dictionaryKeywords(job.description || "")).slice(0, 15);
  const sign = `Sincerely,\n${profile.firstName} ${profile.lastName}`;

  if (base && cfg.source === "base") {
    const strength =
      cfg.strength === "light"
        ? "Make the smallest edits that fit this job: replace company names, role titles and job-specific details, and adjust one or two sentences to point at the most relevant experience. Keep everything else word for word."
        : "Rework the letter for this job: keep the candidate's voice, structure and true stories, but reorder and rewrite paragraphs so the most relevant experiences and the job's key skills come first.";
    return chat(
      [
        {
          role: "system",
          content: `You tailor a candidate's own cover letter to a specific job. ${strength}
Rules: never invent experiences, numbers or skills that aren't in the base letter or the resume. Remove any mention of a different company or role from the base letter. Keep it under 300 words. Work in these job keywords only where they're true for the candidate: ${kw.join(", ")}.
${WRITING_RULES}`,
        },
        {
          role: "user",
          content: `BASE COVER LETTER:\n"""\n${base}\n"""\n\nRESUME USED FOR THIS APPLICATION:\n${resumeSummary(resume)}\n\nJOB: ${job.title} at ${job.company_name}\n${(job.description || "").slice(0, 5000)}\n\nReturn only the finished letter, starting with the greeting and ending with "${sign.replace("\n", "\\n")}".`,
        },
      ],
      { temperature: cfg.strength === "light" ? 0.2 : 0.5 },
    );
  }

  return chat(
    [
      {
        role: "system",
        content: `You write concise, specific cover letters for students and new grads. 170-230 words, 3 short paragraphs, no placeholders, no address block. Tie two or three concrete things from the resume to what this job needs. Work in these job keywords where they're true: ${kw.join(", ")}.\n\n${WRITING_RULES}`,
      },
      {
        role: "user",
        content: `Candidate: ${profile.firstName} ${profile.lastName}\nResume: ${resumeSummary(resume)}\n\nJob: ${job.title} at ${job.company_name}\n${(job.description || "").slice(0, 5000)}\n\nWrite the letter starting with "Dear Hiring Team," and ending with "${sign.replace("\n", "\\n")}".`,
      },
    ],
    { temperature: 0.6 },
  );
}

/** Keyword coverage of a cover letter against the job, like the resume ATS check. */
export function scoreCoverLetter(text: string, keywords: string[]) {
  const t = text.toLowerCase();
  const matched = keywords.filter((k) => t.includes(k.toLowerCase()));
  return { matched, missing: keywords.filter((k) => !matched.includes(k)), score: keywords.length ? Math.round((matched.length / keywords.length) * 100) : null };
}
