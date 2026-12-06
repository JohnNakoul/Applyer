import type { DiscoveredJob } from "./index";

// Community-maintained lists of internship / new-grad postings, updated daily.
const FEEDS = {
  intern: [
    "https://raw.githubusercontent.com/SimplifyJobs/Summer2027-Internships/dev/.github/scripts/listings.json",
    "https://raw.githubusercontent.com/SimplifyJobs/Summer2026-Internships/dev/.github/scripts/listings.json",
  ],
  new_grad: ["https://raw.githubusercontent.com/SimplifyJobs/New-Grad-Positions/dev/.github/scripts/listings.json"],
};

type Listing = {
  id: string;
  company_name: string;
  title: string;
  url: string;
  locations: string[];
  active: boolean;
  is_visible: boolean;
  date_posted: number;
  sponsorship?: string;
  terms?: string[];
};

export async function fetchSimplify(kind: "intern" | "new_grad"): Promise<DiscoveredJob[]> {
  const seen = new Set<string>();
  const out: DiscoveredJob[] = [];
  for (const feed of FEEDS[kind]) {
    const res = await fetch(feed);
    if (!res.ok) continue;
    const list = (await res.json()) as Listing[];
    for (const l of list) {
      if (!l.active || l.is_visible === false || seen.has(l.id)) continue;
      seen.add(l.id);
      out.push({
        id: `simplify:${l.id}`,
        source: kind === "intern" ? "simplify-intern" : "simplify-newgrad",
        companyName: l.company_name,
        title: l.title,
        location: (l.locations || []).join("; "),
        url: l.url,
        sponsorship: l.sponsorship,
        postedAt: l.date_posted ? new Date(l.date_posted * 1000).toISOString() : undefined,
        jobType: kind,
      });
    }
  }
  return out;
}
