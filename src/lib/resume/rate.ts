import { chatJSON } from "../llm";
import { careerMajor, careerMajors } from "../catalog";
import type { Profile, ResumeBank, Settings, SkillGroup } from "../types";
import { findBanned, WEAK_OPENERS, WRITING_RULES } from "../writing";
import { mainResume } from "./tailor";

export type RateFix = { itemId: string; index: number; before: string; after: string };
export type RateIssue = {
  id: string;
  severity: "high" | "medium" | "low";
  title: string;
  detail: string;
  fix?: RateFix;
  /** The fix needs a fact only you know (e.g. a real metric). */
  needsInput?: boolean;
};
export type RateReport = {
  overall: number;
  percentile: number;
  percentileNote: string;
  target: string;
  categories: { name: string; score: number; summary: string }[];
  strengths: string[];
  issues: RateIssue[];
  ratedAt: string;
  /** You chose to keep the resume as is. */
  dismissed?: boolean;
};

/** Rule-based checks: fast, free, and the same every time. */
function ruleChecks(bank: ResumeBank, profile: Profile, s: Settings): RateIssue[] {
  const issues: RateIssue[] = [];
  const r = mainResume(bank, s.tailoring);
  const items = [...r.experiences, ...r.projects];
  const bullets = items.flatMap((i) => i.bullets.map((b, index) => ({ item: i, b, index })));
  let n = 0;
  const add = (x: Omit<RateIssue, "id">) => issues.push({ id: `rule-${n++}`, ...x });

  if (!profile.links.linkedin) add({ severity: "medium", title: "No LinkedIn link", detail: "Recruiters check LinkedIn. Add it on the Profile page." });
  if (!profile.links.github && careerMajors(s.career).some((m) => /^(cs|ece|data|cybersecurity|it)$/.test(m))) add({ severity: "medium", title: "No GitHub link", detail: "For technical roles, a GitHub link lets reviewers see your code." });
  if (!profile.phone || !profile.email) add({ severity: "high", title: "Missing contact info", detail: "Add your phone and email on the Profile page." });
  if (!bank.skills.some((g) => g.items.length)) add({ severity: "high", title: "No skills section", detail: "ATS keyword matching relies heavily on a skills section." });
  if (items.length < 3) add({ severity: "medium", title: "Thin resume", detail: `Only ${items.length} experience/project entries are on your main resume. Aim for 3-5.` });

  const withNumbers = bullets.filter((x) => /\d/.test(x.b)).length;
  if (bullets.length && withNumbers / bullets.length < 0.4)
    add({
      severity: "high",
      title: `Only ${withNumbers} of ${bullets.length} bullets have a number`,
      detail: "Numbers (users, % faster, $ saved, team size, requests/sec) are the easiest way to show impact. Add real ones where you have them.",
      needsInput: true,
    });

  for (const x of bullets) {
    const lower = x.b.toLowerCase().trim();
    const weak = WEAK_OPENERS.find((w) => lower.startsWith(w));
    if (weak) add({ severity: "medium", title: `Weak opener "${weak}"`, detail: `${x.item.title}: "${x.b.slice(0, 90)}…" Start with what you did: Built, Cut, Shipped, Designed.` });
    const banned = findBanned(x.b);
    if (banned.length) add({ severity: "low", title: `Buzzword: ${banned.join(", ")}`, detail: `${x.item.title}: these words read as filler to recruiters. Say what you did plainly.` });
    if (x.b.length > 220) add({ severity: "low", title: "Bullet runs past two lines", detail: `${x.item.title}: "${x.b.slice(0, 70)}…" (${x.b.length} characters). Keep bullets under ~200 characters.` });
    if (/\b(i|my|me)\b/i.test(x.b)) add({ severity: "low", title: "First-person pronoun", detail: `${x.item.title}: resumes drop "I" and "my".` });
  }
  return issues;
}

export async function rateResume(bank: ResumeBank, profile: Profile, s: Settings): Promise<RateReport> {
  const rules = ruleChecks(bank, profile, s);
  const r = mainResume(bank, s.tailoring);
  const major = careerMajor(s.career);
  const levels = s.search.jobTypes.map((t) => ({ intern: "internships", new_grad: "new-grad / entry-level roles", any: "roles" })[t]).join(" and ");
  const target = `${major?.id === "other" ? s.career.customMajor || "general" : major?.label ?? "general"} ${levels}`;

  type Out = {
    overall: number;
    percentile: number;
    percentileNote: string;
    categories: { name: string; score: number; summary: string }[];
    strengths: string[];
    issues: { severity: "high" | "medium" | "low"; title: string; detail: string; itemId?: string; index?: number; after?: string; needsInput?: boolean }[];
  };
  const out = await chatJSON<Out>(
    "You are a blunt, experienced recruiter who screens thousands of student and new-grad resumes a year. You rate resumes honestly and give specific, actionable fixes.",
    `Rate this resume for someone applying to: ${target}.
Target role keywords: ${s.search.roleKeywords.slice(0, 12).join(", ")}

RESUME (JSON; each experience/project has an id and numbered bullets):
${JSON.stringify({
  education: r.education,
  experiences: r.experiences.map((i) => ({ id: i.id, title: i.title, org: i.organization, dates: [i.startDate, i.endDate], bullets: i.bullets.map((b, idx) => ({ idx, b })), tech: i.technologies })),
  projects: r.projects.map((i) => ({ id: i.id, title: i.title, bullets: i.bullets.map((b, idx) => ({ idx, b })), tech: i.technologies })),
  skills: r.skills,
  extras: r.extras,
})}

Return JSON:
{
  "overall": 0-100,
  "percentile": 0-100,   // your estimate of where this resume ranks among typical applicants for these roles
  "percentileNote": string, // one sentence explaining the estimate
  "categories": [ {"name": "Impact & results" | "Relevance to target roles" | "Writing & clarity" | "ATS & keywords" | "Experience strength", "score": 0-100, "summary": string} ],
  "strengths": string[],   // 2-4 specific strengths
  "issues": [ {
    "severity": "high" | "medium" | "low",
    "title": string, "detail": string,
    "itemId": string, "index": number,   // when the fix is a rewrite of one bullet
    "after": string,                     // the rewritten bullet
    "needsInput": boolean                // true if the best fix needs a real number or fact only the candidate knows
  } ]   // 4-10 issues, most important first
}

Rules for rewrites: keep every fact true to the original; never invent numbers, tools or outcomes. If a bullet needs a metric you don't have, write the improved bullet without one and set needsInput true.
${WRITING_RULES}`,
    { temperature: 0.2 },
  );

  const items = new Map(bank.items.map((i) => [i.id, i]));
  const aiIssues: RateIssue[] = (out.issues || []).map((x, k) => {
    const item = x.itemId ? items.get(x.itemId) : undefined;
    const before = item && typeof x.index === "number" ? item.bullets[x.index] : undefined;
    return {
      id: `ai-${k}`,
      severity: x.severity || "medium",
      title: x.title,
      detail: x.detail,
      needsInput: !!x.needsInput,
      fix: item && before && x.after && x.after !== before ? { itemId: item.id, index: x.index!, before, after: x.after } : undefined,
    };
  });

  const order = { high: 0, medium: 1, low: 2 };
  return {
    overall: clamp(out.overall),
    percentile: clamp(out.percentile),
    percentileNote: out.percentileNote || "",
    target,
    categories: (out.categories || []).map((c) => ({ ...c, score: clamp(c.score) })),
    strengths: out.strengths || [],
    issues: [...aiIssues, ...rules].sort((a, b) => order[a.severity] - order[b.severity]),
    ratedAt: new Date().toISOString(),
  };
}

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));

/**
 * Apply accepted edits to the bank. index -1 appends a new bullet; an empty "after" removes one.
 * Skips any bullet that changed since the suggestion was made.
 */
export function applyFixes(bank: ResumeBank, fixes: RateFix[], skills?: SkillGroup[]): { bank: ResumeBank; applied: number } {
  let applied = 0;
  // Apply removals last and from the end so indexes stay valid.
  const ordered = [...fixes].sort((a, b) => Number(!a.after) - Number(!b.after) || b.index - a.index);
  for (const f of ordered) {
    const item = bank.items.find((i) => i.id === f.itemId);
    if (!item) continue;
    if (f.index === -1) {
      if (f.after.trim()) item.bullets.push(f.after.trim());
      applied++;
    } else if (item.bullets[f.index] === f.before) {
      if (f.after.trim()) item.bullets[f.index] = f.after.trim();
      else item.bullets.splice(f.index, 1);
      applied++;
    }
  }
  if (skills?.length) {
    bank.skills = skills;
    applied++;
  }
  return { bank, applied };
}

/** "Tell the AI what to change": turn a plain instruction into concrete, previewable edits. */
export async function reviseWithInstruction(
  bank: ResumeBank,
  s: Settings,
  instruction: string,
): Promise<{ fixes: RateFix[]; skills?: SkillGroup[]; note: string }> {
  const r = mainResume(bank, s.tailoring);
  type Out = { edits: { itemId: string; index: number; after: string }[]; skills?: SkillGroup[] | null; note: string };
  const out = await chatJSON<Out>(
    "You edit a candidate's resume exactly as they ask. You change bullet points and the skills section only.",
    `RESUME (each item has an id; bullets are numbered from 0):
${JSON.stringify({
  experiences: r.experiences.map((i) => ({ id: i.id, title: i.title, org: i.organization, bullets: i.bullets.map((b, idx) => ({ idx, b })), tech: i.technologies })),
  projects: r.projects.map((i) => ({ id: i.id, title: i.title, bullets: i.bullets.map((b, idx) => ({ idx, b })), tech: i.technologies })),
  skills: r.skills,
})}

WHAT THE CANDIDATE WANTS:
"""
${instruction.slice(0, 2000)}
"""

Rules:
- Never change company names, job titles, project names or dates.
- Only use facts already in the resume or stated in the candidate's request. Never invent numbers or tools.
- To rewrite a bullet: {"itemId", "index", "after"}. To add a bullet: index -1. To remove a bullet: "after": "".
- Only include "skills" if the request is about the skills section; then return the full new skills list.
- "note": one short sentence on what you changed, or why you couldn't.
${WRITING_RULES}

Return {"edits": [...], "skills": [...] | null, "note": string}`,
    { temperature: 0.3 },
  );
  const items = new Map(bank.items.map((i) => [i.id, i]));
  const fixes: RateFix[] = [];
  for (const e of out.edits || []) {
    const item = items.get(e.itemId);
    if (!item) continue;
    if (e.index === -1) fixes.push({ itemId: item.id, index: -1, before: "", after: e.after || "" });
    else if (typeof item.bullets[e.index] === "string" && item.bullets[e.index] !== e.after) fixes.push({ itemId: item.id, index: e.index, before: item.bullets[e.index], after: e.after ?? "" });
  }
  return { fixes, skills: out.skills?.length ? out.skills : undefined, note: out.note || "" };
}
