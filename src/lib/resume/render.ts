import fs from "node:fs";
import type { Browser } from "playwright";
import type { Profile, ResumeItem, TailoredResume } from "../types";

const esc = (s: string = "") => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** "Technical Skills" for technical resumes (as in Jake's template), plain "Skills" otherwise. */
const skillsHeading = (r: TailoredResume) =>
  r.skills.some((g) => /language|framework|developer|librar|technolog|cloud|database|programming/i.test(g.name)) ? "Technical Skills" : "Skills";

const prettyUrl = (u?: string) => (u || "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

function contactLine(p: Profile) {
  const loc = [p.address.city, p.address.region].filter(Boolean).join(", ");
  return [p.phone, p.email, prettyUrl(p.links.linkedin), prettyUrl(p.links.github), prettyUrl(p.links.portfolio), loc].filter(Boolean);
}

function dates(i: { startDate?: string; endDate?: string }) {
  return [i.startDate, i.endDate].filter(Boolean).join(" – ");
}

/** ATS-friendly single-column HTML resume (in the spirit of the popular "Jake's Resume" template). */
export function resumeHtml(r: TailoredResume, p: Profile, fontPt = 10.5): string {
  const name = `${p.preferredName || p.firstName} ${p.lastName}`.trim();
  const item = (i: ResumeItem, project: boolean) => `
    <div class="item">
      <div class="row"><span class="b">${esc(i.title)}${project && i.technologies.length ? ` <span class="tech">| ${esc(i.technologies.join(", "))}</span>` : ""}</span><span>${esc(dates(i))}</span></div>
      ${!project ? `<div class="row i"><span>${esc(i.organization || "")}</span><span>${esc(i.location || "")}</span></div>` : ""}
      <ul>${i.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>
    </div>`;
  const section = (title: string, body: string) => (body.trim() ? `<h2>${title}</h2>${body}` : "");

  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { size: Letter; margin: 0.5in 0.55in; }
    * { box-sizing: border-box; }
    body { font-family: "Times New Roman", Times, serif; font-size: ${fontPt}pt; line-height: 1.18; color: #000; margin: 0; }
    h1 { font-size: ${fontPt * 2.2}pt; text-align: center; margin: 0 0 2pt; font-weight: normal; letter-spacing: .5pt; }
    .contact { text-align: center; margin-bottom: 4pt; }
    h2 { font-size: ${fontPt * 1.15}pt; font-variant: small-caps; font-weight: normal; border-bottom: 0.8pt solid #000; margin: 6pt 0 3pt; padding-bottom: 1pt; letter-spacing: .3pt; }
    .item { margin-bottom: 3pt; break-inside: avoid; }
    .row { display: flex; justify-content: space-between; gap: 8pt; }
    .b { font-weight: bold; } .i { font-style: italic; font-size: ${fontPt * 0.95}pt; }
    .tech { font-weight: normal; font-style: italic; }
    ul { margin: 1pt 0 0; padding-left: 14pt; } li { margin: 0 0 1pt; }
    .skills div { margin-bottom: 1pt; }
  </style></head><body>
    <h1>${esc(name)}</h1>
    <div class="contact">${contactLine(p).map(esc).join(" &nbsp;|&nbsp; ")}</div>
    ${r.summary ? section("Summary", `<div>${esc(r.summary)}</div>`) : ""}
    ${section(
      "Education",
      r.education
        .map(
          (e) => `<div class="item"><div class="row"><span class="b">${esc(e.school)}</span><span>${esc(e.location || "")}</span></div>
          <div class="row i"><span>${esc([e.degree, e.field].filter(Boolean).join(" in "))}${e.gpa ? ` — GPA: ${esc(e.gpa)}` : ""}</span><span>${esc(dates(e))}</span></div></div>`,
        )
        .join(""),
    )}
    ${section("Experience", r.experiences.map((i) => item(i, false)).join(""))}
    ${section("Projects", r.projects.map((i) => item(i, true)).join(""))}
    ${section(
      skillsHeading(r),
      `<div class="skills">${r.skills
        .filter((g) => g.items.length)
        .map((g) => `<div><span class="b">${esc(g.name)}:</span> ${esc(g.items.join(", "))}</div>`)
        .join("")}</div>`,
    )}
    ${r.extras.map((x) => section(esc(x.heading), `<ul>${x.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`)).join("")}
  </body></html>`;
}

const PAGE_CONTENT_PX = (11 - 1.0) * 96; // Letter height minus top/bottom margins

/**
 * Render to PDF. With onePage, shrinks font slightly, then trims the least important bullets/projects
 * until it fits on one page. Returns the resume actually rendered (may be trimmed).
 */
export async function renderPdf(
  browser: Browser,
  resume: TailoredResume,
  profile: Profile,
  outPath: string,
  onePage: boolean,
): Promise<{ resume: TailoredResume; pages: number }> {
  const r: TailoredResume = JSON.parse(JSON.stringify(resume));
  const page = await browser.newPage({ viewport: { width: Math.round((8.5 - 1.1) * 96), height: 1000 } });
  try {
    let font = 10.5;
    const measure = async () => {
      await page.setContent(resumeHtml(r, profile, font));
      return page.evaluate(() => document.body.scrollHeight);
    };
    let h = await measure();
    if (onePage) {
      let guard = 0;
      while (h > PAGE_CONTENT_PX && guard++ < 40) {
        if (font > 9.75) font -= 0.25;
        else if (!trimOnce(r)) break;
        h = await measure();
      }
    }
    await page.pdf({ path: outPath, format: "Letter", margin: { top: "0.5in", bottom: "0.5in", left: "0.55in", right: "0.55in" }, printBackground: false });
    return { resume: r, pages: Math.max(1, Math.ceil(h / PAGE_CONTENT_PX)) };
  } finally {
    await page.close();
  }
}

/** Remove one unit of content, least important first. Returns false when nothing sensible is left to cut. */
function trimOnce(r: TailoredResume): boolean {
  // 1) trim bullets of the last project / experience down to 2
  for (const list of [r.projects, r.experiences]) {
    for (let i = list.length - 1; i >= 0; i--) {
      if (!list[i].pinned && list[i].bullets.length > 2) {
        list[i].bullets.pop();
        return true;
      }
    }
  }
  // 2) drop the last non-pinned project, keeping at least one
  for (let i = r.projects.length - 1; i >= 1; i--) {
    if (!r.projects[i].pinned) {
      r.projects.splice(i, 1);
      return true;
    }
  }
  if (r.extras.length) {
    r.extras.pop();
    return true;
  }
  return false;
}

// ---------------- LaTeX export (for Overleaf users) ----------------

const tex = (s: string = "") =>
  s
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/([&%$#_{}])/g, "\\$1")
    .replace(/~/g, "\\textasciitilde{}")
    .replace(/\^/g, "\\textasciicircum{}")
    .replace(/–/g, "--");

export function resumeLatex(r: TailoredResume, p: Profile): string {
  const name = `${p.preferredName || p.firstName} ${p.lastName}`.trim();
  const contact = contactLine(p).map(tex).join(" $|$ ");
  const entry = (i: ResumeItem, project: boolean) =>
    project
      ? `  \\resumeProjectHeading{\\textbf{${tex(i.title)}}${i.technologies.length ? ` $|$ \\emph{${tex(i.technologies.join(", "))}}` : ""}}{${tex(dates(i))}}
    \\resumeItemListStart
${i.bullets.map((b) => `      \\resumeItem{${tex(b)}}`).join("\n")}
    \\resumeItemListEnd`
      : `  \\resumeSubheading{${tex(i.title)}}{${tex(dates(i))}}{${tex(i.organization)}}{${tex(i.location)}}
    \\resumeItemListStart
${i.bullets.map((b) => `      \\resumeItem{${tex(b)}}`).join("\n")}
    \\resumeItemListEnd`;

  return `\\documentclass[letterpaper,11pt]{article}
\\usepackage{latexsym}\\usepackage[empty]{fullpage}\\usepackage{titlesec}\\usepackage[usenames,dvipsnames]{color}
\\usepackage{enumitem}\\usepackage[hidelinks]{hyperref}\\usepackage{fancyhdr}\\usepackage[english]{babel}\\usepackage{tabularx}
\\pagestyle{fancy}\\fancyhf{}\\renewcommand{\\headrulewidth}{0pt}\\renewcommand{\\footrulewidth}{0pt}
\\addtolength{\\oddsidemargin}{-0.5in}\\addtolength{\\evensidemargin}{-0.5in}\\addtolength{\\textwidth}{1in}
\\addtolength{\\topmargin}{-.5in}\\addtolength{\\textheight}{1.0in}
\\urlstyle{same}\\raggedbottom\\raggedright\\setlength{\\tabcolsep}{0in}
\\titleformat{\\section}{\\vspace{-4pt}\\scshape\\raggedright\\large}{}{0em}{}[\\color{black}\\titlerule \\vspace{-5pt}]
\\pdfgentounicode=1
\\newcommand{\\resumeItem}[1]{\\item\\small{{#1 \\vspace{-2pt}}}}
\\newcommand{\\resumeSubheading}[4]{\\vspace{-2pt}\\item\\begin{tabular*}{0.97\\textwidth}[t]{l@{\\extracolsep{\\fill}}r}\\textbf{#1} & #2 \\\\ \\textit{\\small#3} & \\textit{\\small #4} \\\\\\end{tabular*}\\vspace{-7pt}}
\\newcommand{\\resumeProjectHeading}[2]{\\item\\begin{tabular*}{0.97\\textwidth}{l@{\\extracolsep{\\fill}}r}\\small#1 & #2 \\\\\\end{tabular*}\\vspace{-7pt}}
\\renewcommand\\labelitemii{$\\vcenter{\\hbox{\\tiny$\\bullet$}}$}
\\newcommand{\\resumeSubHeadingListStart}{\\begin{itemize}[leftmargin=0.15in, label={}]}
\\newcommand{\\resumeSubHeadingListEnd}{\\end{itemize}}
\\newcommand{\\resumeItemListStart}{\\begin{itemize}}
\\newcommand{\\resumeItemListEnd}{\\end{itemize}\\vspace{-5pt}}
\\begin{document}
\\begin{center}
  \\textbf{\\Huge \\scshape ${tex(name)}} \\\\ \\vspace{1pt}
  \\small ${contact}
\\end{center}
${r.summary ? `\\section{Summary}\n${tex(r.summary)}\n` : ""}
\\section{Education}
\\resumeSubHeadingListStart
${r.education.map((e) => `  \\resumeSubheading{${tex(e.school)}}{${tex(e.location)}}{${tex([e.degree, e.field].filter(Boolean).join(" in "))}${e.gpa ? ` -- GPA: ${tex(e.gpa)}` : ""}}{${tex(dates(e))}}`).join("\n")}
\\resumeSubHeadingListEnd
${r.experiences.length ? `\\section{Experience}\n\\resumeSubHeadingListStart\n${r.experiences.map((i) => entry(i, false)).join("\n")}\n\\resumeSubHeadingListEnd` : ""}
${r.projects.length ? `\\section{Projects}\n\\resumeSubHeadingListStart\n${r.projects.map((i) => entry(i, true)).join("\n")}\n\\resumeSubHeadingListEnd` : ""}
\\section{${skillsHeading(r)}}
\\begin{itemize}[leftmargin=0.15in, label={}]
  \\small{\\item{
${r.skills.filter((g) => g.items.length).map((g) => `    \\textbf{${tex(g.name)}}{: ${tex(g.items.join(", "))}} \\\\`).join("\n")}
  }}
\\end{itemize}
${r.extras.map((x) => `\\section{${tex(x.heading)}}\n\\begin{itemize}\n${x.lines.map((l) => `  \\item ${tex(l)}`).join("\n")}\n\\end{itemize}`).join("\n")}
\\end{document}
`;
}

export function writeLatex(r: TailoredResume, p: Profile, outPath: string) {
  fs.writeFileSync(outPath, resumeLatex(r, p), "utf8");
}
