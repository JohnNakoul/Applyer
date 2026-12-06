import { chromium } from "playwright";
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto(process.argv[2], { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(4000);
  const html = await p.evaluate(`(() => { const cb = Array.from(document.querySelectorAll('input[type=checkbox]')).find(e => (e.labels[0]||{}).innerText === 'Glassdoor'); let c = cb; for (let i=0;i<4;i++) c = c.parentElement; return c.outerHTML.replace(/class="[^"]*"/g, m => m.slice(0,40)+'"').slice(0, 2500); })()`);
  console.log(html);
  await b.close();
})();
