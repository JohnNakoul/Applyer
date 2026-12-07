import path from "node:path";
import { chatJSON } from "../llm";
import type { ResumeBank, ResumeItem, ResumeSection } from "../types";

const SECTIONS: ResumeSection[] = ["summary", "experience", "education", "projects", "skills", "extras"];

/** Extract plain text from PDF, DOCX, LaTeX, Markdown or plain text. */
export async function extractText(buf: Buffer, filename: string): Promise<{ text: string; format: string }> {
  const ext = path.extname(filename).toLowerCase();
  if (ext === ".pdf") {
    const { extractText: pdfText, getDocumentProxy } = await import("unpdf");
    const doc = await getDocumentProxy(new Uint8Array(buf));
    const { text } = await pdfText(doc, { mergePages: true });
    // Links like "LinkedIn" or your name often hide the real address; list the addresses so the AI can use them.
    const urls = new Set<string>();
    for (let i = 1; i <= doc.numPages; i++) {
      const annots = (await (await doc.getPage(i)).getAnnotations().catch(() => [])) as { url?: string }[];
      for (const a of annots) if (a.url && /^https?:|^mailto:/i.test(a.url)) urls.add(a.url);
    }
    return { text: String(text) + (urls.size ? `\n\nLinks in the document: ${[...urls].join(" , ")}` : ""), format: "pdf" };
  }
  if (ext === ".docx") {
    const mammoth = await import("mammoth");
    const r = await mammoth.extractRawText({ buffer: buf });
    return { text: r.value, format: "docx" };
  }
  if (ext === ".tex") return { text: buf.toString("utf8"), format: "latex" };
  if (ext === ".md" || ext === ".txt" || ext === "") return { text: buf.toString("utf8"), format: ext.slice(1) || "text" };
  if (ext === ".doc" || ext === ".rtf" || ext === ".odt")
    throw new Error(`${ext} isn't supported directly. Save it as PDF or DOCX and upload that.`);
  return { text: buf.toString("utf8"), format: "text" };
}

const ITEM_SCHEMA = `{
  "kind": "experience" | "project",
  "title": string,            // role title (experience) or project name (project)
  "organization": string,     // company / org for experiences; "" for projects
  "location": string,
  "link": string,             // project URL if any
  "startDate": string,        // as written, e.g. "May 2024"
  "endDate": string,          // e.g. "Aug 2024" or "Present"
  "bullets": string[],        // verbatim bullet points
  "technologies": string[]    // every language/framework/tool mentioned for this item
}`;

const uid = () => Math.random().toString(36).slice(2, 10);

/** Contact details read from the resume header, used to pre-fill the profile during setup. */
export type ResumeContact = {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  city?: string;
  region?: string;
  country?: string;
  linkedin?: string;
  github?: string;
  portfolio?: string;
};

export async function structureResume(text: string, filename: string, format: string): Promise<{ bank: ResumeBank; contact: ResumeContact }> {
  type Out = {
    sectionOrder?: string[];
    contact?: ResumeContact;
    summary?: string;
    items: Omit<ResumeItem, "id">[];
    skills: { name: string; items: string[] }[];
    education: ResumeBank["education"];
    extras: ResumeBank["extras"];
  };
  const out = await chatJSON<Out>(
    `You convert resumes (which may be LaTeX source, PDF text or Word text) into structured JSON. Copy content verbatim; never invent anything. Strip LaTeX commands but keep their text.`,
    `Convert this resume into JSON with this shape:
{
  "contact": { "firstName": string, "lastName": string, "email": string, "phone": string, "city": string, "region": string, "country": string, "linkedin": string, "github": string, "portfolio": string },   // full URLs, taken from "Links in the document" when the visible text is just a name or "LinkedIn"; "" when not on the resume; region = state/province; infer country from the city/region if obvious
  "summary": string | null,
  "items": [ ${ITEM_SCHEMA} ],
  "skills": [ { "name": "Languages" | "Frameworks" | "Developer Tools" | ..., "items": string[] } ],
  "education": [ { "school": string, "degree": string, "field": string, "gpa": string, "startDate": string, "endDate": string, "location": string } ],   // one entry per degree; "degree" is the degree name only (e.g. "Bachelor of Engineering"), "field" the major (e.g. "Software Engineering")
  "extras": [ { "heading": string, "lines": string[] } ],   // awards, certifications, leadership, etc.
  "sectionOrder": string[]   // the order the sections appear on THIS resume, using only: "summary", "experience", "education", "projects", "skills", "extras"
}

RESUME (${format}):
"""
${text.slice(0, 30000)}
"""`,
  );
  const bank: ResumeBank = {
    summary: out.summary || undefined,
    items: (out.items || []).map((i) => ({ ...i, id: uid(), bullets: i.bullets || [], technologies: i.technologies || [], onMainResume: true })),
    skills: out.skills || [],
    education: out.education || [],
    extras: out.extras || [],
    source: { filename, format, importedAt: new Date().toISOString() },
    sectionOrder: [...new Set((out.sectionOrder || []).filter((k): k is ResumeSection => SECTIONS.includes(k as ResumeSection)))],
  };
  return { bank, contact: out.contact || {} };
}

/** Pull extra experiences/projects out of any document (a list, an old resume, notes...). */
export async function extractItems(text: string): Promise<ResumeItem[]> {
  const out = await chatJSON<{ items: Omit<ResumeItem, "id">[] }>(
    `You extract work experiences and projects from documents into JSON. Copy content faithfully; if an item has no bullet points, write 2-3 concise resume bullets that only restate facts present in the text.`,
    `Extract every experience and project into {"items": [ ${ITEM_SCHEMA} ]}.

DOCUMENT:
"""
${text.slice(0, 30000)}
"""`,
  );
  return (out.items || []).map((i) => ({ ...i, id: uid(), bullets: i.bullets || [], technologies: i.technologies || [], onMainResume: false }));
}
