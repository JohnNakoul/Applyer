/**
 * Read-only check: opens real Greenhouse forms, fills a few dropdowns with the server's filler, prints what got picked.
 * Never submits. Run: npx tsx worker/dev/check-dropdowns.ts
 */
import { chromium } from "playwright";
import { fillField, scanFields } from "../../src/lib/apply/fill";

const CASES: { board: string; want: [RegExp, string][] }[] = [
  { board: "robinhood", want: [[/race or ethnicity/i, "Decline to self-identify"], [/military status/i, "I am not a protected veteran"], [/disability status/i, "I do not want to answer"]] },
  { board: "verkada", want: [[/^school/i, "Polytechnique Montréal"], [/^degree/i, "Master of Engineering"], [/^discipline/i, "Software Engineering"], [/gender/i, "Decline to self-identify"]] },
];

async function main() {
const browser = await chromium.launch({ headless: true });
for (const c of CASES) {
  const jobs = (await (await fetch(`https://boards-api.greenhouse.io/v1/boards/${c.board}/jobs`)).json()) as { jobs: { id: number; title: string }[] };
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  // Prefer a posting whose form has the fields we want to try (new-grad forms ask for school and degree).
  let job = jobs.jobs[0];
  let fields: Awaited<ReturnType<typeof scanFields>> = [];
  for (const j of [...jobs.jobs.filter((x) => /new grad|intern|software/i.test(x.title)), ...jobs.jobs].slice(0, 5)) {
    await page.goto(`https://job-boards.greenhouse.io/${c.board}/jobs/${j.id}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(3500);
    job = j;
    fields = await scanFields(page);
    if (c.want.every(([re]) => fields.some((x) => re.test(x.label)))) break;
  }
  console.log(`\n${c.board}: ${job.title}`);
  for (const [re, value] of c.want) {
    const f = fields.find((x) => re.test(x.label));
    if (!f) {
      console.log(`  (no field ${re})`);
      continue;
    }
    const err = await fillField(page, f, { key: f.key, label: f.label, value, source: "profile" });
    const after = (await scanFields(page)).find((x) => x.key === f.key);
    console.log(`  ${f.label.slice(0, 40)} [${f.kind}] ← "${value}": ${err ?? "ok"} → shown "${after?.value ?? ""}"`);
  }
  await page.close();
}
await browser.close();
}
main();
