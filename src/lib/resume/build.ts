import { chatJSON } from "../llm";
import { WRITING_RULES } from "../writing";

/**
 * Resume builder: turn a plain-words description of a job or project into resume bullets,
 * plus follow-up questions for facts that would make them stronger (numbers, scale, results).
 */
export async function draftBullets(input: {
  kind: "experience" | "project";
  title: string;
  organization?: string;
  description: string;
  technologies: string[];
  targetRoles: string[];
}): Promise<{ bullets: string[]; technologies: string[]; followUps: string[] }> {
  const out = await chatJSON<{ bullets: string[]; technologies: string[]; followUps: string[] }>(
    `You write resume bullets in the style of Jake's Resume (the popular one-page LaTeX template): one line or two, past tense, starting with a strong verb, describing what was built or done, how, and the result.
Only use facts from the candidate's description. Never invent numbers, users, percentages, tools or outcomes. If a result would be stronger with a number the candidate didn't give, write the bullet without it and ask for it in followUps.
${WRITING_RULES}`,
    `${input.kind === "experience" ? `ROLE: ${input.title} at ${input.organization || "(organization)"}` : `PROJECT: ${input.title}`}
TECHNOLOGIES THEY MENTIONED: ${input.technologies.join(", ") || "(none listed)"}
TARGET ROLES: ${input.targetRoles.slice(0, 6).join(", ")}

WHAT THEY DID, IN THEIR WORDS:
"""
${input.description.slice(0, 4000)}
"""

Return {"bullets": string[] (3-4 bullets), "technologies": string[] (every tool/language/framework mentioned or clearly implied by their description), "followUps": string[] (0-3 short questions asking for specific facts, e.g. "Roughly how many people used it?")}`,
    { temperature: 0.4 },
  );
  return { bullets: out.bullets || [], technologies: out.technologies || input.technologies, followUps: out.followUps || [] };
}

/** Suggest skills groups from everything entered so far. */
export async function suggestSkills(items: { title: string; technologies: string[]; bullets: string[] }[], extra: string): Promise<{ name: string; items: string[] }[]> {
  const out = await chatJSON<{ skills: { name: string; items: string[] }[] }>(
    "You organize a candidate's skills into the Technical Skills section of Jake's Resume. Only include skills that appear in their entries or that they listed. Never add new ones.",
    `ENTRIES:\n${JSON.stringify(items)}\n\nOTHER SKILLS THEY LISTED: ${extra || "(none)"}\n\nReturn {"skills": [{"name": "Languages" | "Frameworks" | "Developer Tools" | "Libraries" | other fitting group, "items": string[]}]} with 2-4 groups.`,
    { temperature: 0.1 },
  );
  return (out.skills || []).filter((g) => g.items?.length);
}
