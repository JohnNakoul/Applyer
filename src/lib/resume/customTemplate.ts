import path from "node:path";
import { kvGet, kvSet } from "../db";
import { chatJSON, chatJSONWithImages } from "../llm";
import { renderMustache, sanitizeTemplate, templateData } from "./templates";
import type { Profile, TailoredResume } from "../types";

/**
 * "Upload your own template": recreate the look of any resume (PDF, Word, LaTeX, image) as an
 * Applyer template. The AI sees the page (rendered to an image) and/or its source, and writes
 * HTML + CSS with placeholders. The result is sanitized and test-rendered before it's saved.
 */

export type CustomTemplate = { html: string; sourceName: string; createdAt: string };

export const getCustomTemplate = () => kvGet<CustomTemplate | null>("customTemplate", null);
export const deleteCustomTemplate = () => kvSet("customTemplate", null);

const PLACEHOLDERS = `Available data (Mustache syntax: {{field}}, {{#list}}...{{/list}} repeats or shows if present, {{^list}}...{{/list}} shows if empty):
- {{name}} {{firstName}} {{lastName}} {{email}} {{phone}} {{location}} {{linkedin}} {{github}} {{portfolio}} {{contactLine}}
- {{#contact}}{{text}}{{/contact}}  (each contact item)
- {{#summary}}{{summary}}{{/summary}}
- {{#education}} {{school}} {{degree}} {{field}} {{degreeLine}} {{gpa}} {{location}} {{dates}} {{/education}}
- {{#experience}} {{title}} {{organization}} {{location}} {{dates}} {{technologies}} {{#bullets}}{{text}}{{/bullets}} {{/experience}}
- {{#projects}} {{title}} {{link}} {{dates}} {{technologies}} {{#bullets}}{{text}}{{/bullets}} {{/projects}}
- {{skillsHeading}} and {{#skills}} {{name}} {{items}} {{/skills}}
- {{#extras}} {{heading}} {{#lines}}{{text}}{{/lines}} {{/extras}}  (awards, certifications, languages…)`;

const RULES = `Write an HTML fragment (no <html>/<head>/<body> tags needed) with one <style> block, that reproduces this resume's LAYOUT and TYPOGRAPHY as closely as you can: section order, heading style, fonts, spacing, alignment of dates, separators, columns, colors.
Rules:
- Use the placeholders below instead of the original person's details. Every section that exists in the original must be driven by the data (no hard-coded names, jobs, schools or bullet text).
- Only system fonts: "Times New Roman", Georgia, Garamond, Cambria, Arial, Helvetica, Calibri, "Segoe UI", with a generic fallback.
- No scripts, no external URLs, no images.
- Page is US Letter; the printer adds 0.5in margins, so do not add page margins. Body text must use font-size: var(--fs). Size everything else in em.
- Keep real, selectable text (no text in images, no CSS content tricks) so ATS can read it.

${PLACEHOLDERS}

Return {"html": string}`;

const SAMPLE: TailoredResume = {
  experiences: [{ id: "a", kind: "experience", title: "Software Engineer Intern", organization: "Example Corp", location: "Toronto, ON", startDate: "May 2025", endDate: "Aug 2025", technologies: ["Python"], bullets: ["SAMPLE_BULLET built a thing"] }],
  projects: [{ id: "b", kind: "project", title: "Sample Project", technologies: ["React"], bullets: ["Made a sample project"] }],
  skills: [{ name: "Languages", items: ["Python", "SQL"] }],
  education: [{ school: "Sample University", degree: "BSc", field: "Computer Science", endDate: "2027" }],
  extras: [],
};
const SAMPLE_PROFILE = { firstName: "SAMPLE_NAME", lastName: "Person", email: "s@example.com", phone: "555", address: { city: "Toronto", region: "ON", country: "Canada" }, links: {} } as unknown as Profile;

async function pdfPageImages(buf: Buffer): Promise<Buffer[]> {
  const { renderPageAsImage, getDocumentProxy } = await import("unpdf");
  const doc = await getDocumentProxy(new Uint8Array(buf));
  const pages = Math.min(doc.numPages, 2);
  const out: Buffer[] = [];
  for (let i = 1; i <= pages; i++) {
    const img = await renderPageAsImage(new Uint8Array(buf), i, { canvasImport: () => import("@napi-rs/canvas"), scale: 1.6 });
    out.push(Buffer.from(img));
  }
  return out;
}

export async function createCustomTemplate(buf: Buffer, filename: string): Promise<CustomTemplate> {
  const ext = path.extname(filename).toLowerCase();
  let images: Buffer[] = [];
  let source = "";

  if (ext === ".pdf") images = await pdfPageImages(buf);
  else if ([".png", ".jpg", ".jpeg", ".webp"].includes(ext)) {
    if (ext !== ".png") {
      // Normalize to PNG for the model.
      const { createCanvas, loadImage } = await import("@napi-rs/canvas");
      const img = await loadImage(buf);
      const c = createCanvas(img.width, img.height);
      c.getContext("2d").drawImage(img, 0, 0);
      images = [Buffer.from(await c.encode("png"))];
    } else images = [buf];
  } else if (ext === ".docx") {
    const mammoth = await import("mammoth");
    source = (await mammoth.convertToHtml({ buffer: buf })).value;
  } else if (ext === ".tex" || ext === ".html" || ext === ".htm") source = buf.toString("utf8");
  else throw new Error("Upload a PDF, Word (.docx), LaTeX (.tex), HTML or an image (PNG/JPG) of the resume.");

  const intro =
    images.length > 0
      ? "The attached image(s) show a resume. Recreate its design as a reusable template."
      : `This is the source of a resume (${ext === ".docx" ? "Word converted to HTML; fonts and spacing may be partly lost, so infer a clean design from the structure" : ext === ".tex" ? "LaTeX: translate its layout commands into equivalent HTML/CSS" : "HTML"}). Recreate its design as a reusable template.\n\nSOURCE:\n"""\n${source.slice(0, 40000)}\n"""`;
  const system = "You are a meticulous front-end developer who recreates document designs in HTML and CSS.";

  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const prompt = `${intro}\n\n${RULES}${lastError ? `\n\nYour previous attempt failed this check: ${lastError}. Fix it.` : ""}`;
    const out = images.length ? await chatJSONWithImages<{ html: string }>(system, prompt, images, { temperature: 0.2 }) : await chatJSON<{ html: string }>(system, prompt, { temperature: 0.2 });
    const html = sanitizeTemplate(String(out.html || ""));
    const test = renderMustache(html, templateData(SAMPLE, SAMPLE_PROFILE) as unknown as Record<string, unknown>);
    if (!test.includes("SAMPLE_NAME")) lastError = "the person's name placeholder ({{name}} or {{firstName}}) never appears";
    else if (!test.includes("SAMPLE_BULLET")) lastError = "experience bullets ({{#experience}}…{{#bullets}}{{text}}{{/bullets}}…{{/experience}}) are not rendered";
    else if (/\{\{/.test(test)) lastError = "some placeholders are malformed or unknown";
    else {
      const t: CustomTemplate = { html, sourceName: filename, createdAt: new Date().toISOString() };
      await kvSet("customTemplate", t);
      return t;
    }
  }
  throw new Error(`Couldn't turn that file into a template (${lastError}). Try a PDF or a clearer image.`);
}
