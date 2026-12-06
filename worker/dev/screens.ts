// Screenshot app pages for a visual check:
//   npx tsx worker/dev/screens.ts <outDir> [--mobile] [--dark] path1 path2 ...
// (Paths without a leading slash, so Git Bash doesn't rewrite them.)
import { chromium } from "playwright";

(async () => {
  const args = process.argv.slice(2);
  const out = args[0];
  const mobile = args.includes("--mobile");
  const dark = args.includes("--dark");
  const paths = args.slice(1).filter((a) => !a.startsWith("--"));
  const b = await chromium.launch();
  const ctx = await b.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 960 },
    deviceScaleFactor: mobile ? 2 : 1,
    isMobile: mobile,
    hasTouch: mobile,
    colorScheme: dark ? "dark" : "light",
  });
  const p = await ctx.newPage();
  // Optional: LOGIN="email:password" signs in first.
  if (process.env.LOGIN) {
    const [email, password] = process.env.LOGIN.split(":");
    await p.request.post("http://localhost:3000/api/auth/login", { data: { email, password } });
  }
  for (const raw of paths) {
    const path = "/" + raw.replace(/^root$/, "");
    await p.goto(`http://localhost:3000${path}`, { waitUntil: "networkidle" });
    await p.waitForTimeout(1500);
    const name = `${raw.replace(/\//g, "_")}${mobile ? "-mobile" : ""}${dark ? "-dark" : ""}.png`;
    await p.screenshot({ path: `${out}/${name}` });
    console.log(name);
  }
  await b.close();
})();
