/** Checks that upcoming jobs are presented as current jobs on application forms. */
import { experiencesForForms, parseMonthYear } from "../../src/lib/apply/answers";
import type { ResumeItem } from "../../src/lib/types";

const now = new Date(2026, 11, 6); // Dec 6, 2026
const item = (startDate: string, endDate: string) => ({ id: startDate, kind: "experience", title: "Intern", organization: "Co", startDate, endDate, bullets: [], technologies: [] }) as ResumeItem;
const cases: [string, string, string, string][] = [
  ["Jan. 2027", "Apr. 2027", "December 2026", "Present"], // future → current
  ["May 2026", "Dec. 2026", "May 2026", "Dec. 2026"], // past/ongoing → unchanged
  ["2027-05", "2027-08", "December 2026", "Present"],
  ["Dec 2026", "Present", "Dec 2026", "Present"], // this month → unchanged
];
let ok = true;
for (const [s, e, ws, we] of cases) {
  const [r] = experiencesForForms([item(s, e)], now);
  const pass = r.startDate === ws && r.endDate === we;
  ok &&= pass;
  console.log(pass ? "ok  " : "FAIL", `${s} – ${e} → ${r.startDate} – ${r.endDate}`);
}
console.log(parseMonthYear("Sept. 2026")?.toISOString().slice(0, 7));
process.exit(ok ? 0 : 1);
