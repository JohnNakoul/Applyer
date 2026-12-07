import { createHash } from "node:crypto";
import fs from "node:fs";
import { sysGet, sysSet } from "../db";
import { chatJSON } from "../llm";
import type { AtsReport, Profile } from "../types";

export type JdKeywords = { hard: string[]; soft: string[]; title: string[] };

// Common tech terms, used when the AI is unavailable and to double-check its output.
const TECH = [
  "python", "java", "javascript", "typescript", "c++", "c#", "c", "go", "golang", "rust", "kotlin", "swift", "scala", "ruby", "php", "sql", "r",
  "react", "react native", "next.js", "angular", "vue", "node.js", "express", "django", "flask", "fastapi", "spring", "spring boot", ".net", "rails",
  "graphql", "rest", "grpc", "html", "css", "tailwind", "redux",
  "aws", "gcp", "azure", "docker", "kubernetes", "terraform", "linux", "git", "ci/cd", "jenkins", "github actions",
  "postgresql", "mysql", "mongodb", "redis", "kafka", "spark", "hadoop", "elasticsearch", "dynamodb", "snowflake", "bigquery",
  "pytorch", "tensorflow", "scikit-learn", "pandas", "numpy", "machine learning", "deep learning", "llm", "nlp", "computer vision",
  "distributed systems", "microservices", "data structures", "algorithms", "object-oriented", "unix", "bash", "android", "ios",
];

const ALIASES: Record<string, string[]> = {
  "node.js": ["node", "nodejs"],
  "next.js": ["nextjs", "next"],
  javascript: ["js", "es6"],
  typescript: ["ts"],
  postgresql: ["postgres", "psql"],
  golang: ["go"],
  go: ["golang"],
  kubernetes: ["k8s"],
  "ci/cd": ["cicd", "continuous integration"],
  "machine learning": ["ml"],
  gcp: ["google cloud"],
  aws: ["amazon web services"],
  "c++": ["cpp"],
  "object-oriented": ["oop", "object oriented"],
  rest: ["restful", "rest api", "rest apis"],
};

function containsTerm(haystack: string, term: string): boolean {
  const variants = [term, ...(ALIASES[term.toLowerCase()] || [])];
  return variants.some((v) => {
    const esc = v.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9+#])${esc}($|[^a-z0-9+#])`, "i").test(haystack);
  });
}

export function dictionaryKeywords(jd: string): string[] {
  const t = jd.toLowerCase();
  return TECH.filter((k) => k.length > 1 && containsTerm(t, k));
}

export async function extractKeywords(jd: string, title: string): Promise<JdKeywords> {
  const dict = dictionaryKeywords(jd);
  // Many users get the same posting: read its keywords once and share them (they say nothing about any one user).
  const key = `kw:${createHash("sha1").update(`${title}
${jd.slice(0, 12000)}`).digest("hex").slice(0, 32)}`;
  const cached = await sysGet<{ at: string; v: JdKeywords } | null>(key, null).catch(() => null);
  if (cached?.v?.hard?.length) return cached.v;
  try {
    const k = await chatJSON<JdKeywords>(
      "You are an ATS (applicant tracking system) keyword analyst.",
      `From this job description, list the keywords an ATS would screen a resume for.
Return {"hard": string[], "soft": string[], "title": string[]}:
- "hard": concrete technical skills, languages, frameworks, tools, platforms, CS concepts (max 25, most important first, short canonical names like "Python", "React", "Distributed Systems")
- "soft": important non-technical qualities (max 6)
- "title": key words from the job title (e.g. "Software Engineer", "Intern")

JOB TITLE: ${title}
JOB DESCRIPTION:
"""
${jd.slice(0, 12000)}
"""`,
      { temperature: 0 },
    );
    const hard = Array.from(new Set([...(k.hard || []), ...dict.filter((d) => !(k.hard || []).some((h) => h.toLowerCase() === d))])).slice(0, 30);
    const out = { hard, soft: (k.soft || []).slice(0, 6), title: k.title || [] };
    await sysSet(key, { at: new Date().toISOString(), v: out }).catch(() => {});
    return out;
  } catch {
    return { hard: dict, soft: [], title: [] };
  }
}

/** Score a rendered PDF the way a parser-based ATS sees it: by the text it can extract. */
export async function scoreResume(pdfPath: string, keywords: JdKeywords, profile: Profile, pages: number, onePage: boolean): Promise<AtsReport> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const doc = await getDocumentProxy(new Uint8Array(fs.readFileSync(pdfPath)));
  const { text } = await extractText(doc, { mergePages: true });
  const t = String(text);
  const lower = t.toLowerCase();

  const matched = keywords.hard.filter((k) => containsTerm(lower, k));
  const missing = keywords.hard.filter((k) => !matched.includes(k));
  const softMatched = keywords.soft.filter((k) => containsTerm(lower, k)).length;

  const digits = (s: string) => s.replace(/\D/g, "");
  const parseChecks = [
    { name: "Text is extractable", ok: t.trim().length > 300 },
    { name: "Name found", ok: !!profile.lastName && lower.includes(profile.lastName.toLowerCase()) },
    { name: "Email found", ok: !!profile.email && lower.includes(profile.email.toLowerCase()) },
    { name: "Phone found", ok: !!profile.phone && digits(t).includes(digits(profile.phone).slice(-7)) },
    { name: "Standard section headings", ok: /education/i.test(t) && /(experience|projects)/i.test(t) && /skills/i.test(t) },
    { name: onePage ? "Fits on one page" : "Reasonable length", ok: onePage ? pages <= 1 : pages <= 2, detail: `${pages} page(s)` },
  ];

  const keywordScore = keywords.hard.length ? (matched.length / keywords.hard.length) * 100 : 70;
  const softScore = keywords.soft.length ? (softMatched / keywords.soft.length) * 100 : 100;
  const parseScore = (parseChecks.filter((c) => c.ok).length / parseChecks.length) * 100;
  const score = Math.round(keywordScore * 0.7 + softScore * 0.1 + parseScore * 0.2);

  return { score, keywordScore: Math.round(keywordScore), matched, missing, parseChecks, pages };
}
