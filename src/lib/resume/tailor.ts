import { chatJSON } from "../llm";
import { WRITING_RULES } from "../writing";
import type { ResumeBank, ResumeItem, Settings, TailoredResume } from "../types";

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9+#]/g, "");

function endKey(d?: string) {
  if (!d || /present|current|now/i.test(d)) return 999999;
  const y = d.match(/(19|20)\d\d/);
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const m = months.findIndex((mm) => d.toLowerCase().includes(mm));
  return (y ? Number(y[0]) : 0) * 100 + (m >= 0 ? m + 1 : 0);
}
const byRecency = (a: ResumeItem, b: ResumeItem) => endKey(b.endDate) - endKey(a.endDate);

/** The user's main resume, untouched (used when tailoring is off or as a fallback). */
export function mainResume(bank: ResumeBank, s: Settings["tailoring"]): TailoredResume {
  const usable = bank.items.filter((i) => !i.disabled);
  const main = usable.filter((i) => i.onMainResume);
  const pool = main.length ? main : usable;
  return {
    summary: s.includeSummary ? bank.summary : undefined,
    experiences: pool.filter((i) => i.kind === "experience").sort(byRecency),
    projects: pool.filter((i) => i.kind === "project"),
    skills: bank.skills,
    education: bank.education,
    extras: bank.extras,
  };
}

type LlmOut = {
  summary?: string;
  experiences: { id: string; bullets: string[]; technologies?: string[] }[];
  projects: { id: string; bullets: string[]; technologies?: string[] }[];
  skills: { name: string; items: string[] }[];
};

export async function tailorResume(
  bank: ResumeBank,
  job: { title: string; company: string; description: string },
  s: Settings["tailoring"],
  feedback?: { missingKeywords: string[] },
): Promise<TailoredResume> {
  if (!s.enabled) return mainResume(bank, s);

  const pool = bank.items.filter((i) => !i.disabled);
  const shape = resumeShape(pool, s);
  const swap = s.mode === "aggressive" || s.swapTechnologies;
  const addSkills = s.mode === "aggressive" || s.addMissingSkills;

  const rules = [
    "NEVER change company names, job titles, project names, schools or dates. You only choose which items appear and edit/reorder the bullet points under them.",
    `Keep the same shape as the candidate's current resume: choose ${shape.experiences} experience(s) and ${shape.projects} project(s), the most relevant to the job (you may swap in a more relevant item from the list in place of a less relevant one). Items marked "pinned": true MUST be included.`,
    `Each item keeps at most as many bullets as it has now (an item that isn't on the current resume gets at most ${shape.bullets}), most relevant first.`,
    s.mode === "select"
      ? "Copy chosen bullets VERBATIM from the item. Do not reword anything."
      : "Rewrite bullets to mirror the job description's wording and keywords (strong action verb, what you built, impact). You may merge, split or reorder bullets and move the most relevant ones first. Keep every claim, number and metric truthful to the original bullet; do not invent metrics.",
    swap
      ? "You MAY change the technologies an item lists and mentions in its bullets so they match the job description's tech stack, as long as the swap is plausible for that kind of project (e.g. Flask→Django, MySQL→PostgreSQL, Vue→React)."
      : "Only mention technologies that already appear in that item's own `technologies` list. Never add a technology to an item that it didn't use.",
    addSkills
      ? "The skills section may include technologies from the job description even if they aren't in the candidate's bank."
      : "The skills section may ONLY contain skills that appear in the candidate's skills or in an item's technologies. Reorder so the job's required skills come first; drop irrelevant ones if space is tight.",
    s.includeSummary ? "Write a 1-2 sentence summary targeted at this role." : 'Set "summary" to null.',
    feedback?.missingKeywords?.length
      ? `A previous draft was missing these job keywords: ${feedback.missingKeywords.join(", ")}. Work in the ones that the rules above allow.`
      : "",
  ].filter(Boolean);

  const out = await chatJSON<LlmOut>(
    "You are an expert technical resume writer who tailors software engineering resumes to job descriptions so they pass ATS keyword screens and impress recruiters. Follow the rules exactly.",
    `JOB: ${job.title} at ${job.company}
JOB DESCRIPTION:
"""
${job.description.slice(0, 12000)}
"""

CANDIDATE ITEMS (experiences and projects):
${JSON.stringify(pool.map(({ id, kind, title, organization, bullets, technologies, pinned }) => ({ id, kind, title, organization, bullets, technologies, pinned: !!pinned })))}

CANDIDATE SKILLS:
${JSON.stringify(bank.skills)}

RULES:
${rules.map((r, i) => `${i + 1}. ${r}`).join("\n")}

${WRITING_RULES}

Return JSON:
{
  "summary": string | null,
  "experiences": [ { "id": string, "bullets": string[], "technologies": string[] } ],   // ids from the candidate items, kind=experience
  "projects":    [ { "id": string, "bullets": string[], "technologies": string[] } ],   // ids from the candidate items, kind=project, most relevant first
  "skills": [ { "name": string, "items": string[] } ]   // 3-4 groups such as Languages, Frameworks, Developer Tools, Libraries
}`,
    { temperature: 0.4 },
  );

  return enforce(bank, pool, out, s, swap, addSkills, shape);
}

/**
 * How big the tailored resume may be: the same as your current (main) resume, so a 2-project resume stays a
 * 2-project resume. Falls back to the old fixed limits only when nothing is marked as on the main resume.
 */
function resumeShape(pool: ResumeItem[], s: Settings["tailoring"]) {
  const main = pool.filter((i) => i.onMainResume);
  if (!main.length) return { experiences: s.maxExperiences, projects: s.maxProjects, bullets: s.maxBulletsPerItem };
  return {
    experiences: main.filter((i) => i.kind === "experience").length,
    projects: main.filter((i) => i.kind === "project").length,
    bullets: Math.max(1, ...main.map((i) => i.bullets.length)),
  };
}

/** Never trust the model blindly: re-apply the user's chosen rules deterministically. */
function enforce(bank: ResumeBank, pool: ResumeItem[], out: LlmOut, s: Settings["tailoring"], swap: boolean, addSkills: boolean, shape: ReturnType<typeof resumeShape>): TailoredResume {
  // Bullet cap per item: what it has on your resume now (new items: the most any item has).
  const cap = (i: ResumeItem) => (i.onMainResume ? Math.max(1, i.bullets.length) : shape.bullets);
  const byId = new Map(pool.map((i) => [i.id, i]));
  const build = (list: LlmOut["experiences"], kind: ResumeItem["kind"], max: number) => {
    const chosen: ResumeItem[] = [];
    for (const o of list || []) {
      const orig = byId.get(o.id);
      if (!orig || orig.kind !== kind || chosen.some((c) => c.id === orig.id)) continue;
      let bullets = (o.bullets || []).filter((b) => b && b.trim());
      if (s.mode === "select") {
        const origSet = new Set(orig.bullets.map(norm));
        bullets = bullets.filter((b) => origSet.has(norm(b)));
      }
      if (!bullets.length) bullets = orig.bullets;
      let techs = o.technologies?.length ? o.technologies : orig.technologies;
      if (!swap) {
        const allowed = new Set(orig.technologies.map(norm));
        techs = techs.filter((t) => allowed.has(norm(t)));
        if (!techs.length) techs = orig.technologies;
      }
      chosen.push({ ...orig, bullets: bullets.slice(0, cap(orig)), technologies: techs });
    }
    // Pinned items are mandatory.
    for (const p of pool.filter((i) => i.kind === kind && i.pinned)) {
      if (!chosen.some((c) => c.id === p.id)) chosen.push({ ...p, bullets: p.bullets.slice(0, cap(p)) });
    }
    // Fall back to main-resume items if the model returned nothing usable.
    if (!chosen.length) chosen.push(...pool.filter((i) => i.kind === kind && i.onMainResume).slice(0, max));
    const pinnedCount = chosen.filter((c) => c.pinned).length;
    return chosen.filter((c, idx) => c.pinned || idx < Math.max(max, pinnedCount)).slice(0, Math.max(max, pinnedCount));
  };

  const experiences = build(out.experiences, "experience", shape.experiences).sort(byRecency);
  const projects = build(out.projects, "project", shape.projects);

  let skills = (out.skills || []).map((g) => ({ name: g.name, items: Array.from(new Set(g.items || [])) }));
  if (!addSkills) {
    const known = new Set([...bank.skills.flatMap((g) => g.items), ...pool.flatMap((i) => i.technologies), ...(swap ? [...experiences, ...projects].flatMap((i) => i.technologies) : [])].map(norm));
    skills = skills.map((g) => ({ ...g, items: g.items.filter((it) => known.has(norm(it))) }));
  }
  skills = skills.filter((g) => g.items.length);
  if (!skills.length) skills = bank.skills;

  return {
    summary: s.includeSummary ? out.summary || bank.summary : undefined,
    experiences,
    projects,
    skills,
    education: bank.education,
    extras: bank.extras,
  };
}
