// End-to-end check of onboarding, track add, resume builder save and review edit, on a throwaway data dir.
import fs from "node:fs";
import path from "node:path";
import { POST as career } from "../../src/app/api/career/route";
import { POST as track } from "../../src/app/api/companies/track/route";
import { POST as build } from "../../src/app/api/resume/build/route";
import { POST as appAction } from "../../src/app/api/applications/[id]/route";
import { all, get, run } from "../../src/lib/db";
import { DATA_DIR } from "../../src/lib/paths";
import { closeBrowsers } from "../../src/lib/browser";
import { saveProfile, getProfile } from "../../src/lib/store";

const req = (b: unknown) => new Request("http://x", { method: "POST", body: JSON.stringify(b), headers: { "content-type": "application/json" } });

(async () => {
  // 1) Onboarding: Sales major, luxury track
  let r = await career(req({ major: "sales", tracks: ["luxury"], jobTypes: ["new_grad"], roleKeywords: [], countries: ["US", "Canada"] }));
  console.log("career:", await r.json());
  console.log("enabled:", all<{ name: string }>("SELECT name FROM companies WHERE enabled = 1").map((c) => c.name).join(", "));

  // 2) Add a whole track
  r = await track(req({ track: "tech_sales" }));
  console.log("track:", await r.json(), "enabled now:", get<{ n: number }>("SELECT COUNT(*) n FROM companies WHERE enabled = 1")?.n);

  // 3) Resume builder save (no AI needed)
  saveProfile({ ...getProfile(), firstName: "Alex", lastName: "Rivera", email: "alex@example.com", phone: "+1 416 555 0100", address: { city: "Toronto", region: "ON", country: "Canada" }, links: { linkedin: "https://linkedin.com/in/alex" } });
  const bank = {
    items: [
      { id: "e1", kind: "experience", title: "Sales Associate", organization: "Holt Renfrew", location: "Toronto, ON", startDate: "May 2025", endDate: "Present", bullets: ["Sold $180K of luxury accessories in 6 months, top 3 of 14 associates", "Built a client book of 120 repeat customers using personalized follow-ups"], technologies: ["Salesforce", "Excel"] },
      { id: "p1", kind: "project", title: "Retail Analytics Dashboard", startDate: "Jan 2025", endDate: "Apr 2025", bullets: ["Built an Excel dashboard tracking weekly sales by category for a class project"], technologies: ["Excel", "Tableau"] },
    ],
    skills: [{ name: "Tools", items: ["Salesforce", "Excel", "Tableau"] }],
    education: [{ school: "Toronto Metropolitan University", degree: "Bachelor of Commerce", field: "Retail Management", endDate: "May 2027" }],
    extras: [{ heading: "Languages", lines: ["English, French, Spanish"] }],
  };
  r = await build(req({ action: "save", bank }));
  const built = await r.json();
  console.log("build:", built, "pdf exists:", fs.existsSync(path.join(DATA_DIR, built.pdf)));
  console.log("tex head:", fs.readFileSync(path.join(DATA_DIR, built.tex), "utf8").split("\n").find((l) => l.includes("resumeSubheading{Holt")) ?? "(missing)");

  // 4) Review edit: fake job + application awaiting review, then edit a bullet and re-render
  run("INSERT OR IGNORE INTO jobs(id, source, company_name, title, url, status, description) VALUES('test:1','test','Chanel','Client Advisor','https://example.com/job','matched','Client advisor role. Salesforce, clienteling, luxury retail.')");
  run("INSERT OR IGNORE INTO applications(job_id, company_name, title, url, status, resume_json, ats_report) VALUES('test:1','Chanel','Client Advisor','https://example.com/job','awaiting_review', ?, ?)",
    JSON.stringify({ summary: undefined, experiences: [bank.items[0]], projects: [bank.items[1]], skills: bank.skills, education: bank.education, extras: [] }),
    JSON.stringify({ score: 50, keywordScore: 50, matched: ["Salesforce"], missing: ["clienteling"], parseChecks: [], pages: 1 }));
  const app = get<{ id: number }>("SELECT id FROM applications WHERE job_id = 'test:1'")!;
  const edited = JSON.parse(get<{ resume_json: string }>("SELECT resume_json FROM applications WHERE id = ?", app.id)!.resume_json);
  edited.experiences[0].bullets[1] = "Built a clienteling book of 120 repeat customers using personalized follow-ups";
  r = await appAction(req({ action: "update_review", resume: edited, coverLetter: "Dear Hiring Team,\n\nTest.\n\nSincerely,\nAlex Rivera" }), { params: Promise.resolve({ id: String(app.id) }) });
  const upd = await r.json();
  console.log("review update: score", upd.report?.score, "matched", upd.report?.matched, "missing", upd.report?.missing);
  r = await appAction(req({ action: "approve" }), { params: Promise.resolve({ id: String(app.id) }) });
  console.log("approve:", await r.json(), get("SELECT status, approved FROM applications WHERE id = ?", app.id));
  await closeBrowsers();
})();
