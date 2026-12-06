// Read-only: load big-tech career search pages in a browser and list the job links found.
import { chromium } from "playwright";

const SITES: Record<string, string> = {
  google: "https://www.google.com/about/careers/applications/jobs/results?q=software%20engineer&target_level=INTERN_AND_APPRENTICE&target_level=EARLY",
  apple: "https://jobs.apple.com/en-us/search?search=software%20engineer%20intern&sort=newest",
  microsoft: "https://apply.careers.microsoft.com/careers?query=software%20engineer%20intern",
  meta: "https://www.metacareers.com/jobs?q=software%20engineer%20intern",
  linkedin: "https://www.linkedin.com/jobs/search?keywords=software%20engineer%20intern&location=United%20States&f_TPR=r604800",
};

const LINKS_JS = String.raw`Array.from(document.querySelectorAll('a[href]'))
  .map((a) => [a.getAttribute('href'), (a.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 70)])
  .filter(([h, t]) => t && /job|position|details|role/i.test(h))`;

(async () => {
  const only = process.argv[2];
  const b = await chromium.launch();
  const ctx = await b.newContext({ locale: "en-US" });
  for (const [name, url] of Object.entries(SITES)) {
    if (only && name !== only) continue;
    const p = await ctx.newPage();
    try {
      await p.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
      await p.waitForTimeout(7000);
      const links = (await p.evaluate(LINKS_JS)) as [string, string][];
      console.log(`\n== ${name} (${p.url().slice(0, 90)}) ${links.length} job-like links`);
      for (const [h, t] of links.slice(0, 8)) console.log(`   ${t}  ->  ${h.slice(0, 120)}`);
    } catch (e) {
      console.log(`\n== ${name} ERROR ${String(e).split("\n")[0]}`);
    }
    await p.close();
  }
  await b.close();
})();
