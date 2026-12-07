/** Renders every built-in template to a PNG the same way the thumbnail route does, with timings. */
import { chromium } from "playwright";
import { withFonts } from "../../src/lib/resume/fonts";
import { renderTemplate, TEMPLATES, type TemplateId } from "../../src/lib/resume/templates";
import type { Profile, TailoredResume } from "../../src/lib/types";

const R: TailoredResume = { experiences: [{ id: "a", kind: "experience", title: "Intern", organization: "Acme", startDate: "May 2025", endDate: "Aug 2025", technologies: [], bullets: ["Did a thing", "Did another"] }], projects: [], skills: [{ name: "Languages", items: ["Python"] }], education: [{ school: "U", degree: "BSc", field: "CS" }], extras: [] };
const P = { firstName: "A", lastName: "B", email: "a@b.c", phone: "1", address: { city: "X", region: "Y", country: "Z" }, links: {} } as Profile;
async function main() {
const b = await chromium.launch();
for (const t of TEMPLATES) {
  const page = await b.newPage({ viewport: { width: 816, height: 1056 } });
  const t0 = Date.now();
  try {
    const html = renderTemplate({ id: t.id as TemplateId, accent: "#2b59c3" }, R, P);
    await page.setContent(withFonts(`<div style="padding:48px 52px">${html}</div>`), { timeout: 20000 });
    await page.screenshot({ type: "png", clip: { x: 0, y: 0, width: 816, height: 1056 }, timeout: 20000 });
    console.log(t.id, "ok", Date.now() - t0, "ms");
  } catch (e) {
    console.log(t.id, "FAILED", Date.now() - t0, "ms", String(e).slice(0, 200));
  }
  await page.close();
}
await b.close();
}
void main();
