import { applyContext } from "../browser";
import { log } from "../db";
import type { Settings } from "../types";
import type { DiscoveredJob } from "./index";

/**
 * LinkedIn job search, using your signed-in LinkedIn session (Accounts page).
 * Filters to Easy Apply, internship + entry level, past week. Kept small and slow on purpose:
 * LinkedIn restricts accounts that look automated.
 */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const CARDS_JS = String.raw`Array.from(document.querySelectorAll('a[href*="/jobs/view/"]')).map((a) => {
  const m = (a.getAttribute('href') || '').match(/\/jobs\/view\/(\d+)/);
  const card = a.closest('li') || a.parentElement;
  const lines = (card ? card.innerText : a.innerText).split('\n').map((x) => x.trim()).filter(Boolean);
  const title = (a.getAttribute('aria-label') || lines[0] || '').replace(/ with verification$/i, '').trim();
  const rest = lines.filter((l) => l !== title && !/^(promoted|easy apply|viewed|actively reviewing|be an early applicant)/i.test(l));
  return { id: m ? m[1] : '', title, company: rest[0] || '', location: rest[1] || '' };
}).filter((x) => x.id)`;

export class LinkedInSignedOut extends Error {}

export function isSignedOutUrl(url: string) {
  return /linkedin\.com\/(login|authwall|checkpoint|uas\/login|signup)/.test(url) || /linkedin\.com\/?(\?|$)/.test(url);
}

export async function fetchLinkedIn(s: Settings): Promise<DiscoveredJob[]> {
  const ctx = await applyContext(s.apply.headless);
  const page = await ctx.newPage();
  const out = new Map<string, DiscoveredJob>();
  const levels = s.search.jobTypes.includes("any") ? "" : [...(s.search.jobTypes.includes("intern") ? ["1"] : []), ...(s.search.jobTypes.includes("new_grad") ? ["2"] : [])].join(",");
  const places = [...(s.search.countries.includes("US") ? ["United States"] : []), ...(s.search.countries.includes("Canada") ? ["Canada"] : [])];
  try {
    for (const kw of s.search.roleKeywords.slice(0, 2)) {
      for (const place of places) {
        const q = new URLSearchParams({ keywords: kw, location: place, f_TPR: "r604800", f_AL: "true" });
        if (levels) q.set("f_E", levels);
        if (s.search.countries.includes("Remote")) q.set("f_WT", "1,2,3");
        await page.goto(`https://www.linkedin.com/jobs/search/?${q}`, { waitUntil: "domcontentloaded", timeout: 45000 });
        await sleep(4000 + Math.random() * 3000);
        if (isSignedOutUrl(page.url())) throw new LinkedInSignedOut("Sign in to LinkedIn on the Accounts page first.");
        // The results list loads lazily; scroll it a few times.
        for (let i = 0; i < 4; i++) {
          await page.mouse.move(400, 500);
          await page.mouse.wheel(0, 1500);
          await sleep(1200 + Math.random() * 800);
        }
        const cards = (await page.evaluate(CARDS_JS)) as { id: string; title: string; company: string; location: string }[];
        for (const c of cards) {
          out.set(c.id, {
            id: `linkedin:${c.id}`,
            source: "linkedin",
            companyName: c.company || "Unknown",
            title: c.title,
            location: c.location || place,
            url: `https://www.linkedin.com/jobs/view/${c.id}/`,
          });
        }
        await sleep(5000 + Math.random() * 5000);
      }
    }
  } finally {
    await page.close().catch(() => {});
  }
  log("info", `LinkedIn: ${out.size} Easy Apply postings read.`);
  return [...out.values()];
}

/** Read a LinkedIn job description with the signed-in session. */
export async function linkedInDescription(url: string, headless: boolean): Promise<string | null> {
  const ctx = await applyContext(headless);
  const page = await ctx.newPage();
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
    await sleep(3500);
    const text = (await page.evaluate(String.raw`(() => {
      const el = document.querySelector('#job-details, .jobs-description__content, .jobs-box__html-content, [class*="description"]');
      return (el ? el.innerText : document.body.innerText).slice(0, 15000);
    })()`)) as string;
    return text && text.length > 200 ? text : null;
  } catch {
    return null;
  } finally {
    await page.close().catch(() => {});
  }
}
