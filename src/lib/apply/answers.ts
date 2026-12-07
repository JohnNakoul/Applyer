import { chatJSON } from "../llm";
import { WRITING_RULES } from "../writing";
import type { Profile, TailoredResume, WorkCountry } from "../types";
import type { Field } from "./scan";

export type Answer = { key: string; label: string; value: string | string[] | boolean; source: "profile" | "bank" | "ai"; reusable?: boolean };

export type FillContext = {
  profile: Profile;
  resume: TailoredResume;
  job: { title: string; company: string; location: string; description: string };
  resumePath: string;
  coverLetterPath?: string;
  coverLetterText?: string;
  /** Upload the cover letter even when the field is optional. */
  coverLetterAlways?: boolean;
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const DECLINE = /decline|prefer not|don'?t wish|do not wish|not to (answer|say|disclose)|choose not|not wish to/i;

/** Pick the option that best matches the desired answer, or null if nothing is close. */
export function bestOption(desired: string, options: string[]): string | null {
  const d = norm(desired);
  if (!d || !options.length) return null;
  if (DECLINE.test(desired)) {
    const o = options.find((x) => DECLINE.test(x));
    if (o) return o;
  }
  const exact = options.find((o) => norm(o) === d);
  if (exact) return exact;
  if (/^yes\b/.test(d)) return options.find((o) => /^yes\b/i.test(o.trim())) ?? null;
  if (/^no\b/.test(d)) return options.find((o) => /^no\b/i.test(o.trim())) ?? null;
  const starts = options.find((o) => norm(o).startsWith(d) || d.startsWith(norm(o)));
  if (starts && norm(starts).length >= 2) return starts;
  const inc = options.find((o) => norm(o).length >= 3 && (norm(o).includes(d) || d.includes(norm(o))));
  if (inc) return inc;
  const dt = new Set(d.split(" "));
  let best: string | null = null;
  let bestScore = 0;
  for (const o of options) {
    const ot = new Set(norm(o).split(" "));
    const inter = [...dt].filter((t) => ot.has(t)).length;
    const score = inter / Math.max(1, Math.min(dt.size, ot.size));
    if (score > bestScore) {
      bestScore = score;
      best = o;
    }
  }
  return bestScore >= 0.5 ? best : null;
}

function jobCountry(location: string): "US" | "Canada" {
  return /canada|\b(ON|BC|QC|AB|MB|SK|NS)\b|toronto|vancouver|montr|waterloo|ottawa/i.test(location) ? "Canada" : "US";
}

/** Rules that answer the common fields straight from the profile. */
function fromProfile(f: Field, ctx: FillContext): string | boolean | null {
  const p = ctx.profile;
  const l = f.label.toLowerCase();
  const edu = p.education[0];
  const yn = (b: boolean) => (b ? "Yes" : "No");
  const country = jobCountry(ctx.job.location);
  const latest = ctx.resume.experiences[0];

  if (f.kind === "file") {
    if (/cover/.test(l)) return f.required || ctx.coverLetterAlways ? (ctx.coverLetterPath ?? null) : null;
    if (/resume|cv|curriculum/.test(l) || !/cover|transcript|portfolio|writing/.test(l)) return ctx.resumePath;
    return null;
  }
  if (/preferred (first )?name|nickname/.test(l)) return p.preferredName || p.firstName;
  if (/first name|given name|forename/.test(l)) return p.firstName;
  if (/last name|surname|family name/.test(l)) return p.lastName;
  if (/^(full |legal )?name$|full name|legal name|^your name/.test(l)) return `${p.firstName} ${p.lastName}`;
  if (/e-?mail/.test(l)) return p.email;
  if (/phone|mobile|cell/.test(l) && !/type|country code|extension/.test(l)) return p.phone;
  if (/linkedin/.test(l)) return p.links.linkedin || null;
  if (/github/.test(l)) return p.links.github || null;
  if (/portfolio|personal (web)?site|^website|other website/.test(l)) return p.links.portfolio || p.links.github || null;
  if (/pronoun/.test(l)) return p.pronouns || null;
  if (/current (company|employer)|^(company|organization|org)$/.test(l)) return latest?.organization || edu?.school || null;
  if (/current (title|role|position)/.test(l)) return latest?.title || null;
  if (/^(current )?(location|city)\b|where are you (located|based)/.test(l)) return [p.address.city, p.address.region, p.address.country].filter(Boolean).join(", ");
  if (/postal|zip/.test(l)) return p.address.postalCode || null;
  if (/street|address line 1|^address/.test(l)) return p.address.street || null;
  if (/^(state|province)/.test(l)) return p.address.region || null;
  if (/^country$|country of residence/.test(l)) return p.address.country || null;
  if (edu) {
    if (/school|university|college|institution/.test(l)) return edu.school;
    if (/discipline|major|field of study|area of study/.test(l)) return edu.field;
    if (/^degree|degree (type|level)|highest (level of )?education/.test(l)) return edu.degree;
    if (/gpa|grade point/.test(l)) return edu.gpa || null;
    if (/graduat/.test(l) && !/^(are|have|do|will) you/.test(l)) return edu.endDate || null;
  }
  if (/salary|compensation|pay expectation/.test(l)) return p.salaryExpectation || null;
  if (/how did you (hear|find|learn)|where did you (hear|find)|referral source|^source$/.test(l)) return p.howDidYouHear;
  // Work authorization: use the country the question names, otherwise the job's country.
  const named: WorkCountry | null = /\b(canada|canadian)\b/.test(l) ? "Canada" : /united states|\bu\.s\.|\busa\b|\bamerica/.test(l) ? "US" : null; // not bare "us": "require us to sponsor"
  const wa = p.workAuth[named ?? country];
  if (/sponsor/.test(l)) {
    const future = /future/.test(l);
    const nowOnly = /\b(now|currently|at this time|today)\b/.test(l) && !future;
    return yn(nowOnly ? wa.needsSponsorshipNow : future && !/\bnow\b/.test(l) ? wa.needsSponsorshipFuture : wa.needsSponsorshipNow || wa.needsSponsorshipFuture);
  }
  if (/authori[sz]ed to work|legally (authorized|eligible|able)|eligib\w+ to work|right to work|work authori[sz]ation|permitted to work/.test(l)) return yn(wa.authorized);
  if (/security clearance|active clearance/.test(l)) return (named ?? country) === "US" ? wa.clearance || "None" : "No";
  if (wa.status && /(immigration|visa|citizenship|residency|work permit) status|current status in|which (best )?describes your (status|work authori[sz]ation)/.test(l)) return wa.status;
  if (wa.status && /^are you an? .*(citizen|permanent resident)|citizen or (a )?permanent resident/.test(l)) {
    const isCitizen = /citizen/i.test(wa.status) && !/non-?citizen/i.test(wa.status);
    const isPR = /permanent resident|green card/i.test(wa.status);
    return yn(/permanent resident/.test(l) && !/citizen/.test(l) ? isPR : /citizen or (a )?permanent resident/.test(l) ? isCitizen || isPR : isCitizen);
  }
  if (/relocat/.test(l)) return yn(named || /relocat\w* to/.test(l) ? wa.relocate : p.availability.willingToRelocate);
  if (/(earliest|available to) start|start date|availability date/.test(l)) return p.availability.earliestStart || null;
  if (/hispanic|latin[oa]/.test(l)) return p.eeo.hispanicLatino;
  if (/\bgender\b|\bsex\b/.test(l)) return p.eeo.gender;
  if (/\brace\b|ethnicity/.test(l)) return p.eeo.race;
  if (/veteran/.test(l)) return p.eeo.veteran;
  if (/disabilit/.test(l)) return p.eeo.disability;
  if (/cover letter/.test(l) && (f.kind === "textarea" || f.kind === "text")) return ctx.coverLetterText ?? null;
  return null;
}

function fromBank(f: Field, p: Profile): string | null {
  const q = new Set(norm(f.label).split(" ").filter((w) => w.length > 2));
  if (!q.size) return null;
  let best: string | null = null;
  let bestScore = 0;
  for (const a of p.answers) {
    const t = new Set(norm(a.question).split(" ").filter((w) => w.length > 2));
    const inter = [...q].filter((w) => t.has(w)).length;
    const score = inter / Math.max(q.size, t.size);
    if (score > bestScore) {
      bestScore = score;
      best = a.answer;
    }
  }
  return bestScore >= 0.75 ? best : null;
}

function choiceOk(f: Field, v: string | boolean): boolean {
  if (typeof v === "boolean") return f.kind === "checkbox";
  if (f.options?.length) return bestOption(v, f.options) !== null;
  return true;
}

/** Decide an answer for every field: profile rules, then the answer bank, then the AI for the rest. */
export async function decideAnswers(fields: Field[], ctx: FillContext): Promise<Answer[]> {
  const answers: Answer[] = [];
  const pending: Field[] = [];
  for (const f of fields) {
    const v = fromProfile(f, ctx);
    if (v !== null && v !== "" && choiceOk(f, v)) {
      answers.push({ key: f.key, label: f.label, value: v, source: "profile" });
      continue;
    }
    const b = f.kind === "file" ? null : fromBank(f, ctx.profile);
    if (b && choiceOk(f, b)) {
      answers.push({ key: f.key, label: f.label, value: b, source: "bank" });
      continue;
    }
    if (f.kind === "file") continue; // optional uploads we don't have (transcripts, etc.)
    if (f.value && f.kind !== "checkbox") continue; // already filled (e.g. parsed from resume)
    pending.push(f);
  }
  if (!pending.length) return answers;

  const { accountPassword: _pw, ...safeProfile } = ctx.profile;
  void _pw;
  type Out = { answers: { key: string; value: string | string[] | boolean; reusable?: boolean }[] };
  const out = await chatJSON<Out>(
    "You fill out job application forms on behalf of a candidate, answering exactly as the candidate would, consistently with their profile.",
    `CANDIDATE PROFILE:
${JSON.stringify(safeProfile)}

CANDIDATE RESUME (for this application):
${JSON.stringify({ experiences: ctx.resume.experiences.map((e) => ({ title: e.title, org: e.organization, dates: [e.startDate, e.endDate], bullets: e.bullets })), projects: ctx.resume.projects.map((p) => ({ name: p.title, tech: p.technologies, bullets: p.bullets })), skills: ctx.resume.skills, education: ctx.resume.education })}

JOB: ${ctx.job.title} at ${ctx.job.company} (${ctx.job.location})
JOB DESCRIPTION (excerpt):
${ctx.job.description.slice(0, 4000)}

FORM FIELDS TO ANSWER:
${JSON.stringify(pending.map((f) => ({ key: f.key, kind: f.kind, question: f.label, required: f.required, options: f.options })))}

Rules:
- For fields with "options", the value MUST be copied exactly from the options (an array of options for "checkboxgroup").
- "checkbox" values are true/false. Check acknowledgements, consents, privacy/terms agreements and "I certify the information is accurate" (true). Do not opt into marketing unless required.
- Factual questions (age 18+, previously employed here, non-compete, etc.): infer from the profile; if the profile doesn't say, give the most typical honest answer for a student/new grad (e.g. not previously employed, no non-compete, over 18).
- Open-ended questions ("Why do you want to work here?", "Tell us about a project"): write a specific, genuine 2-5 sentence answer in first person using the resume and job description.
- Dates: use the format the question implies (MM/YYYY if unsure).
- If an optional field truly cannot be answered, use "". Never leave a required field empty.
${WRITING_RULES}
- Set "reusable": true for answers that don't depend on this specific job/company (e.g. "Are you over 18?"), false otherwise.

Return {"answers": [{"key": string, "value": string | string[] | boolean, "reusable": boolean}]}`,
    { temperature: 0.3 },
  );
  const byKey = new Map(pending.map((f) => [f.key, f]));
  for (const a of out.answers || []) {
    const f = byKey.get(a.key);
    if (!f || a.value === "" || a.value === null || a.value === undefined) continue;
    answers.push({ key: a.key, label: f.label, value: a.value, source: "ai", reusable: !!a.reusable && f.kind !== "textarea" });
  }
  return answers;
}
