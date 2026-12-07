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

/** The user's main resume, untouched (used when tailoring is off or as a fallback). Items keep the order of your resume. */
export function mainResume(bank: ResumeBank, s: Settings["tailoring"]): TailoredResume {
  const usable = bank.items.filter((i) => !i.disabled);
  const main = usable.filter((i) => i.onMainResume);
  const pool = main.length ? main : usable;
  return {
    summary: s.includeSummary ? bank.summary : undefined,
    experiences: pool.filter((i) => i.kind === "experience"),
    projects: pool.filter((i) => i.kind === "project"),
    skills: bank.skills,
    education: bank.education,
    extras: bank.extras,
    sectionOrder: bank.sectionOrder,
  };
}

type LlmOut = {
  summary?: string;
  experiences: { id: string; bullets: string[]; technologies?: string[] }[];
  projects: { id: string; bullets: string[]; technologies?: string[] }[];
  skills?: { name: string; items: string[] }[];
};

/** A job that hasn't started yet (e.g. an internship you've signed for): its bullets are left exactly as written. */
function upcoming(i: ResumeItem, now = new Date()) {
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const d = (i.startDate || "").toLowerCase();
  const y = d.match(/(19|20)\d\d/);
  if (!y) return false;
  const m = months.findIndex((mm) => d.includes(mm));
  return new Date(Number(y[0]), m >= 0 ? m : 0, 1) > new Date(now.getFullYear(), now.getMonth(), 1);
}

/**
 * Tailor your resume to a job. By default only the wording of bullet points changes: the same items, in the same
 * order, with the same number of bullets, the same sections and layout. Optional switches allow more (swapping in
 * more relevant items from your extras, swapping technologies, adding the job's skills, a summary).
 */
export async function tailorResume(
  bank: ResumeBank,
  job: { title: string; company: string; description: string },
  s: Settings["tailoring"],
  feedback?: { missingKeywords: string[] },
): Promise<TailoredResume> {
  const base = mainResume(bank, s);
  if (!s.enabled) return base;

  const swapItems = !!s.swapItems && bank.items.some((i) => !i.disabled && !i.onMainResume);
  const pool = swapItems ? bank.items.filter((i) => !i.disabled) : [...base.experiences, ...base.projects];
  const swap = s.mode === "aggressive" || s.swapTechnologies;
  const addSkills = s.mode === "aggressive" || s.addMissingSkills;
  const shape = { experiences: base.experiences.length, projects: base.projects.length };

  const rules = [
    "NEVER change company names, job titles, project names, schools, dates, locations or section structure.",
    swapItems
      ? `Choose ${shape.experiences} experience(s) and ${shape.projects} project(s), the most relevant to the job (you may swap a less relevant item for a more relevant one from the list). Items marked "pinned": true MUST be included.`
      : "Return EVERY item listed, in the same order. Do not add, remove or reorder items.",
    'Each item must have EXACTLY as many bullets as it has now ("bulletCount"), in the same order, each about the same length as the original so the resume keeps its length (one page stays one page).',
    'Items marked "upcoming": true have not started yet: copy their bullets EXACTLY as written.',
    "Keep the tense of each original bullet (present for current or upcoming roles, past for finished ones).",
    s.mode === "select"
      ? "Copy bullets VERBATIM. Do not reword anything."
      : "Reword bullets to mirror the job description's wording and keywords where it's truthful. Keep every claim, number and metric true to the original bullet; do not invent anything.",
    swap
      ? "You MAY change the technologies an item lists and mentions so they match the job's stack, as long as the swap is plausible for that kind of work (e.g. Flask→Django, MySQL→PostgreSQL)."
      : "Only mention technologies that already appear in that item's own bullets or `technologies` list.",
    addSkills ? 'Return "skills": the candidate\'s skill groups, each with the job\'s missing skills appended to the best-fitting group.' : 'Return "skills": null (the skills section is not changed).',
    s.includeSummary ? "Write a 1-2 sentence summary targeted at this role." : 'Set "summary" to null.',
    feedback?.missingKeywords?.length ? `A previous draft was missing these job keywords: ${feedback.missingKeywords.join(", ")}. Work in the ones the rules above allow.` : "",
  ].filter(Boolean);

  const out = await chatJSON<LlmOut>(
    "You are an expert resume writer. You tailor a resume to a job by rewording bullet points only, so it passes ATS keyword screens, without changing the resume's structure or facts. Follow the rules exactly.",
    `JOB: ${job.title} at ${job.company}
JOB DESCRIPTION:
"""
${job.description.slice(0, 12000)}
"""

CANDIDATE ITEMS (in resume order):
${JSON.stringify(pool.map((i) => ({ id: i.id, kind: i.kind, title: i.title, organization: i.organization, dates: [i.startDate, i.endDate], bulletCount: i.bullets.length, bullets: i.bullets, technologies: i.technologies, pinned: !!i.pinned, upcoming: upcoming(i) })))}

CANDIDATE SKILLS:
${JSON.stringify(bank.skills)}

RULES:
${rules.map((r, i) => `${i + 1}. ${r}`).join("\n")}

${WRITING_RULES}

Return JSON:
{
  "summary": string | null,
  "experiences": [ { "id": string, "bullets": string[], "technologies": string[] } ],
  "projects":    [ { "id": string, "bullets": string[], "technologies": string[] } ],
  "skills": [ { "name": string, "items": string[] } ] | null
}`,
    { temperature: 0.3 },
  );

  return enforce(bank, base, pool, out, s, { swap, addSkills, swapItems, shape });
}

/** Never trust the model blindly: re-apply the rules deterministically. */
function enforce(
  bank: ResumeBank,
  base: TailoredResume,
  pool: ResumeItem[],
  out: LlmOut,
  s: Settings["tailoring"],
  o: { swap: boolean; addSkills: boolean; swapItems: boolean; shape: { experiences: number; projects: number } },
): TailoredResume {
  const byId = new Map(pool.map((i) => [i.id, i]));
  const returned = new Map([...(out.experiences || []), ...(out.projects || [])].map((x) => [x.id, x]));

  // Same bullet count as the original; any bullet the model dropped falls back to the original wording.
  const rewrite = (orig: ResumeItem): ResumeItem => {
    const o2 = returned.get(orig.id);
    if (!o2 || upcoming(orig)) return orig;
    let bullets = (o2.bullets || []).map((b) => (b || "").trim());
    if (s.mode === "select") {
      const origSet = new Set(orig.bullets.map(norm));
      bullets = bullets.filter((b) => origSet.has(norm(b)));
    }
    const fixed = orig.bullets.map((ob, k) => bullets[k] || ob);
    let techs = o2.technologies?.length ? o2.technologies : orig.technologies;
    if (!o.swap) techs = orig.technologies;
    return { ...orig, bullets: fixed, technologies: techs };
  };

  let experiences: ResumeItem[];
  let projects: ResumeItem[];
  if (!o.swapItems) {
    // Default: exactly your items, in your order.
    experiences = base.experiences.map(rewrite);
    projects = base.projects.map(rewrite);
  } else {
    const pick = (list: LlmOut["experiences"], kind: ResumeItem["kind"], n: number, fallback: ResumeItem[]) => {
      const chosen: ResumeItem[] = [];
      for (const x of list || []) {
        const orig = byId.get(x.id);
        if (orig && orig.kind === kind && !chosen.some((c) => c.id === orig.id)) chosen.push(rewrite(orig));
      }
      for (const p of pool.filter((i) => i.kind === kind && i.pinned)) if (!chosen.some((c) => c.id === p.id)) chosen.push(rewrite(p));
      return chosen.length ? chosen.slice(0, Math.max(n, chosen.filter((c) => c.pinned).length)) : fallback.map(rewrite);
    };
    experiences = pick(out.experiences, "experience", o.shape.experiences, base.experiences).sort(byRecency);
    projects = pick(out.projects, "project", o.shape.projects, base.projects);
  }

  // Skills stay exactly as on your resume, unless "add the job's skills" is on (then only additions are kept).
  let skills = bank.skills;
  if (o.addSkills && out.skills?.length) {
    skills = bank.skills.map((g) => {
      const m = out.skills!.find((x) => norm(x.name) === norm(g.name));
      const extra = (m?.items || []).filter((it) => !g.items.some((e) => norm(e) === norm(it)));
      return { ...g, items: [...g.items, ...extra] };
    });
  }

  return {
    summary: s.includeSummary ? out.summary || bank.summary : undefined,
    experiences,
    projects,
    skills,
    education: bank.education,
    extras: bank.extras,
    sectionOrder: bank.sectionOrder,
  };
}
