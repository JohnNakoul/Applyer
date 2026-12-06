import fs from "node:fs";
import path from "node:path";

/**
 * Servers (Vercel, GitHub Actions) don't have Microsoft fonts. These open fonts have the same
 * letter widths, so resumes look the same everywhere and one-page fitting stays accurate:
 *   Tinos  ≈ Times New Roman · Arimo ≈ Arial / Helvetica · Gelasio ≈ Georgia
 * They're embedded under the original names, so templates can keep using "Times New Roman" etc.
 */
const FAMILIES: { pkg: string; file: string; names: string[] }[] = [
  { pkg: "tinos", file: "tinos", names: ["Times New Roman", "Times", "Cambria", "Garamond", "serif"] },
  { pkg: "arimo", file: "arimo", names: ["Arial", "Helvetica", "Helvetica Neue", "Calibri", "Segoe UI", "sans-serif"] },
  { pkg: "gelasio", file: "gelasio", names: ["Georgia"] },
];

let cache: string | null = null;

export function fontFaceCss(): string {
  if (cache !== null) return cache;
  const rules: string[] = [];
  for (const f of FAMILIES) {
    const dir = path.join(process.cwd(), "node_modules", "@fontsource", f.pkg, "files");
    for (const weight of [400, 700]) {
      for (const style of ["normal", "italic"]) {
        const file = path.join(dir, `${f.file}-latin-${weight}-${style}.woff2`);
        if (!fs.existsSync(file)) continue;
        const src = `url(data:font/woff2;base64,${fs.readFileSync(file).toString("base64")}) format("woff2")`;
        // Generic names (serif/sans-serif) can't be redefined; give them explicit aliases instead.
        for (const name of f.names.filter((n) => !["serif", "sans-serif"].includes(n)))
          rules.push(`@font-face{font-family:"${name}";src:${src};font-weight:${weight};font-style:${style};}`);
      }
    }
  }
  cache = rules.length ? `<style>${rules.join("")}</style>` : "";
  return cache;
}

/** Put the embedded fonts in front of a rendered template. */
export function withFonts(html: string) {
  // Keep any <!doctype> first: anything before it would switch the page to quirks mode.
  const i = html.search(/<head[^>]*>/i);
  if (i >= 0) {
    const end = html.indexOf(">", i) + 1;
    return html.slice(0, end) + fontFaceCss() + html.slice(end);
  }
  return `<!doctype html><html><head><meta charset="utf-8">${fontFaceCss()}</head><body>${html}</body></html>`;
}
