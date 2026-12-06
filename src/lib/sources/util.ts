export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|h[1-6]|ul|ol|tr)>/gi, "\n")
      .replace(/<li[^>]*>/gi, "• ")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim();
}

export function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&");
}

export function classifyJobType(title: string): "intern" | "new_grad" | "other" {
  const t = title.toLowerCase();
  if (/\b(intern|internship|co-?op|summer student|student researcher)\b/.test(t)) return "intern";
  if (/\b(new grad|new graduate|graduate|university grad|entry[- ]level|early career|junior|associate software|engineer i\b|engineer 1\b|level 1|20\d\d start)\b/.test(t))
    return "new_grad";
  // Titles that are entry level by nature outside engineering (sales, finance, marketing, labs…).
  if (/\b(analyst|associate|representative|coordinator|assistant|trainee|rotational|apprentice|client advisor|sales advisor|sdr|bdr)\b/.test(t) && !/\b(senior|sr\.?|lead|principal|manager|director|ii|iii)\b/.test(t))
    return "new_grad";
  return "other";
}

export type AtsKind = "greenhouse" | "lever" | "ashby" | "workday" | "linkedin" | "portal" | "other";

/** Big-tech career portals that need you to be signed in to apply. */
export const PORTAL_HOSTS: Record<string, string> = {
  "google.com": "Google",
  "amazon.jobs": "Amazon",
  "metacareers.com": "Meta",
  "careers.microsoft.com": "Microsoft",
  "jobs.apple.com": "Apple",
};

export function detectAts(url: string): AtsKind {
  const u = url.toLowerCase();
  if (u.includes("greenhouse.io") || /[?&]gh_jid=/.test(u)) return "greenhouse";
  if (u.includes("jobs.lever.co")) return "lever";
  if (u.includes("ashbyhq.com") || /[?&]ashby_jid=/.test(u)) return "ashby";
  if (u.includes("myworkdayjobs.com") || u.includes("myworkdaysite.com")) return "workday";
  if (/linkedin\.com\/jobs\/view\//.test(u)) return "linkedin";
  if (/google\.com\/about\/careers|amazon\.jobs|metacareers\.com|careers\.microsoft\.com|jobs\.apple\.com/.test(u)) return "portal";
  return "other";
}

/** Parse a careers URL a user pastes into a company config. */
export function parseCareersUrl(raw: string):
  | { ats: "greenhouse" | "lever" | "ashby"; board: string }
  | { ats: "workday"; host: string; tenant: string; site: string }
  | { ats: "custom" } {
  try {
    const u = new URL(raw.trim());
    const parts = u.pathname.split("/").filter(Boolean);
    if (u.host.endsWith("greenhouse.io")) {
      const forParam = u.searchParams.get("for");
      return { ats: "greenhouse", board: forParam || parts[0] };
    }
    if (u.host === "jobs.lever.co") return { ats: "lever", board: parts[0] };
    if (u.host === "jobs.ashbyhq.com") return { ats: "ashby", board: parts[0] };
    if (u.host.endsWith("myworkdayjobs.com")) {
      const tenant = u.host.split(".")[0];
      const site = parts.find((p) => !/^[a-z]{2}-[A-Z]{2}$/.test(p)) || "External";
      return { ats: "workday", host: u.host, tenant, site };
    }
  } catch {
    /* fallthrough */
  }
  return { ats: "custom" };
}
