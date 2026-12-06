import type { DiscoveredJob } from "./index";
import { htmlToText, decodeEntities, detectAts } from "./util";

const UA = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Applyer/1.0", accept: "application/json" };

export class RateLimited extends Error {}

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  // One patient retry on 429: Workday in particular rate-limits aggressively.
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(url, { ...init, headers: { ...UA, ...(init?.headers || {}) } });
    if (res.status === 429) {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 15000));
        continue;
      }
      throw new RateLimited(`rate-limited by ${new URL(url).host}`);
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return (await res.json()) as T;
  }
  throw new RateLimited(`rate-limited by ${new URL(url).host}`);
}

// ---------------- Greenhouse ----------------
type GhJob = { id: number; title: string; absolute_url: string; location?: { name: string }; updated_at?: string; first_published?: string; content?: string };

export async function fetchGreenhouse(board: string, company: string): Promise<DiscoveredJob[]> {
  const data = await getJson<{ jobs: GhJob[] }>(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`);
  return data.jobs.map((j) => ({
    id: `greenhouse:${board}:${j.id}`,
    source: "greenhouse",
    companyName: company,
    title: j.title,
    location: j.location?.name ?? "",
    // Canonical hosted form; company sites often embed the same form.
    url: `https://job-boards.greenhouse.io/${board}/jobs/${j.id}`,
    description: j.content ? htmlToText(decodeEntities(j.content)) : undefined,
    postedAt: j.first_published || j.updated_at,
  }));
}

// ---------------- Lever ----------------
type LeverJob = {
  id: string;
  text: string;
  hostedUrl: string;
  createdAt: number;
  categories: { location?: string; allLocations?: string[]; commitment?: string };
  descriptionPlain?: string;
  lists?: { text: string; content: string }[];
  additionalPlain?: string;
  workplaceType?: string;
};

function leverDescription(j: LeverJob) {
  const lists = (j.lists || []).map((l) => `${l.text}\n${htmlToText(l.content)}`).join("\n\n");
  return [j.descriptionPlain, lists, j.additionalPlain].filter(Boolean).join("\n\n");
}

export async function fetchLever(board: string, company: string): Promise<DiscoveredJob[]> {
  const data = await getJson<LeverJob[]>(`https://api.lever.co/v0/postings/${board}?mode=json`);
  return data.map((j) => ({
    id: `lever:${board}:${j.id}`,
    source: "lever",
    companyName: company,
    title: j.text,
    location: (j.categories.allLocations || [j.categories.location]).filter(Boolean).join("; ") + (j.workplaceType === "remote" ? "; Remote" : ""),
    url: j.hostedUrl,
    description: leverDescription(j),
    postedAt: new Date(j.createdAt).toISOString(),
  }));
}

// ---------------- Ashby ----------------
type AshbyJob = {
  id: string;
  title: string;
  location: string;
  secondaryLocations?: { location: string }[];
  isRemote?: boolean;
  jobUrl: string;
  applyUrl: string;
  publishedAt?: string;
  descriptionPlain?: string;
  isListed?: boolean;
};

export async function fetchAshby(board: string, company: string): Promise<DiscoveredJob[]> {
  const data = await getJson<{ jobs: AshbyJob[] }>(`https://api.ashbyhq.com/posting-api/job-board/${board}`);
  return data.jobs
    .filter((j) => j.isListed !== false)
    .map((j) => ({
      id: `ashby:${board}:${j.id}`,
      source: "ashby",
      companyName: company,
      title: j.title,
      location: [j.location, ...(j.secondaryLocations || []).map((s) => s.location), j.isRemote ? "Remote" : ""].filter(Boolean).join("; "),
      url: j.jobUrl,
      description: j.descriptionPlain,
      postedAt: j.publishedAt,
    }));
}

// ---------------- Workday ----------------
type WdPosting = { title: string; externalPath: string; locationsText?: string; postedOn?: string; bulletFields?: string[] };

export async function fetchWorkday(host: string, tenant: string, site: string, company: string, roleKeywords: string[]): Promise<DiscoveredJob[]> {
  // Workday has thousands of postings per tenant; search with a few role terms rather than paging everything.
  const terms = Array.from(new Set(["software engineer intern", "software engineer new grad", "software engineer", ...roleKeywords.slice(0, 2)]));
  const out = new Map<string, DiscoveredJob>();
  for (const searchText of terms) {
    for (let offset = 0; offset < 100; offset += 20) {
      const data = await getJson<{ jobPostings: WdPosting[]; total: number }>(`https://${host}/wday/cxs/${tenant}/${site}/jobs`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ appliedFacets: {}, limit: 20, offset, searchText }),
      });
      for (const p of data.jobPostings || []) {
        if (!p.externalPath) continue;
        const id = `workday:${tenant}:${p.externalPath.split("_").pop()}`;
        out.set(id, {
          id,
          source: "workday",
          companyName: company,
          title: p.title,
          location: p.locationsText || "",
          url: `https://${host}/${site}${p.externalPath}`,
          postedAt: workdayPostedOn(p.postedOn),
        });
      }
      if (!data.jobPostings || data.jobPostings.length < 20 || offset + 20 >= data.total) break;
      await new Promise((r) => setTimeout(r, 1200));
    }
    await new Promise((r) => setTimeout(r, 1200));
  }
  return [...out.values()];
}

function workdayPostedOn(s?: string): string | undefined {
  if (!s) return undefined;
  const now = Date.now();
  if (/today/i.test(s)) return new Date(now).toISOString();
  if (/yesterday/i.test(s)) return new Date(now - 864e5).toISOString();
  const m = s.match(/(\d+)\+?\s*Days?/i);
  if (m) return new Date(now - Number(m[1]) * 864e5).toISOString();
  return undefined;
}

// ---------------- Job description fetch (for listings that came without one) ----------------

export async function fetchDescription(url: string): Promise<string | null> {
  try {
    const ats = detectAts(url);
    const u = new URL(url);
    const parts = u.pathname.split("/").filter(Boolean);
    if (ats === "greenhouse") {
      const board = u.searchParams.get("for") || parts[0];
      const id = u.searchParams.get("token") || u.searchParams.get("gh_jid") || parts[parts.indexOf("jobs") + 1];
      if (board && id && parts[0] !== "embed") {
        const j = await getJson<GhJob>(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs/${id}`);
        if (j.content) return htmlToText(decodeEntities(j.content));
      }
    } else if (ats === "lever" && parts.length >= 2) {
      const j = await getJson<LeverJob>(`https://api.lever.co/v0/postings/${parts[0]}/${parts[1]}`);
      return leverDescription(j);
    } else if (ats === "ashby" && parts.length >= 2) {
      const data = await getJson<{ jobs: AshbyJob[] }>(`https://api.ashbyhq.com/posting-api/job-board/${parts[0]}`);
      const j = data.jobs.find((x) => x.id === parts[1]);
      if (j?.descriptionPlain) return j.descriptionPlain;
    } else if (ats === "workday") {
      const tenant = u.host.split(".")[0];
      const jobIdx = parts.indexOf("job");
      const site = parts.slice(0, jobIdx).filter((p) => !/^[a-z]{2}-[A-Z]{2}$/.test(p)).pop();
      if (jobIdx > 0 && site) {
        const path = parts.slice(jobIdx).join("/");
        const j = await getJson<{ jobPostingInfo?: { jobDescription?: string } }>(`https://${u.host}/wday/cxs/${tenant}/${site}/${path}`);
        if (j.jobPostingInfo?.jobDescription) return htmlToText(j.jobPostingInfo.jobDescription);
      }
    }
    // Generic fallback: plain HTML fetch.
    const res = await fetch(url, { headers: { "user-agent": UA["user-agent"] } });
    if (res.ok) {
      const text = htmlToText(await res.text());
      if (text.length > 400) return text.slice(0, 15000);
    }
  } catch {
    /* ignore */
  }
  return null;
}

/** Last resort for client-rendered career sites: read the page text in a headless browser. */
export async function browserDescription(url: string): Promise<string | null> {
  const { renderBrowser } = await import("../browser");
  const page = await (await renderBrowser()).newPage();
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.waitForTimeout(5000);
    const text = (await page.evaluate(`(document.querySelector('main') || document.body).innerText.slice(0, 15000)`)) as string;
    return text && text.length > 400 ? text : null;
  } catch {
    return null;
  } finally {
    await page.close().catch(() => {});
  }
}
