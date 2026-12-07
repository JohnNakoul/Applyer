/**
 * Resume templates. Layouts are Applyer's own HTML/CSS re-creations of popular Overleaf
 * resume styles (no template source is copied). All render to text-based PDFs that ATS can parse.
 * Pure module: safe to import from the browser (for the template picker) and the server.
 */
import type { Profile, ResumeItem, TailoredResume } from "../types";

export type TemplateId = "jake" | "classic" | "modern" | "compact" | "twocol" | "custom";
export type TemplateChoice = { id: TemplateId; accent: string; customHtml?: string };

export const TEMPLATES: { id: TemplateId; name: string; description: string; inspiredBy: string; ats: "Excellent" | "Very good" | "Fair"; accent?: boolean; recommended?: boolean }[] = [
  {
    id: "jake",
    name: "Jake's Resume",
    description: "The one-page layout most tech recruiters know. Clean, single column, small-caps headings.",
    inspiredBy: "Jake's Resume on Overleaf",
    ats: "Excellent",
    recommended: true,
  },
  {
    id: "classic",
    name: "Classic",
    description: "Traditional serif layout with centered headings. A safe pick for finance, consulting, law and healthcare.",
    inspiredBy: "moderncv (banking style)",
    ats: "Excellent",
  },
  {
    id: "modern",
    name: "Modern",
    description: "Sans-serif with a color accent and a bold name. Works well for design, marketing and product roles.",
    inspiredBy: "Awesome CV",
    ats: "Very good",
    accent: true,
  },
  {
    id: "compact",
    name: "Compact",
    description: "Tighter spacing that fits more experience on one page without looking crowded.",
    inspiredBy: "FAANGPath Simple",
    ats: "Excellent",
  },
  {
    id: "twocol",
    name: "Two-column",
    description: "A sidebar for education, skills and links. Looks sharp, but some ATS read two columns out of order.",
    inspiredBy: "Deedy Resume",
    ats: "Fair",
    accent: true,
  },
];

export const ACCENTS = [
  { name: "Blue", value: "#2b59c3" },
  { name: "Teal", value: "#0f766e" },
  { name: "Burgundy", value: "#8b1e3f" },
  { name: "Charcoal", value: "#333333" },
];

export const DEFAULT_TEMPLATE: TemplateChoice = { id: "jake", accent: ACCENTS[0].value };

// ---------------------------------------------------------------- shared helpers

export const esc = (s: string = "") => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const prettyUrl = (u?: string) => (u || "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
export const dates = (i: { startDate?: string; endDate?: string }) => [i.startDate, i.endDate].filter(Boolean).join(" – ");

export function contactParts(p: Profile) {
  const loc = [p.address.city, p.address.region].filter(Boolean).join(", ");
  return [p.phone, p.email, prettyUrl(p.links.linkedin), prettyUrl(p.links.github), prettyUrl(p.links.portfolio), loc].filter(Boolean) as string[];
}

/** "Technical Skills" for technical resumes, plain "Skills" otherwise. */
export const skillsHeading = (r: TailoredResume) =>
  r.skills.some((g) => /language|framework|developer|librar|technolog|cloud|database|programming/i.test(g.name)) ? "Technical Skills" : "Skills";

const fullName = (p: Profile) => `${p.preferredName || p.firstName} ${p.lastName}`.trim();
const degreeLine = (e: TailoredResume["education"][number]) => `${esc([e.degree, e.field].filter(Boolean).join(" in "))}${e.gpa ? ` · GPA ${esc(e.gpa)}` : ""}`;
const bullets = (b: string[]) => (b.length ? `<ul>${b.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");
const doc = (css: string, body: string) => `<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box}html,body{margin:0}${css}</style></head><body>${body}</body></html>`;

// ---------------------------------------------------------------- templates

type SectionKey = "summary" | "education" | "experience" | "projects" | "skills" | "extras";
/** Lay sections out in your resume's own order (read when it was imported), else the template's usual order. */
function ordered(r: TailoredResume, parts: Record<SectionKey, string>, fallback: SectionKey[]): string {
  const seen = new Set<SectionKey>();
  return [...(r.sectionOrder ?? []), ...fallback]
    .filter((k): k is SectionKey => k in parts && !seen.has(k as SectionKey) && !!seen.add(k as SectionKey))
    .map((k) => parts[k])
    .join("\n");
}

function jake(r: TailoredResume, p: Profile, f: number) {
  const item = (i: ResumeItem, project: boolean) => `<div class="item">
    <div class="row"><span class="b">${esc(i.title)}${project && i.technologies.length ? ` <span class="tech">| ${esc(i.technologies.join(", "))}</span>` : ""}</span><span>${esc(dates(i))}</span></div>
    ${!project ? `<div class="row i"><span>${esc(i.organization || "")}</span><span>${esc(i.location || "")}</span></div>` : ""}
    ${bullets(i.bullets)}</div>`;
  const sec = (t: string, b: string) => (b.trim() ? `<h2>${t}</h2>${b}` : "");
  return doc(
    `body{font-family:"Times New Roman",Times,serif;font-size:${f}pt;line-height:1.18;color:#000}
    h1{font-size:${f * 2.2}pt;text-align:center;margin:0 0 2pt;font-weight:normal;letter-spacing:.5pt}
    .contact{text-align:center;margin-bottom:4pt}
    h2{font-size:${f * 1.15}pt;font-variant:small-caps;font-weight:normal;border-bottom:.8pt solid #000;margin:6pt 0 3pt;padding-bottom:1pt;letter-spacing:.3pt}
    .item{margin-bottom:3pt;break-inside:avoid}.row{display:flex;justify-content:space-between;gap:8pt}
    .b{font-weight:bold}.i{font-style:italic;font-size:${f * 0.95}pt}.tech{font-weight:normal;font-style:italic}
    ul{margin:1pt 0 0;padding-left:14pt}li{margin:0 0 1pt}`,
    `<h1>${esc(fullName(p))}</h1><div class="contact">${contactParts(p).map(esc).join(" &nbsp;|&nbsp; ")}</div>
    ${ordered(r, { summary: r.summary ? sec("Summary", `<div>${esc(r.summary)}</div>`) : "", education: sec("Education", r.education.map((e) => `<div class="item"><div class="row"><span class="b">${esc(e.school)}</span><span>${esc(e.location || "")}</span></div><div class="row i"><span>${degreeLine(e)}</span><span>${esc(dates(e))}</span></div></div>`).join("")), experience: sec("Experience", r.experiences.map((i) => item(i, false)).join("")), projects: sec("Projects", r.projects.map((i) => item(i, true)).join("")), skills: sec(skillsHeading(r), r.skills.filter((g) => g.items.length).map((g) => `<div><span class="b">${esc(g.name)}:</span> ${esc(g.items.join(", "))}</div>`).join("")), extras: r.extras.map((x) => sec(esc(x.heading), bullets(x.lines))).join("") }, ["summary", "education", "experience", "projects", "skills", "extras"])}`,
  );
}

function classic(r: TailoredResume, p: Profile, f: number) {
  const item = (i: ResumeItem, project: boolean) => `<div class="item">
    <div class="row"><span><b>${esc(project ? i.title : i.organization || i.title)}</b>${!project && i.location ? `, ${esc(i.location)}` : ""}</span><span class="d">${esc(dates(i))}</span></div>
    ${!project ? `<div class="role">${esc(i.title)}</div>` : i.technologies.length ? `<div class="role">${esc(i.technologies.join(", "))}</div>` : ""}
    ${bullets(i.bullets)}</div>`;
  const sec = (t: string, b: string) => (b.trim() ? `<h2><span>${t}</span></h2>${b}` : "");
  return doc(
    `body{font-family:Georgia,"Times New Roman",serif;font-size:${f}pt;line-height:1.22;color:#111}
    h1{font-size:${f * 2.1}pt;text-align:center;margin:0;font-weight:normal;letter-spacing:2pt;text-transform:uppercase}
    .contact{text-align:center;margin:3pt 0 2pt;font-size:${f * 0.92}pt;color:#333}
    hr{border:0;border-top:.6pt solid #111;margin:4pt 0 0}
    h2{text-align:center;font-size:${f * 0.95}pt;font-weight:bold;letter-spacing:1.6pt;text-transform:uppercase;margin:8pt 0 4pt;border-bottom:.4pt solid #999;padding-bottom:2pt}
    .item{margin-bottom:4pt;break-inside:avoid}.row{display:flex;justify-content:space-between;gap:8pt}
    .d{font-style:italic}.role{font-style:italic}ul{margin:1pt 0 0;padding-left:14pt}li{margin:0 0 1pt}`,
    `<h1>${esc(fullName(p))}</h1><div class="contact">${contactParts(p).map(esc).join(" &nbsp;•&nbsp; ")}</div><hr>
    ${ordered(r, { summary: r.summary ? sec("Profile", `<div>${esc(r.summary)}</div>`) : "", education: sec("Education", r.education.map((e) => `<div class="item"><div class="row"><span><b>${esc(e.school)}</b>${e.location ? `, ${esc(e.location)}` : ""}</span><span class="d">${esc(dates(e))}</span></div><div class="role">${degreeLine(e)}</div></div>`).join("")), experience: sec("Experience", r.experiences.map((i) => item(i, false)).join("")), projects: sec("Projects", r.projects.map((i) => item(i, true)).join("")), skills: sec("Skills", r.skills.filter((g) => g.items.length).map((g) => `<div><b>${esc(g.name)}:</b> ${esc(g.items.join(", "))}</div>`).join("")), extras: r.extras.map((x) => sec(esc(x.heading), bullets(x.lines))).join("") }, ["summary", "education", "experience", "projects", "skills", "extras"])}`,
  );
}

function modern(r: TailoredResume, p: Profile, f: number, accent: string) {
  const first = esc(p.preferredName || p.firstName);
  const item = (i: ResumeItem, project: boolean) => `<div class="item">
    <div class="row"><span class="t">${esc(i.title)}</span><span class="d">${esc(dates(i))}</span></div>
    <div class="row"><span class="org">${esc(project ? i.technologies.join(" · ") : i.organization || "")}</span><span class="d">${esc(project ? "" : i.location || "")}</span></div>
    ${bullets(i.bullets)}</div>`;
  const sec = (t: string, b: string) => (b.trim() ? `<h2>${t}</h2>${b}` : "");
  return doc(
    `body{font-family:"Helvetica Neue",Helvetica,Arial,sans-serif;font-size:${f * 0.95}pt;line-height:1.25;color:#222}
    h1{font-size:${f * 2.6}pt;margin:0;font-weight:300;letter-spacing:-.3pt}h1 b{font-weight:700}
    .contact{margin:3pt 0 2pt;font-size:${f * 0.85}pt;color:${accent}}
    h2{font-size:${f * 1.05}pt;font-weight:700;color:${accent};margin:9pt 0 4pt;padding-bottom:2pt;border-bottom:1pt solid ${accent}}
    .item{margin-bottom:5pt;break-inside:avoid}.row{display:flex;justify-content:space-between;gap:8pt}
    .t{font-weight:700}.org{color:${accent};font-size:${f * 0.9}pt}.d{color:#777;font-size:${f * 0.85}pt;font-style:italic}
    ul{margin:2pt 0 0;padding-left:12pt}li{margin:0 0 1.5pt}.sk b{display:inline-block;min-width:${f * 9}pt}`,
    `<h1>${first} <b>${esc(p.lastName)}</b></h1><div class="contact">${contactParts(p).map(esc).join(" &nbsp;·&nbsp; ")}</div>
    ${ordered(r, { summary: r.summary ? sec("Summary", `<div>${esc(r.summary)}</div>`) : "", experience: sec("Experience", r.experiences.map((i) => item(i, false)).join("")), projects: sec("Projects", r.projects.map((i) => item(i, true)).join("")), education: sec("Education", r.education.map((e) => `<div class="item"><div class="row"><span class="t">${esc(e.school)}</span><span class="d">${esc(dates(e))}</span></div><div class="org">${degreeLine(e)}</div></div>`).join("")), skills: sec("Skills", r.skills.filter((g) => g.items.length).map((g) => `<div class="sk"><b>${esc(g.name)}</b> ${esc(g.items.join(", "))}</div>`).join("")), extras: r.extras.map((x) => sec(esc(x.heading), bullets(x.lines))).join("") }, ["summary", "experience", "projects", "education", "skills", "extras"])}`,
  );
}

function compact(r: TailoredResume, p: Profile, f: number) {
  const item = (i: ResumeItem, project: boolean) => `<div class="item">
    <div class="row"><span><b>${esc(project ? i.title : i.organization || i.title)}</b>${project ? (i.technologies.length ? ` <i>(${esc(i.technologies.join(", "))})</i>` : "") : ` | ${esc(i.title)}`}</span><span>${esc(dates(i))}</span></div>
    ${bullets(i.bullets)}</div>`;
  const sec = (t: string, b: string) => (b.trim() ? `<h2>${t}</h2>${b}` : "");
  return doc(
    `body{font-family:Arial,Helvetica,sans-serif;font-size:${f * 0.93}pt;line-height:1.17;color:#111}
    h1{font-size:${f * 1.9}pt;margin:0;font-weight:700}
    .contact{margin:2pt 0 1pt;font-size:${f * 0.85}pt}
    h2{font-size:${f * 0.95}pt;text-transform:uppercase;font-weight:700;letter-spacing:.6pt;margin:6pt 0 2pt;border-bottom:.8pt solid #111;padding-bottom:1pt}
    .item{margin-bottom:2.5pt;break-inside:avoid}.row{display:flex;justify-content:space-between;gap:8pt}
    ul{margin:1pt 0 0;padding-left:12pt}li{margin:0}`,
    `<h1>${esc(fullName(p))}</h1><div class="contact">${contactParts(p).map(esc).join(" | ")}</div>
    ${ordered(r, { summary: r.summary ? sec("Summary", `<div>${esc(r.summary)}</div>`) : "", education: sec("Education", r.education.map((e) => `<div class="item"><div class="row"><span><b>${esc(e.school)}</b> | ${degreeLine(e)}</span><span>${esc(dates(e))}</span></div></div>`).join("")), skills: sec(skillsHeading(r), r.skills.filter((g) => g.items.length).map((g) => `<div><b>${esc(g.name)}:</b> ${esc(g.items.join(", "))}</div>`).join("")), experience: sec("Experience", r.experiences.map((i) => item(i, false)).join("")), projects: sec("Projects", r.projects.map((i) => item(i, true)).join("")), extras: r.extras.map((x) => sec(esc(x.heading), bullets(x.lines))).join("") }, ["summary", "education", "skills", "experience", "projects", "extras"])}`,
  );
}

function twocol(r: TailoredResume, p: Profile, f: number, accent: string) {
  const item = (i: ResumeItem, project: boolean) => `<div class="item">
    <div class="t">${esc(project ? i.title : i.organization || i.title)}</div>
    <div class="sub">${esc(project ? i.technologies.join(" · ") : i.title)}${dates(i) ? ` <span class="d">| ${esc(dates(i))}</span>` : ""}</div>
    ${bullets(i.bullets)}</div>`;
  const sec = (t: string, b: string) => (b.trim() ? `<h2>${t}</h2>${b}` : "");
  return doc(
    `body{font-family:"Helvetica Neue",Helvetica,Arial,sans-serif;font-size:${f * 0.92}pt;line-height:1.22;color:#222}
    h1{font-size:${f * 2.5}pt;margin:0 0 2pt;font-weight:300;letter-spacing:.5pt}h1 b{font-weight:700;color:${accent}}
    .contact{font-size:${f * 0.85}pt;color:#555;margin-bottom:6pt}
    .cols{display:flex;gap:14pt}.side{width:31%;flex-shrink:0}.main{flex:1;min-width:0}
    h2{font-size:${f}pt;text-transform:uppercase;letter-spacing:1pt;color:${accent};font-weight:700;margin:6pt 0 3pt}
    .item{margin-bottom:5pt;break-inside:avoid}.t{font-weight:700}.sub{font-size:${f * 0.88}pt;color:#444}.d{color:#888}
    ul{margin:2pt 0 0;padding-left:11pt}li{margin:0 0 1pt}.side div{margin-bottom:3pt}.lbl{font-weight:700;font-size:${f * 0.88}pt}`,
    `<h1>${esc(p.preferredName || p.firstName)} <b>${esc(p.lastName)}</b></h1><div class="contact">${contactParts(p).map(esc).join(" · ")}</div>
    <div class="cols"><div class="side">
      ${sec("Education", r.education.map((e) => `<div><div class="t">${esc(e.school)}</div><div class="sub">${degreeLine(e)}</div><div class="sub d">${esc(dates(e))}</div></div>`).join(""))}
      ${sec("Skills", r.skills.filter((g) => g.items.length).map((g) => `<div><div class="lbl">${esc(g.name)}</div>${esc(g.items.join(", "))}</div>`).join(""))}
      ${r.extras.map((x) => sec(esc(x.heading), x.lines.map((l) => `<div>${esc(l)}</div>`).join(""))).join("")}
    </div><div class="main">
      ${r.summary ? sec("Summary", `<div>${esc(r.summary)}</div>`) : ""}
      ${sec("Experience", r.experiences.map((i) => item(i, false)).join(""))}
      ${sec("Projects", r.projects.map((i) => item(i, true)).join(""))}
    </div></div>`,
  );
}

// ---------------------------------------------------------------- your own template

/**
 * Data handed to uploaded templates. Templates use a small Mustache-style syntax:
 *   {{field}} escaped text · {{#list}}…{{/list}} repeat / show if present · {{^list}}…{{/list}} show if empty
 */
export function templateData(r: TailoredResume, p: Profile) {
  const lines = (a: string[]) => a.map((text) => ({ text }));
  const contact = contactParts(p);
  return {
    name: fullName(p),
    firstName: p.preferredName || p.firstName,
    lastName: p.lastName,
    email: p.email,
    phone: p.phone,
    location: [p.address.city, p.address.region].filter(Boolean).join(", "),
    linkedin: prettyUrl(p.links.linkedin),
    github: prettyUrl(p.links.github),
    portfolio: prettyUrl(p.links.portfolio),
    contact: lines(contact),
    contactLine: contact.join(" | "),
    summary: r.summary || "",
    education: r.education.map((e) => ({
      school: e.school,
      degree: e.degree,
      field: e.field,
      degreeLine: [e.degree, e.field].filter(Boolean).join(" in "),
      gpa: e.gpa || "",
      location: e.location || "",
      dates: dates(e),
    })),
    experience: r.experiences.map((i) => ({ title: i.title, organization: i.organization || "", location: i.location || "", dates: dates(i), technologies: i.technologies.join(", "), bullets: lines(i.bullets) })),
    projects: r.projects.map((i) => ({ title: i.title, link: prettyUrl(i.link), dates: dates(i), technologies: i.technologies.join(", "), bullets: lines(i.bullets) })),
    skills: r.skills.filter((g) => g.items.length).map((g) => ({ name: g.name, items: g.items.join(", ") })),
    skillsHeading: skillsHeading(r),
    extras: r.extras.map((x) => ({ heading: x.heading, lines: lines(x.lines) })),
  };
}

type Ctx = Record<string, unknown>;

/** Minimal Mustache renderer (sections, inverted sections, escaped variables). No code execution. */
export function renderMustache(tpl: string, ctx: Ctx, parents: Ctx[] = []): string {
  const lookup = (key: string): unknown => {
    if (key === ".") return ctx;
    for (const c of [ctx, ...parents]) if (c && typeof c === "object" && key in c) return (c as Ctx)[key];
    return undefined;
  };
  const sectionRe = /\{\{([#^])\s*([\w.]+)\s*\}\}([\s\S]*?)\{\{\/\s*\2\s*\}\}/;
  let out = tpl;
  let m: RegExpExecArray | null;
  let guard = 0;
  while ((m = sectionRe.exec(out)) && guard++ < 500) {
    const [whole, kind, key, inner] = m;
    const v = lookup(key);
    const empty = v == null || v === false || v === "" || (Array.isArray(v) && v.length === 0);
    let rendered = "";
    if (kind === "^") rendered = empty ? renderMustache(inner, ctx, parents) : "";
    else if (!empty) {
      if (Array.isArray(v)) rendered = v.map((item) => renderMustache(inner, item as Ctx, [ctx, ...parents])).join("");
      else if (typeof v === "object") rendered = renderMustache(inner, v as Ctx, [ctx, ...parents]);
      else rendered = renderMustache(inner, ctx, parents);
    }
    out = out.slice(0, m.index) + rendered + out.slice(m.index + whole.length);
  }
  return out.replace(/\{\{\{?\s*([\w.]+)\s*\}?\}\}/g, (_, key: string) => {
    const v = lookup(key);
    return v == null || typeof v === "object" ? "" : esc(String(v));
  });
}

/** Strip anything that could run code or load from outside the page. */
export function sanitizeTemplate(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<(iframe|object|embed|link|meta)[^>]*>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*("|')\s*javascript:[^"']*\2/gi, "")
    .replace(/url\(\s*['"]?(?!data:)[^)]*\)/gi, "none")
    .replace(/@import[^;]+;/gi, "");
}

export function renderCustom(html: string, r: TailoredResume, p: Profile, fontPt: number): string {
  const body = renderMustache(html, templateData(r, p) as unknown as Ctx);
  // The base font size is a CSS variable so long resumes can be shrunk to fit one page.
  return `<style>:root{--fs:${fontPt}pt}</style>${body}`;
}

export function renderTemplate(t: TemplateChoice | undefined, r: TailoredResume, p: Profile, fontPt = 10.5): string {
  const choice = t ?? DEFAULT_TEMPLATE;
  if (choice.id === "custom") return choice.customHtml ? renderCustom(choice.customHtml, r, p, fontPt) : jake(r, p, fontPt);
  switch (choice.id) {
    case "classic":
      return classic(r, p, fontPt);
    case "modern":
      return modern(r, p, fontPt, choice.accent);
    case "compact":
      return compact(r, p, fontPt);
    case "twocol":
      return twocol(r, p, fontPt, choice.accent);
    default:
      return jake(r, p, fontPt);
  }
}
