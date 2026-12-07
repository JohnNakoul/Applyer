import type { Company, Job, Settings } from "./types";

// State/province codes are matched case-sensitively so words like "in", "or", "on" don't count.
const US_CODES = /\b(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC|US|USA)\b/;
const US_ABBR = /\b(SF|NYC|LA|SV|DC|SoCal|NorCal)\b/;
const US_WORDS =
  /united states|new york|san francisco|seattle|bay area|silicon valley|boston|austin|chicago|los angeles|alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|wisconsin|wyoming/i;
const CA_CODES = /\b(ON|BC|QC|AB|MB|SK|NS|NB|NL|PE)\b/;
const CA_WORDS = /canada|toronto|vancouver|montr[eé]al|waterloo|ottawa|calgary/i;
const US_STATES = { test: (s: string) => US_CODES.test(s) || US_ABBR.test(s) || US_WORDS.test(s) };
const CANADA = { test: (s: string) => CA_CODES.test(s) || CA_WORDS.test(s) };
const REMOTE = /remote|anywhere/i;

const wordRe = (k: string) => new RegExp(`(^|[^a-z0-9])${k.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`, "i");

/** Cheap check used before storing a posting: does the title fit your roles at all? */
export function titleMatches(title: string, s: Settings): boolean {
  const t = title.toLowerCase();
  return s.search.roleKeywords.some((k) => wordRe(k).test(t)) && !s.search.excludeKeywords.some((k) => wordRe(k).test(t));
}

export function matchJob(job: Job, company: Company | undefined, s: Settings): { ok: boolean; reason: string } {
  const title = job.title.toLowerCase();

  if (!s.search.roleKeywords.some((k) => wordRe(k).test(title))) return { ok: false, reason: "title doesn't match role keywords" };
  const excl = s.search.excludeKeywords.find((k) => wordRe(k).test(title));
  if (excl) return { ok: false, reason: `title contains excluded keyword "${excl}"` };

  if (!s.search.jobTypes.includes("any")) {
    const t = job.job_type || "other";
    if (!s.search.jobTypes.includes(t as "intern" | "new_grad")) return { ok: false, reason: `job type is ${t}` };
  }

  const loc = job.location || "";
  if (loc) {
    const okLoc =
      (s.search.countries.includes("US") && US_STATES.test(loc)) ||
      (s.search.countries.includes("Canada") && CANADA.test(loc)) ||
      (s.search.countries.includes("Remote") && REMOTE.test(loc));
    if (!okLoc) return { ok: false, reason: `location "${loc.slice(0, 60)}" not in selected countries` };
  }

  if (job.posted_at && s.search.postedWithinDays > 0) {
    const age = (Date.now() - new Date(job.posted_at).getTime()) / 864e5;
    if (age > s.search.postedWithinDays) return { ok: false, reason: `posted ${Math.round(age)} days ago` };
  }

  // Start fresh: nothing posted (or, when the date is unknown, first seen) before the day you chose.
  if (s.search.notBefore) {
    const when = new Date(job.posted_at || job.discovered_at).getTime();
    if (when < new Date(`${s.search.notBefore}T00:00:00-05:00`).getTime()) return { ok: false, reason: `posted before ${s.search.notBefore} (start date in Settings)` };
  }

  if (job.source.startsWith("simplify") || job.source === "adzuna" || job.source === "linkedin") {
    if (s.search.companyScope === "selected" && (!company || !company.enabled)) return { ok: false, reason: "company not in your list" };
  } else if (company && !company.enabled) {
    return { ok: false, reason: "company disabled" };
  }

  if (s.search.requireNoSponsorshipIssue && job.sponsorship && /does not offer|u\.s\. citizenship/i.test(job.sponsorship))
    return { ok: false, reason: `sponsorship: ${job.sponsorship}` };

  return { ok: true, reason: "matches your preferences" };
}
