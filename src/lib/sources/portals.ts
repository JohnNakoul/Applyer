import { renderBrowser } from "../browser";
import { log } from "../db";
import type { Settings } from "../types";
import type { DiscoveredJob } from "./index";
import { htmlToText } from "./util";

/**
 * Big-tech career portals. Amazon has a public JSON search; Google, Apple, Microsoft and Meta
 * render results client-side, so they're read from the search page in a headless browser.
 * Only companies you have selected are searched.
 */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function searchTerms(s: Settings): string[] {
  const kw = s.search.roleKeywords.slice(0, 2);
  const levels = s.search.jobTypes.includes("any") ? [""] : s.search.jobTypes.map((t) => (t === "intern" ? "intern" : "new grad"));
  const out: string[] = [];
  for (const k of kw) for (const l of levels) out.push(`${k} ${l}`.trim());
  return out.slice(0, 4);
}

// ---------------- Amazon (JSON) ----------------

type AmazonJob = {
  id_icims: string;
  title: string;
  normalized_location?: string;
  location?: string;
  job_path: string;
  description?: string;
  basic_qualifications?: string;
  preferred_qualifications?: string;
  posted_date?: string;
  country_code?: string;
};

export async function fetchAmazon(s: Settings): Promise<DiscoveredJob[]> {
  const out = new Map<string, DiscoveredJob>();
  const countries = [...(s.search.countries.includes("US") ? ["USA"] : []), ...(s.search.countries.includes("Canada") ? ["CAN"] : [])];
  for (const q of searchTerms(s)) {
    const params = new URLSearchParams({ base_query: q, result_limit: "100", sort: "recent" });
    for (const c of countries) params.append("country[]", c);
    const res = await fetch(`https://www.amazon.jobs/en/search.json?${params}`, { headers: { "user-agent": "Mozilla/5.0 Applyer/1.0", accept: "application/json" } });
    if (!res.ok) throw new Error(`Amazon HTTP ${res.status}`);
    const data = (await res.json()) as { jobs: AmazonJob[] };
    for (const j of data.jobs || []) {
      out.set(j.id_icims, {
        id: `amazon:${j.id_icims}`,
        source: "portal",
        companyName: "Amazon",
        title: j.title,
        location: j.normalized_location || j.location || "",
        url: `https://www.amazon.jobs${j.job_path}`,
        description: htmlToText([j.description, "Basic qualifications:", j.basic_qualifications, "Preferred qualifications:", j.preferred_qualifications].filter(Boolean).join("\n")),
        postedAt: j.posted_date ? new Date(j.posted_date).toISOString() : undefined,
      });
    }
    await sleep(800);
  }
  return [...out.values()];
}

// ---------------- Browser-read portals ----------------

type Portal = { company: string; url: (q: string) => string; extract: string; base: string };

// In-page extractors (plain JS strings; see apply/scan.ts for why).
const PORTALS: Portal[] = [
  {
    company: "Google",
    url: (q) => `https://www.google.com/about/careers/applications/jobs/results?q=${encodeURIComponent(q)}`,
    base: "https://www.google.com/about/careers/applications/",
    extract: String.raw`Array.from(document.querySelectorAll('li')).filter((li) => li.querySelector('h3') && li.querySelector('a[href*="jobs/results/"]')).map((li) => {
      const t = li.innerText;
      const loc = (t.split('place')[1] || '').split('bar_chart')[0];
      return { title: li.querySelector('h3').innerText.trim(), location: loc.replace(/\s+/g, ' ').trim(), href: li.querySelector('a[href*="jobs/results/"]').getAttribute('href').split('?')[0] };
    })`,
  },
  {
    company: "Microsoft",
    url: (q) => `https://apply.careers.microsoft.com/careers?query=${encodeURIComponent(q)}`,
    base: "https://apply.careers.microsoft.com",
    extract: String.raw`Array.from(document.querySelectorAll('a[href*="/careers/job/"]')).map((a) => {
      const lines = (a.innerText || '').split('\n').map((x) => x.trim()).filter(Boolean);
      return { title: lines[0] || '', location: lines.slice(1).find((l) => /,|united states|canada|remote/i.test(l)) || '', href: a.getAttribute('href') };
    })`,
  },
  {
    company: "Meta",
    url: (q) => `https://www.metacareers.com/jobsearch/?q=${encodeURIComponent(q)}`,
    base: "https://www.metacareers.com",
    extract: String.raw`Array.from(document.querySelectorAll('a[href*="/job_details/"]')).map((a) => {
      const lines = (a.innerText || '').split('\n').map((x) => x.trim()).filter(Boolean);
      return { title: lines[0] || '', location: lines[1] || '', href: a.getAttribute('href') };
    })`,
  },
  {
    company: "Apple",
    url: (q) => `https://jobs.apple.com/en-us/search?search=${encodeURIComponent(q)}&sort=relevance`,
    base: "https://jobs.apple.com",
    extract: String.raw`Array.from(document.querySelectorAll('a[href*="/details/"]')).filter((a) => !/see full|where we|locationPicker/i.test(a.innerText + a.getAttribute('href'))).map((a) => {
      const row = a.closest('li, tr, [role=listitem]') || a.parentElement;
      const lines = (row ? row.innerText : a.innerText).split('\n').map((x) => x.trim()).filter(Boolean);
      return { title: (a.innerText || '').trim(), location: lines.find((l) => /,|united states|canada/i.test(l) && l !== a.innerText.trim()) || '', href: a.getAttribute('href').split('?')[0] };
    })`,
  },
];

export async function fetchPortals(s: Settings, selected: Set<string>): Promise<DiscoveredJob[]> {
  const out = new Map<string, DiscoveredJob>();
  if (selected.has("Amazon")) {
    try {
      for (const j of await fetchAmazon(s)) out.set(j.id, j);
    } catch (e) {
      await log("warn", `Amazon search failed: ${e}`);
    }
  }
  const todo = PORTALS.filter((p) => selected.has(p.company));
  if (!todo.length) return [...out.values()];
  const browser = await renderBrowser();
  const ctx = await browser.newContext({ locale: "en-US" });
  try {
    for (const p of todo) {
      let found = 0;
      for (const q of searchTerms(s)) {
        const page = await ctx.newPage();
        try {
          await page.goto(p.url(q), { waitUntil: "domcontentloaded", timeout: 45000 });
          await page.waitForTimeout(6000);
          const rows = (await page.evaluate(p.extract)) as { title: string; location: string; href: string }[];
          for (const r of rows) {
            if (!r.title || !r.href) continue;
            const url = new URL(r.href, p.base).toString();
            const id = `${p.company.toLowerCase()}:${url.replace(/[?#].*$/, "")}`;
            if (!out.has(id)) found++;
            out.set(id, { id, source: "portal", companyName: p.company, title: r.title, location: r.location, url });
          }
        } catch (e) {
          await log("warn", `${p.company} careers search failed: ${String(e).split("\n")[0]}`);
        } finally {
          await page.close();
        }
        await sleep(1500);
      }
      await log("info", `${p.company} careers: ${found} postings read.`);
    }
  } finally {
    await ctx.close();
  }
  return [...out.values()];
}
