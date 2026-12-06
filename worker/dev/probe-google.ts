// Read-only: inspect how Google Careers renders job results.
import { chromium } from "playwright";

const JS = String.raw`(() => {
  const anchors = Array.from(document.querySelectorAll('a[href*="results/"]')).map((a) => a.getAttribute('href')).slice(0, 5);
  const h3 = Array.from(document.querySelectorAll('h3')).map((h) => h.innerText.trim()).slice(0, 8);
  const li = Array.from(document.querySelectorAll('li')).filter((l) => l.querySelector('h3')).slice(0, 2).map((l) => l.innerText.replace(/\s+/g, ' ').slice(0, 200));
  const jsl = Array.from(document.querySelectorAll('[jsdata], [data-id]')).slice(0, 3).map((e) => e.getAttribute('data-id') || e.getAttribute('jsdata'));
  return { anchors, h3, li, jsl };
})()`;

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ locale: "en-US" });
  await p.goto("https://www.google.com/about/careers/applications/jobs/results?q=software%20engineer%20intern", { waitUntil: "networkidle", timeout: 60000 });
  await p.waitForTimeout(3000);
  console.log(JSON.stringify(await p.evaluate(JS), null, 1));
  await b.close();
})();
