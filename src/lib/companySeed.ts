export type CompanySeed = {
  name: string;
  ats: "greenhouse" | "lever" | "ashby" | "workday" | "custom";
  board?: string;
  workday?: { host: string; tenant: string; site: string };
  careersUrl?: string;
  enabled?: boolean;
  limit?: { count: number; windowDays: number };
  requireConfirmation?: boolean;
  aliases?: string[];
  verified?: boolean;
};

const gh = (name: string, board: string, aliases?: string[]): CompanySeed => ({ name, ats: "greenhouse", board, aliases, verified: true });
const lv = (name: string, board: string): CompanySeed => ({ name, ats: "lever", board, verified: true });
const ab = (name: string, board: string): CompanySeed => ({ name, ats: "ashby", board, verified: true });
const wd = (name: string, tenant: string, n: string, site: string, verified = false): CompanySeed => ({
  name,
  ats: "workday",
  workday: { host: `${tenant}.${n}.myworkdayjobs.com`, tenant, site },
  verified,
});
const custom = (name: string, careersUrl: string, extra: Partial<CompanySeed> = {}): CompanySeed => ({
  name,
  ats: "custom",
  careersUrl,
  verified: true,
  ...extra,
});

/**
 * Default company list: big tech + well-known tech employers in the US and Canada.
 * Board tokens marked verified were confirmed against the live public job-board APIs.
 * Workday entries marked unverified are best-known configs; the app flags them if a fetch fails.
 */
export const COMPANY_SEED: CompanySeed[] = [
  // Big tech with custom career portals (discovered via SimplifyJobs lists; auto-apply adapters come in v2)
  custom("Google", "https://www.google.com/about/careers/applications/jobs/results", {
    limit: { count: 3, windowDays: 30 },
    requireConfirmation: true,
    aliases: ["Alphabet", "Google DeepMind", "DeepMind"],
  }),
  custom("Meta", "https://www.metacareers.com/jobs", { aliases: ["Facebook", "Meta Platforms"] }),
  custom("Amazon", "https://www.amazon.jobs/", { aliases: ["Amazon Web Services", "AWS", "Amazon.com"] }),
  custom("Apple", "https://jobs.apple.com/"),
  custom("Microsoft", "https://jobs.careers.microsoft.com/"),
  custom("Netflix", "https://explore.jobs.netflix.net/careers"),
  custom("Shopify", "https://www.shopify.com/careers"),
  custom("Uber", "https://www.uber.com/us/en/careers/"),
  custom("LinkedIn", "https://careers.linkedin.com/"),
  custom("Tesla", "https://www.tesla.com/careers"),
  custom("IBM", "https://www.ibm.com/careers"),
  custom("Bloomberg", "https://www.bloomberg.com/company/careers/"),
  custom("Intuit", "https://jobs.intuit.com/"),
  custom("Atlassian", "https://www.atlassian.com/company/careers"),
  custom("Oracle", "https://careers.oracle.com/"),

  // Greenhouse (verified)
  gh("Stripe", "stripe"),
  gh("Airbnb", "airbnb"),
  gh("Databricks", "databricks"),
  gh("Figma", "figma"),
  gh("Coinbase", "coinbase"),
  gh("Robinhood", "robinhood"),
  gh("Pinterest", "pinterest"),
  gh("Lyft", "lyft"),
  gh("Reddit", "reddit"),
  gh("Discord", "discord"),
  gh("Cloudflare", "cloudflare"),
  gh("Datadog", "datadog"),
  gh("Dropbox", "dropbox"),
  gh("Instacart", "instacart", ["Maplebear"]),
  gh("Twitch", "twitch"),
  gh("Roblox", "roblox"),
  gh("Brex", "brex"),
  gh("Anthropic", "anthropic"),
  gh("Scale AI", "scaleai", ["Scale"]),
  gh("DoorDash", "doordashusa"),
  gh("Asana", "asana"),
  gh("Affirm", "affirm"),
  gh("Samsara", "samsara"),
  gh("GitLab", "gitlab"),
  gh("MongoDB", "mongodb"),
  gh("Twilio", "twilio"),
  gh("Okta", "okta"),
  gh("Elastic", "elastic"),
  gh("Squarespace", "squarespace"),
  gh("Duolingo", "duolingo"),
  gh("Waymo", "waymo"),
  gh("Verkada", "verkada"),
  gh("Chime", "chime"),
  gh("Gusto", "gusto"),
  gh("Toast", "toast"),
  gh("Mercury", "mercury"),
  gh("Vercel", "vercel"),
  gh("SpaceX", "spacex"),
  gh("SoFi", "sofi"),
  gh("Block", "block", ["Square", "Cash App"]),
  gh("Epic Games", "epicgames"),
  gh("Riot Games", "riotgames"),
  gh("Jane Street", "janestreet"),
  gh("Jump Trading", "jumptrading"),
  gh("IMC Trading", "imc", ["IMC"]),
  gh("Point72", "point72"),

  // Lever (verified)
  lv("Palantir", "palantir"),
  lv("Spotify", "spotify"),
  lv("Zoox", "zoox"),

  // Ashby (verified)
  ab("OpenAI", "openai"),
  ab("Notion", "notion"),
  ab("Ramp", "ramp"),
  ab("Linear", "linear"),
  ab("Perplexity", "perplexity"),
  ab("Replit", "replit"),
  ab("Supabase", "supabase"),
  ab("Cohere", "cohere"),
  ab("Plaid", "plaid"),
  ab("Snowflake", "snowflake"),
  ab("1Password", "1password"),
  ab("Wealthsimple", "wealthsimple"),
  ab("ElevenLabs", "elevenlabs"),
  ab("KOHO", "koho"),

  // Workday
  wd("Salesforce", "salesforce", "wd12", "External_Career_Site", true),
  wd("Capital One", "capitalone", "wd12", "Capital_One", true),
  wd("Zillow", "zillow", "wd5", "Zillow_Group_External", true),
  wd("NVIDIA", "nvidia", "wd5", "NVIDIAExternalCareerSite", true),
  wd("Adobe", "adobe", "wd5", "external_experienced"),
  wd("Intel", "intel", "wd1", "External"),
  wd("Snap", "snapchat", "wd1", "snap"),
  wd("PayPal", "paypal", "wd1", "jobs"),
  wd("Cisco", "cisco", "wd5", "Cisco_Careers"),
  wd("Autodesk", "autodesk", "wd1", "Ext"),
  custom("AMD", "https://careers.amd.com/careers-home/jobs"),
  wd("Qualcomm", "qualcomm", "wd5", "External"),
  wd("CrowdStrike", "crowdstrike", "wd5", "crowdstrikecareers"),
  wd("Walmart", "walmart", "wd5", "WalmartExternal"),
  wd("Disney", "disney", "wd5", "disneycareer", true),
  wd("RBC", "rbc", "wd3", "RBCGLOBAL1"),
  wd("TD Bank", "td", "wd3", "TD_Bank_Careers"),
  wd("BMO", "bmo", "wd3", "External"),
];
