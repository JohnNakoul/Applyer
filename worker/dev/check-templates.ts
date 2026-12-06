// Offline checks for the uploaded-template engine: Mustache sections, escaping and sanitizing.
import assert from "node:assert/strict";
import { renderMustache, sanitizeTemplate, templateData } from "../../src/lib/resume/templates";
import type { Profile, TailoredResume } from "../../src/lib/types";

const r: TailoredResume = {
  experiences: [{ id: "a", kind: "experience", title: "Intern", organization: "Acme <Corp>", startDate: "May 2025", endDate: "Aug 2025", technologies: [], bullets: ["Built X", "Shipped Y"] }],
  projects: [],
  skills: [{ name: "Languages", items: ["Go", "SQL"] }],
  education: [{ school: "UofT", degree: "BSc", field: "CS" }],
  extras: [],
};
const p = { firstName: "Sam", lastName: "Lee", email: "s@x.com", phone: "1", address: { city: "Toronto", region: "ON", country: "CA" }, links: {} } as unknown as Profile;
const data = templateData(r, p) as unknown as Record<string, unknown>;

const tpl = `<h1>{{name}}</h1>{{#experience}}<h2>{{title}} @ {{organization}} ({{dates}})</h2><ul>{{#bullets}}<li>{{text}}</li>{{/bullets}}</ul>{{/experience}}{{^projects}}<p>no projects</p>{{/projects}}{{#skills}}<b>{{name}}</b>: {{items}};{{/skills}}{{#summary}}<p>{{summary}}</p>{{/summary}}`;
const out = renderMustache(tpl, data);
assert.ok(out.includes("<h1>Sam Lee</h1>"));
assert.ok(out.includes("Acme &lt;Corp&gt;"), "escapes values");
assert.ok(out.includes("<li>Built X</li><li>Shipped Y</li>"), "nested lists");
assert.ok(out.includes("<p>no projects</p>"), "inverted section");
assert.ok(out.includes("<b>Languages</b>: Go, SQL;"));
assert.ok(!out.includes("{{"), "no leftover tags");
assert.ok(!out.includes("<p></p>"), "empty summary hidden");

const dirty = `<style>body{background:url(https://evil.example/x.png)}</style><script>alert(1)</script><div onclick="x()">{{name}}</div><link rel=stylesheet href="https://x"><a href="javascript:alert(1)">a</a>`;
const clean = sanitizeTemplate(dirty);
assert.ok(!/script|onclick|evil\.example|<link|javascript:/i.test(clean), clean);
console.log("templates: all checks passed");
