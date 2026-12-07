import { createHash } from "node:crypto";
import { bad, dynamic } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { renderBrowser, resetRenderBrowser } from "@/lib/browser";
import { readFile, saveFile } from "@/lib/db";
import { withFonts } from "@/lib/resume/fonts";
import { mainResume } from "@/lib/resume/tailor";
import { getCustomTemplate } from "@/lib/resume/customTemplate";
import { renderTemplate, TEMPLATES, type TemplateId } from "@/lib/resume/templates";
import { getBank, getProfile, getSettings } from "@/lib/store";
import type { Profile, TailoredResume } from "@/lib/types";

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

/** PNG thumbnail of a template, using your own resume when you have one. */
export const maxDuration = 60;

const png = (data: Uint8Array) => new Response(new Uint8Array(data), { headers: { "content-type": "image/png", "cache-control": "private, max-age=3600" } });

export const GET = withUser<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  await dynamic();
  const raw = (await params).id;
  // "yours" = your uploaded template ("/custom" is the upload endpoint).
  const id = (raw === "yours" ? "custom" : raw) as TemplateId;
  const custom = id === "custom" ? await getCustomTemplate() : null;
  const s = await getSettings();
  if (!TEMPLATES.some((t) => t.id === id) && !custom) return bad("Unknown template", 404);
  const accent = new URL(req.url).searchParams.get("accent") || s.resumeTemplate.accent;
  const bank = await getBank();
  const mine = bank.items.length > 0;
  const html = renderTemplate({ id, accent: /^#[0-9a-f]{6}$/i.test(accent) ? accent : "#2b59c3", customHtml: custom?.html }, mine ? mainResume(bank, s.tailoring) : SAMPLE, mine ? await getProfile() : SAMPLE_PROFILE);
  // Drawing a preview takes a browser (seconds); the same template + colour + resume always looks the same, so keep it.
  const cacheKey = `thumbs/${createHash("sha1").update(JSON.stringify([id, accent, html])).digest("hex").slice(0, 24)}.png`;
  const cached = await readFile(cacheKey);
  if (cached) return png(cached.data);

  const page = await (await renderBrowser()).newPage({ viewport: { width: 816, height: 1056 } });
  try {
    await page.setContent(withFonts(`<div style="padding:48px 52px">${html}</div>`), { timeout: 30_000 });
    const image = await page.screenshot({ type: "png", clip: { x: 0, y: 0, width: 816, height: 1056 }, timeout: 30_000 });
    await saveFile(cacheKey, image, "image/png").catch(() => {});
    return png(image);
  } catch (e) {
    await resetRenderBrowser();
    return bad(`Couldn't draw the preview: ${e instanceof Error ? e.message.slice(0, 150) : e}`, 500);
  } finally {
    await page.close().catch(() => {});
  }
});
