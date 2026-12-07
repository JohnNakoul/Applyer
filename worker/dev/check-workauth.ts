// Offline checks for per-country work authorization answers.
import assert from "node:assert/strict";
import { decideAnswers } from "../../src/lib/apply/answers";
import { DEFAULT_PROFILE } from "../../src/lib/store";

const profile = structuredClone(DEFAULT_PROFILE);
profile.workAuth.US = { authorized: false, needsSponsorshipNow: false, needsSponsorshipFuture: true, status: "TN eligible (Canadian citizen)", relocate: true, clearance: "None" };
profile.workAuth.Canada = { authorized: true, needsSponsorshipNow: false, needsSponsorshipFuture: false, status: "Canadian citizen", relocate: false };
const ctx = (location: string) => ({ profile, resume: { experiences: [], projects: [], skills: [], education: [], extras: [] }, job: { title: "SWE", company: "X", location, description: "" }, resumePath: "r.pdf" });
const ask = async (label: string, location: string, options?: string[]) =>
  (await decideAnswers([{ key: "k", kind: options ? "radio" : "text", label, required: true, options }], ctx(location)))[0]?.value;

(async () => {
  const yn = ["Yes", "No"];
  assert.equal(await ask("Are you legally authorized to work in the country for which you are applying?", "Toronto, ON", yn), "Yes");
  assert.equal(await ask("Are you legally authorized to work in the country for which you are applying?", "Seattle, WA", yn), "No");
  assert.equal(await ask("Will you now or in the future require sponsorship?", "Seattle, WA", yn), "Yes");
  assert.equal(await ask("Will you require us to sponsor you now?", "Seattle, WA", yn), "No", "'us' is not the United States");
  assert.equal(await ask("Will you require sponsorship in the future?", "Seattle, WA", yn), "Yes");
  assert.equal(await ask("Are you authorized to work in Canada?", "Seattle, WA", yn), "Yes", "named country wins");
  assert.equal(await ask("Are you a Canadian citizen?", "Seattle, WA", yn), "Yes");
  assert.equal(await ask("Are you willing to relocate to Canada?", "Seattle, WA", yn), "No");
  console.log("work authorization: all checks passed");
})();
