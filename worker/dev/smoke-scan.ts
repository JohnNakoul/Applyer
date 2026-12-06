// Read-only: opens real application forms and prints the fields the scanner detects. Never fills or submits.
import { chromium } from "playwright";
import { SCAN_JS, type Field } from "../../src/lib/apply/scan";

async function firstJob(): Promise<string[]> {
  const gh = await (await fetch("https://boards-api.greenhouse.io/v1/boards/figma/jobs")).json();
  const lv = await (await fetch("https://api.lever.co/v0/postings/palantir?mode=json&limit=1")).json();
  const ab = await (await fetch("https://api.ashbyhq.com/posting-api/job-board/notion")).json();
  return [`https://job-boards.greenhouse.io/figma/jobs/${gh.jobs[0].id}`, `${lv[0].hostedUrl}/apply`, `${ab.jobs[0].jobUrl}/application`];
}

(async () => {
  const urls = process.argv[2] ? [process.argv[2]] : await firstJob();
  const browser = await chromium.launch({ headless: true });
  for (const url of urls) {
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.waitForTimeout(4000);
    const fields = (await page.evaluate(`(${SCAN_JS})(null)`)) as Field[];
    console.log(`\n=== ${url}\n${fields.length} fields`);
    for (const f of fields) console.log(`${f.required ? "*" : " "} [${f.kind}] ${f.label.slice(0, 90)}${f.options ? `  {${f.options.slice(0, 6).join(" | ")}${f.options.length > 6 ? " …" : ""}}` : ""}`);
    await page.close();
  }
  await browser.close();
})();
