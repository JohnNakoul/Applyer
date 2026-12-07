/**
 * Template previews (the pictures in the template picker). Drawing one needs a browser and takes seconds, so each is
 * drawn once, as a small JPEG, and kept in the database until your resume, colour or template changes.
 * `warmThumbnails` draws all of them in one go (after an import or a resume edit), so the picker opens instantly.
 */
import { createHash } from "node:crypto";
import { renderBrowser, resetRenderBrowser } from "../browser";
import { readFile, saveFile, uid } from "../db";
import { getBank, getProfile, getSettings } from "../store";
import type { Profile, TailoredResume } from "../types";
import { getCustomTemplate } from "./customTemplate";
import { withFonts } from "./fonts";
import { mainResume } from "./tailor";
import { renderTemplate, TEMPLATES, type TemplateId } from "./templates";

const SAMPLE: TailoredResume = {
  experiences: [
    { id: "s1", kind: "experience", title: "Software Engineering Intern", organization: "Shopify", location: "Toronto, ON", startDate: "May 2025", endDate: "Aug 2025", technologies: ["Ruby", "React"], bullets: ["Built a checkout analytics service in Ruby on Rails used by 40 merchant teams", "Cut page load time by 32% by moving rendering to the server", "Wrote integration tests that caught 3 release-blocking bugs"] },
    { id: "s2", kind: "experience", title: "Research Assistant", organization: "University Lab", location: "Waterloo, ON", startDate: "Jan 2025", endDate: "Apr 2025", technologies: ["Python"], bullets: ["Trained a text classifier on 120K documents with 91% accuracy", "Automated data cleaning, saving the team 6 hours a week"] },
  ],
  projects: [{ id: "s3", kind: "project", title: "Campus Marketplace", startDate: "2024", endDate: "", technologies: ["TypeScript", "Next.js", "PostgreSQL"], bullets: ["Built a marketplace for used textbooks with 300 student users", "Added full-text search and image uploads"] }],
  skills: [
    { name: "Languages", items: ["Python", "TypeScript", "Java", "SQL"] },
    { name: "Frameworks", items: ["React", "Next.js", "Rails"] },
  ],
  education: [{ school: "University of Waterloo", degree: "Bachelor of Applied Science", field: "Computer Engineering", startDate: "Sep 2023", endDate: "May 2027", gpa: "3.8" }],
  extras: [],
};
const SAMPLE_PROFILE = { firstName: "Alex", lastName: "Morgan", email: "alex@example.com", phone: "+1 555 010 0100", address: { city: "Toronto", region: "ON", country: "Canada" }, links: { linkedin: "linkedin.com/in/alexm", github: "github.com/alexm" } } as Profile;

const validAccent = (a: string) => (/^#[0-9a-f]{6}$/i.test(a) ? a : "#2b59c3");

/** The preview image for one template (from the cache when possible). Throws if the template doesn't exist. */
export async function thumbnail(id: TemplateId | "custom", accentParam?: string | null): Promise<Uint8Array> {
  const s = await getSettings();
  const custom = id === "custom" ? await getCustomTemplate() : null;
  if (!TEMPLATES.some((t) => t.id === id) && !custom) throw new Error("Unknown template");
  const accent = validAccent(accentParam || s.resumeTemplate.accent);
  const bank = await getBank();
  const mine = bank.items.length > 0;
  const html = renderTemplate({ id, accent, customHtml: custom?.html }, mine ? mainResume(bank, s.tailoring) : SAMPLE, mine ? await getProfile() : SAMPLE_PROFILE);
  const key = `thumbs/${createHash("sha1").update(JSON.stringify([id, accent, html, 2])).digest("hex").slice(0, 24)}.jpg`;
  const cached = await readFile(key);
  if (cached) return cached.data;

  // Half-size page (zoomed out), saved as JPEG: a fraction of the old full-size PNG, so it loads much faster.
  const page = await (await renderBrowser()).newPage({ viewport: { width: 408, height: 528 } });
  try {
    await page.setContent(withFonts(`<div style="zoom:.5;padding:48px 52px">${html}</div>`), { timeout: 30_000 });
    const image = await page.screenshot({ type: "jpeg", quality: 82, clip: { x: 0, y: 0, width: 408, height: 528 }, timeout: 30_000 });
    await saveFile(key, image, "image/jpeg").catch(() => {});
    return image;
  } catch (e) {
    await resetRenderBrowser();
    throw e;
  } finally {
    await page.close().catch(() => {});
  }
}

/** Draw every template's preview now (one browser, one after another) so the picker loads instantly later. */
const warming = new Set<number>();
export async function warmThumbnails() {
  const user = uid();
  if (warming.has(user)) return; // already drawing them for you
  warming.add(user);
  try {
    await drawAll();
  } finally {
    warming.delete(user);
  }
}
async function drawAll() {
  const s = await getSettings();
  const ids: (TemplateId | "custom")[] = [...TEMPLATES.map((t) => t.id as TemplateId)];
  if (await getCustomTemplate()) ids.push("custom");
  for (const id of ids) await thumbnail(id, s.resumeTemplate.accent).catch(() => {});
}
