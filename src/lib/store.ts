import { kvGet, kvSet } from "./db";
import type { Profile, ResumeBank, Settings } from "./types";

export const DEFAULT_SETTINGS: Settings = {
  setupDone: false,
  career: { onboarded: false, major: "cs", majors: ["cs"], tracks: ["big_tech"] },
  llm: { provider: "gemini", apiKey: "", model: "gemini-flash-latest" },
  search: {
    roleKeywords: [
      "software engineer",
      "software developer",
      "software development engineer",
      "swe",
      "backend",
      "back end",
      "frontend",
      "front end",
      "full stack",
      "fullstack",
      "mobile engineer",
      "platform engineer",
      "infrastructure engineer",
      "machine learning engineer",
    ],
    excludeKeywords: ["senior", "staff", "principal", "manager", "director", "lead", "sr.", "phd", "ii", "iii"],
    jobTypes: ["intern", "new_grad"],
    countries: ["US", "Canada", "Remote"],
    postedWithinDays: 21,
    companyScope: "selected",
    sources: { simplifyInternships: true, simplifyNewGrad: true, companyBoards: true, adzuna: false, portals: true, linkedin: false },
    adzuna: { appId: "", appKey: "" },
    requireNoSponsorshipIssue: false,
  },
  tailoring: {
    enabled: true,
    mode: "rewrite",
    maxExperiences: 3,
    maxProjects: 3,
    maxBulletsPerItem: 4,
    addMissingSkills: false,
    swapTechnologies: false,
    swapItems: false,
    includeSummary: false,
    onePage: true,
    minAtsScore: 75,
    maxIterations: 2,
  },
  apply: {
    autoApply: true,
    dryRun: true,
    headless: true,
    maxPerDay: 30,
    delaySeconds: 45,
    coverLetter: "when_required",
    tryOtherSites: true,
    linkedinMaxPerDay: 15,
  },
  resumeTemplate: { id: "jake", accent: "#2b59c3" },
  coverLetterTailoring: { source: "base", strength: "light" },
  schedule: { enabled: true, intervalMinutes: 60, activeHours: { start: 8, end: 20 } },
  notifications: {
    emailEnabled: false,
    gmailUser: "",
    gmailAppPassword: "",
    to: "",
    onApplied: false,
    onManual: true,
    onConfirm: true,
    onFailed: true,
    weeklySummary: true,
  },
};

export const DEFAULT_PROFILE: Profile = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  address: { city: "", region: "", country: "Canada" },
  links: {},
  education: [],
  workAuth: {
    US: { authorized: false, needsSponsorshipNow: true, needsSponsorshipFuture: true, status: "", relocate: true, clearance: "None" },
    Canada: { authorized: true, needsSponsorshipNow: false, needsSponsorshipFuture: false, status: "", relocate: true },
  },
  eeo: {
    gender: "Decline to self-identify",
    race: "Decline to self-identify",
    hispanicLatino: "Decline to self-identify",
    veteran: "I am not a veteran",
    disability: "I do not want to answer",
    sexualOrientation: "Decline to self-identify",
    transgender: "Decline to self-identify",
  },
  availability: { willingToRelocate: true },
  howDidYouHear: "Company careers website",
  answers: [],
};

export const EMPTY_BANK: ResumeBank = { items: [], skills: [], education: [], extras: [] };

function deepMerge<T>(base: T, over: unknown): T {
  if (Array.isArray(base) || typeof base !== "object" || base === null) return (over ?? base) as T;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  if (over && typeof over === "object") {
    for (const [k, v] of Object.entries(over as Record<string, unknown>)) {
      const b = (base as Record<string, unknown>)[k];
      out[k] = b && typeof b === "object" && !Array.isArray(b) ? deepMerge(b, v) : v;
    }
  }
  return out as T;
}

/**
 * Server-managed values (Vercel / GitHub secrets) override per-user settings:
 *  - GEMINI_API_KEY: one shared AI key for every account
 *  - ADZUNA_APP_ID / ADZUNA_APP_KEY: shared Adzuna access
 * The browser always runs headless on the server.
 */
/**
 * The site offers a shared AI (off by default: every user brings their own key). A host can turn it on with
 * SHARED_AI=on plus at least one of GEMINI_API_KEY / GROQ_API_KEY / CEREBRAS_API_KEY / OPENROUTER_API_KEY.
 */
const sharedPoolConfigured = () =>
  process.env.SHARED_AI === "on" && !!(process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY || process.env.CEREBRAS_API_KEY || process.env.OPENROUTER_API_KEY);

function applyServerOverrides(s: Settings): Settings {
  // Your own key (Settings → AI, or setup) always wins. Without one, the site's shared AI pool is used (see llm.sharedPool).
  const ownKey = !!s.llm.apiKey && !s.llm.managed;
  if (!ownKey && sharedPoolConfigured()) s.llm = { provider: "gemini", apiKey: "", model: "", managed: true };
  if (process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY) s.search.adzuna = { appId: process.env.ADZUNA_APP_ID, appKey: process.env.ADZUNA_APP_KEY, managed: true };
  if (!process.env.APPLYER_SHOW_BROWSER) s.apply.headless = true;
  return s;
}

export const getSettings = async (): Promise<Settings> => applyServerOverrides(deepMerge(DEFAULT_SETTINGS, await kvGet("settings", {})));
export const saveSettings = async (s: Settings) => {
  const copy = structuredClone(s);
  if (copy.llm.managed) copy.llm = { ...DEFAULT_SETTINGS.llm };
  if (copy.search.adzuna.managed) copy.search.adzuna = { appId: "", appKey: "" };
  await kvSet("settings", copy);
};
/** Profiles saved before per-country work authorization used flat fields; carry those answers over. */
function migrateProfile(raw: Record<string, unknown>): Record<string, unknown> {
  const wa = raw.workAuth as Record<string, unknown> | undefined;
  if (!wa || "US" in wa || !("authorizedUS" in wa)) return raw;
  return {
    ...raw,
    workAuth: {
      citizenship: wa.citizenship,
      US: { authorized: !!wa.authorizedUS, needsSponsorshipNow: !!wa.needsSponsorshipUS, needsSponsorshipFuture: !!wa.needsSponsorshipUS },
      Canada: { authorized: !!wa.authorizedCanada, needsSponsorshipNow: !!wa.needsSponsorshipCanada, needsSponsorshipFuture: !!wa.needsSponsorshipCanada },
    },
  };
}
export const getProfile = async (): Promise<Profile> => deepMerge(DEFAULT_PROFILE, migrateProfile(await kvGet("profile", {})));
export const saveProfile = (p: Profile) => kvSet("profile", p);
export const getBank = async (): Promise<ResumeBank> => deepMerge(EMPTY_BANK, await kvGet("bank", {}));
export const saveBank = (b: ResumeBank) => kvSet("bank", b);

/** Hide secrets before sending settings to the browser. */
export function redactSettings(s: Settings): Settings {
  return {
    ...s,
    llm: { ...s.llm, apiKey: s.llm.managed ? "" : s.llm.apiKey ? "••••" + s.llm.apiKey.slice(-4) : "", sharedAvailable: sharedPoolConfigured() },
    search: { ...s.search, adzuna: { ...s.search.adzuna, appKey: s.search.adzuna.appKey ? "••••••••" : "" } },
    notifications: { ...s.notifications, gmailAppPassword: s.notifications.gmailAppPassword ? "••••••••" : "" },
  };
}

/** Merge settings from the browser, keeping existing secrets when the redacted placeholder comes back. */
export async function mergeIncomingSettings(incoming: Settings): Promise<Settings> {
  const cur = await getSettings();
  const next = deepMerge(cur, incoming);
  if (!incoming.llm?.apiKey || incoming.llm.apiKey.startsWith("••••")) next.llm.apiKey = cur.llm.apiKey;
  if (!incoming.notifications?.gmailAppPassword || incoming.notifications.gmailAppPassword.startsWith("••"))
    next.notifications.gmailAppPassword = cur.notifications.gmailAppPassword;
  if (!incoming.search?.adzuna?.appKey || incoming.search.adzuna.appKey.startsWith("••")) next.search.adzuna.appKey = cur.search.adzuna.appKey;
  return applyServerOverrides(next);
}
