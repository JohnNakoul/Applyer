import { kvGet, kvSet } from "./db";
import type { Profile, ResumeBank, Settings } from "./types";

export const DEFAULT_SETTINGS: Settings = {
  setupDone: false,
  career: { onboarded: false, major: "cs", tracks: ["big_tech"] },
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
  schedule: { enabled: false, intervalMinutes: 60 },
  notifications: {
    emailEnabled: false,
    gmailUser: "",
    gmailAppPassword: "",
    to: "",
    onApplied: false,
    onManual: true,
    onConfirm: true,
    onFailed: true,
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
    authorizedUS: false,
    authorizedCanada: true,
    needsSponsorshipUS: true,
    needsSponsorshipCanada: false,
  },
  eeo: {
    gender: "Decline to self-identify",
    race: "Decline to self-identify",
    hispanicLatino: "Decline to self-identify",
    veteran: "I am not a protected veteran",
    disability: "I do not want to answer",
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

export const getSettings = (): Settings => deepMerge(DEFAULT_SETTINGS, kvGet("settings", {}));
export const saveSettings = (s: Settings) => kvSet("settings", s);
export const getProfile = (): Profile => deepMerge(DEFAULT_PROFILE, kvGet("profile", {}));
export const saveProfile = (p: Profile) => kvSet("profile", p);
export const getBank = (): ResumeBank => deepMerge(EMPTY_BANK, kvGet("bank", {}));
export const saveBank = (b: ResumeBank) => kvSet("bank", b);

/** Hide secrets before sending settings to the browser UI. */
export function redactSettings(s: Settings): Settings {
  return {
    ...s,
    llm: { ...s.llm, apiKey: s.llm.apiKey ? "••••" + s.llm.apiKey.slice(-4) : "" },
    search: { ...s.search, adzuna: { ...s.search.adzuna, appKey: s.search.adzuna.appKey ? "••••••••" : "" } },
    notifications: { ...s.notifications, gmailAppPassword: s.notifications.gmailAppPassword ? "••••••••" : "" },
  };
}

/** Merge settings from the UI, keeping existing secrets when the redacted placeholder comes back. */
export function mergeIncomingSettings(incoming: Settings): Settings {
  const cur = getSettings();
  const next = deepMerge(cur, incoming);
  if (!incoming.llm?.apiKey || incoming.llm.apiKey.startsWith("••••")) next.llm.apiKey = cur.llm.apiKey;
  if (!incoming.notifications?.gmailAppPassword || incoming.notifications.gmailAppPassword.startsWith("••"))
    next.notifications.gmailAppPassword = cur.notifications.gmailAppPassword;
  if (!incoming.search?.adzuna?.appKey || incoming.search.adzuna.appKey.startsWith("••")) next.search.adzuna.appKey = cur.search.adzuna.appKey;
  return next;
}
