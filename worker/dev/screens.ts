// Screenshot app pages for a visual check: npx tsx worker/dev/screens.ts <outDir> /path1 /path2 ...
import { chromium } from "playwright";
(async () => {
  const [out, ...paths] = process.argv.slice(2);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  for (const path of paths) {
    await p.goto(`http://localhost:3000${path}`, { waitUntil: "networkidle" });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${out}/${path.replace(/\//g, "_") || "_root"}.png` });
  }
  await b.close();
})();
