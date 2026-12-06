/**
 * Career catalog: majors → career tracks → companies.
 * Pure data (no server imports) so the UI can use it directly.
 *
 * Companies with a Greenhouse/Lever/Ashby/Workday board are auto-discovered and auto-applied.
 * "Own site" companies (most banks, consulting, luxury brands…) are discovered through the
 * SimplifyJobs lists or the Adzuna aggregator, and applications go to your "Needs you" queue.
 */
import { COMPANY_SEED, type CompanySeed } from "./companySeed";

const gh = (name: string, board: string, aliases?: string[]): CompanySeed => ({ name, ats: "greenhouse", board, aliases, verified: true });
const lv = (name: string, board: string): CompanySeed => ({ name, ats: "lever", board, verified: true });
const ab = (name: string, board: string): CompanySeed => ({ name, ats: "ashby", board, verified: true });
const own = (name: string, careersUrl: string, aliases?: string[]): CompanySeed => ({ name, ats: "custom", careersUrl, aliases, verified: true });

/** Companies beyond the default seed (board tokens verified against the live public APIs). */
const EXTRA: CompanySeed[] = [
  // Tech, AI, hardware
  ab("Runway", "runway"),
  ab("Harvey", "harvey"),
  ab("Sierra", "sierra"),
  ab("Modal", "modal"),
  gh("CoreWeave", "coreweave"),
  ab("Lambda", "lambda"),
  gh("Tenstorrent", "tenstorrent"),
  gh("Figure AI", "figureai", ["Figure"]),
  gh("Agility Robotics", "agilityrobotics"),
  ab("Skydio", "skydio"),
  lv("Waabi", "waabi"),
  gh("Anduril", "andurilindustries", ["Anduril Industries"]),
  gh("Lucid Motors", "lucidmotors", ["Lucid"]),
  gh("Rocket Lab", "rocketlab"),
  gh("Relativity Space", "relativity"),
  gh("Zipline", "flyzipline"),
  gh("Archer Aviation", "archer56", ["Archer"]),
  gh("Nuro", "nuro"),
  // Fintech & trading
  gh("Akuna Capital", "akunacapital"),
  gh("Hudson River Trading", "wehrtyou", ["HRT"]),
  gh("DRW", "drweng"),
  gh("Carta", "carta"),
  ab("Nubank", "nubank", ),
  gh("Betterment", "betterment"),
  lv("Wealthfront", "wealthfront"),
  ab("NerdWallet", "nerdwallet"),
  gh("Gemini", "gemini"),
  own("Citadel", "https://www.citadel.com/careers/", ["Citadel Securities"]),
  own("Two Sigma", "https://careers.twosigma.com/"),
  own("Optiver", "https://optiver.com/working-at-optiver/career-opportunities/"),
  own("Susquehanna (SIG)", "https://careers.sig.com/", ["SIG", "Susquehanna International Group"]),
  // SaaS / startups
  ab("Vanta", "vanta"),
  ab("Webflow", "webflow"),
  ab("ClickUp", "clickup"),
  ab("Miro", "miro"),
  ab("Amplitude", "amplitude"),
  gh("Mixpanel", "mixpanel"),
  gh("Intercom", "intercom"),
  gh("PagerDuty", "pagerduty"),
  gh("Sigma Computing", "sigmacomputing"),
  gh("Gong", "gongio"),
  gh("HubSpot", "hubspotjobs"),
  gh("Klaviyo", "klaviyo"),
  gh("Braze", "braze"),
  gh("Attentive", "attentive"),
  gh("Airtable", "airtable"),
  gh("Asana", "asana"),
  gh("Faire", "faire"),
  gh("Lyft", "lyft"),
  // Health & bio
  gh("Recursion", "recursionpharmaceuticals", ["Recursion Pharmaceuticals"]),
  gh("Flatiron Health", "flatironhealth"),
  ab("Benchling", "benchling"),
  own("Moderna", "https://modernatx.com/careers"),
  own("Genentech", "https://careers.gene.com/", ["Roche"]),
  own("Pfizer", "https://www.pfizer.com/about/careers"),
  own("Johnson & Johnson", "https://www.careers.jnj.com/", ["J&J", "Janssen"]),
  own("Illumina", "https://www.illumina.com/company/careers.html"),
  own("AbbVie", "https://careers.abbvie.com/"),
  // Consumer & retail
  gh("Glossier", "glossier"),
  gh("Everlane", "everlane"),
  gh("Sweetgreen", "sweetgreen"),
  gh("Peloton", "peloton"),
  gh("HelloFresh", "hellofresh"),
  gh("StockX", "stockx"),
  gh("SeatGeek", "seatgeek"),
  lv("Farfetch", "farfetch"),
  own("Nike", "https://careers.nike.com/"),
  own("Lululemon", "https://careers.lululemon.com/"),
  own("Aritzia", "https://careers.aritzia.com/"),
  own("Sephora", "https://jobs.sephora.com/"),
  own("L'Oréal", "https://careers.loreal.com/", ["L'Oreal", "LOreal"]),
  own("Procter & Gamble", "https://www.pgcareers.com/", ["P&G"]),
  own("Unilever", "https://careers.unilever.com/"),
  own("PepsiCo", "https://www.pepsicojobs.com/"),
  own("Coca-Cola", "https://careers.coca-colacompany.com/", ["The Coca-Cola Company"]),
  // Luxury
  own("LVMH", "https://www.lvmh.com/join-us", ["LVMH Moët Hennessy Louis Vuitton"]),
  own("Louis Vuitton", "https://jobs.louisvuitton.com/"),
  own("Dior", "https://www.dior.com/en_us/careers", ["Christian Dior"]),
  own("Hermès", "https://www.hermes.com/us/en/content/careers/", ["Hermes"]),
  own("Chanel", "https://careers.chanel.com/"),
  own("Gucci", "https://www.gucci.com/us/en/st/careers", ["Kering"]),
  own("Cartier", "https://www.cartier.com/en-us/careers", ["Richemont"]),
  own("Tiffany & Co.", "https://careers.tiffany.com/", ["Tiffany", "Tiffany and Co"]),
  own("Burberry", "https://burberrycareers.com/"),
  own("Prada", "https://www.pradagroup.com/en/careers.html", ["Prada Group"]),
  own("Ralph Lauren", "https://careers.ralphlauren.com/"),
  own("Rolex", "https://www.rolex.org/careers"),
  own("Saks Fifth Avenue", "https://careers.saksfifthavenue.com/", ["Saks"]),
  own("Holt Renfrew", "https://www.holtrenfrew.com/en/careers"),
  own("Neiman Marcus", "https://careers.neimanmarcusgroup.com/"),
  // Banking & finance
  own("Goldman Sachs", "https://www.goldmansachs.com/careers/"),
  own("Morgan Stanley", "https://www.morganstanley.com/careers"),
  own("JPMorgan Chase", "https://careers.jpmorgan.com/", ["JPMorgan", "J.P. Morgan", "Chase"]),
  own("Bank of America", "https://careers.bankofamerica.com/", ["BofA"]),
  own("Citi", "https://jobs.citi.com/", ["Citigroup", "Citibank"]),
  own("BlackRock", "https://careers.blackrock.com/"),
  own("Fidelity Investments", "https://jobs.fidelity.com/", ["Fidelity"]),
  own("Brookfield", "https://www.brookfield.com/careers"),
  own("Scotiabank", "https://jobs.scotiabank.com/"),
  own("CIBC", "https://jobs.cibc.com/"),
  own("National Bank of Canada", "https://jobs.bnc.ca/", ["National Bank"]),
  own("Manulife", "https://careers.manulife.com/", ["John Hancock"]),
  own("Sun Life", "https://www.sunlife.com/en/careers/"),
  // Consulting & accounting
  own("McKinsey & Company", "https://www.mckinsey.com/careers", ["McKinsey"]),
  own("Boston Consulting Group", "https://careers.bcg.com/", ["BCG"]),
  own("Bain & Company", "https://www.bain.com/careers/", ["Bain"]),
  own("Oliver Wyman", "https://www.oliverwyman.com/careers.html"),
  own("Accenture", "https://www.accenture.com/us-en/careers"),
  own("Deloitte", "https://www2.deloitte.com/us/en/careers.html"),
  own("PwC", "https://www.pwc.com/us/en/careers.html", ["PricewaterhouseCoopers"]),
  own("EY", "https://www.ey.com/en_us/careers", ["Ernst & Young"]),
  own("KPMG", "https://kpmg.com/us/en/careers.html"),
  own("Grant Thornton", "https://www.grantthornton.com/careers"),
  own("BDO", "https://www.bdo.com/careers"),
  own("MNP", "https://www.mnp.ca/en/careers"),
  // Aerospace, defense, automotive
  own("Blue Origin", "https://www.blueorigin.com/careers"),
  own("Boeing", "https://jobs.boeing.com/"),
  own("Lockheed Martin", "https://www.lockheedmartinjobs.com/"),
  own("Northrop Grumman", "https://www.northropgrumman.com/careers"),
  own("RTX", "https://careers.rtx.com/", ["Raytheon", "Pratt & Whitney", "Collins Aerospace"]),
  own("Bombardier", "https://careers.bombardier.com/"),
  own("CAE", "https://www.cae.com/careers/"),
  own("MDA Space", "https://mda.space/careers", ["MDA"]),
  own("Joby Aviation", "https://www.jobyaviation.com/careers/", ["Joby"]),
  own("Rivian", "https://rivian.com/careers"),
  own("General Motors", "https://search-careers.gm.com/", ["GM"]),
  own("Ford", "https://corporate.ford.com/careers.html", ["Ford Motor Company"]),
  own("Boston Dynamics", "https://bostondynamics.com/careers/"),
  // Hardware & semiconductors (own sites)
  own("Broadcom", "https://www.broadcom.com/company/careers"),
  own("Marvell", "https://www.marvell.com/company/careers.html"),
  own("Texas Instruments", "https://careers.ti.com/", ["TI"]),
  own("Micron", "https://careers.micron.com/", ["Micron Technology"]),
  own("Applied Materials", "https://www.appliedmaterials.com/us/en/careers.html"),
  own("Arm", "https://careers.arm.com/"),
  // Gaming & media
  own("Electronic Arts", "https://www.ea.com/careers", ["EA"]),
  own("Ubisoft", "https://www.ubisoft.com/en-us/company/careers"),
  own("Activision Blizzard", "https://careers.activisionblizzard.com/", ["Blizzard", "Activision"]),
  own("Disney", "https://jobs.disneycareers.com/", ["The Walt Disney Company"]),
  // Design & marketing agencies
  own("IDEO", "https://www.ideo.com/careers"),
  own("Pentagram", "https://www.pentagram.com/about"),
  own("frog", "https://www.frog.co/careers", ["frog design"]),
  own("Ogilvy", "https://www.ogilvy.com/careers"),
  own("WPP", "https://www.wpp.com/careers"),
  own("Publicis", "https://careers.publicisgroupe.com/", ["Publicis Groupe"]),
  own("Omnicom", "https://www.omnicomgroup.com/careers/"),
  own("Edelman", "https://www.edelman.com/careers"),
  own("Canva", "https://www.lifeatcanva.com/en/jobs/"),
  own("Rippling", "https://www.rippling.com/careers"),
];

export const CATALOG: CompanySeed[] = (() => {
  const byName = new Map<string, CompanySeed>();
  for (const c of [...COMPANY_SEED, ...EXTRA]) if (!byName.has(c.name)) byName.set(c.name, c);
  return [...byName.values()];
})();

export const catalogCompany = (name: string) => CATALOG.find((c) => c.name === name);

// ---------------- majors & tracks ----------------

export type Track = { id: string; label: string; description: string; companies: string[]; everything?: boolean };
export type Major = {
  id: string;
  label: string;
  emoji: string;
  roleKeywords: string[];
  excludeKeywords: string[];
  tracks: Track[];
};

const SENIOR = ["senior", "sr.", "sr", "staff", "principal", "manager", "director", "lead", "head of", "vp", "ii", "iii", "iv", "phd"];

const BIG_TECH = ["Google", "Meta", "Amazon", "Apple", "Microsoft", "Netflix", "NVIDIA", "Salesforce", "Adobe", "Uber", "Airbnb", "Stripe", "LinkedIn", "Shopify", "Snap", "Pinterest", "Spotify", "Databricks", "Snowflake", "Intuit", "Atlassian", "Oracle", "IBM", "Cisco", "PayPal", "Tesla"];
const AI_LABS = ["OpenAI", "Anthropic", "Cohere", "Scale AI", "Perplexity", "Runway", "ElevenLabs", "CoreWeave", "Lambda", "Databricks", "NVIDIA", "Tenstorrent", "Waabi", "Figure AI", "Harvey", "Sierra", "Modal", "Replit"].filter(Boolean);
const FINTECH_TRADING = ["Stripe", "Robinhood", "Coinbase", "Ramp", "Brex", "Plaid", "Affirm", "Chime", "Wealthsimple", "Mercury", "Carta", "Nubank", "Betterment", "Wealthfront", "SoFi", "Block", "Capital One", "Jane Street", "Jump Trading", "IMC Trading", "Point72", "Akuna Capital", "Hudson River Trading", "DRW", "Citadel", "Two Sigma", "Optiver", "Susquehanna (SIG)"];
const STARTUPS = ["Notion", "Linear", "Figma", "Vercel", "Supabase", "Replit", "Webflow", "ClickUp", "Vanta", "Sigma Computing", "Mixpanel", "Amplitude", "Intercom", "PagerDuty", "Discord", "Reddit", "Duolingo", "Instacart", "DoorDash", "Lyft", "Airtable", "Asana", "1Password", "KOHO", "Faire", "Verkada", "Samsara", "Cloudflare", "Datadog", "MongoDB", "Dropbox", "Twilio", "Okta", "GitLab", "Elastic"];
const GAMING = ["Roblox", "Epic Games", "Riot Games", "Twitch", "Electronic Arts", "Ubisoft", "Activision Blizzard", "Disney"];
const CANADA_TECH = ["Shopify", "Wealthsimple", "KOHO", "Cohere", "1Password", "Waabi", "Tenstorrent", "RBC", "TD Bank", "BMO", "Scotiabank", "CIBC", "National Bank of Canada", "Amazon", "Google", "Microsoft", "Meta", "NVIDIA", "Databricks"];
const SEMIS = ["NVIDIA", "AMD", "Intel", "Qualcomm", "Apple", "Tenstorrent", "Broadcom", "Marvell", "Texas Instruments", "Micron", "Applied Materials", "Arm", "Cisco", "Tesla"];
const DEVICES = ["Apple", "Tesla", "Lucid Motors", "Rivian", "SpaceX", "Anduril", "Skydio", "Figure AI", "Agility Robotics", "Zipline", "Verkada", "Samsara", "Waymo", "Zoox", "Nuro"];
const AEROSPACE = ["SpaceX", "Rocket Lab", "Relativity Space", "Anduril", "Archer Aviation", "Joby Aviation", "Zipline", "Blue Origin", "Boeing", "Lockheed Martin", "Northrop Grumman", "RTX", "Bombardier", "CAE", "MDA Space"];
const AUTO = ["Tesla", "Lucid Motors", "Rivian", "Waymo", "Zoox", "Nuro", "General Motors", "Ford"];
const ROBOTICS = ["Figure AI", "Agility Robotics", "Skydio", "Anduril", "Zipline", "Nuro", "Boston Dynamics", "Waabi", "Tesla"];
const BANKS = ["Goldman Sachs", "Morgan Stanley", "JPMorgan Chase", "Bank of America", "Citi", "Capital One", "RBC", "TD Bank", "BMO", "Scotiabank", "CIBC", "National Bank of Canada"];
const ASSET_MGMT = ["BlackRock", "Fidelity Investments", "Brookfield", "Point72", "Citadel", "Two Sigma", "Jane Street", "Akuna Capital", "DRW", "Manulife", "Sun Life"];
const CONSULTING = ["McKinsey & Company", "Boston Consulting Group", "Bain & Company", "Oliver Wyman", "Accenture", "Deloitte", "PwC", "EY", "KPMG"];
const TECH_BIZ = ["Stripe", "Ramp", "Brex", "Google", "Amazon", "Microsoft", "Uber", "Airbnb", "DoorDash", "Instacart", "Coinbase", "Shopify", "Salesforce"];
const BIG4 = ["Deloitte", "PwC", "EY", "KPMG", "Grant Thornton", "BDO", "MNP"];
const CONSUMER = ["Glossier", "Everlane", "Sweetgreen", "Peloton", "HelloFresh", "StockX", "SeatGeek", "Nike", "Lululemon", "Aritzia", "Sephora", "L'Oréal", "Procter & Gamble", "Unilever", "PepsiCo", "Coca-Cola"];
const TECH_MARKETING = ["HubSpot", "Klaviyo", "Braze", "Attentive", "Duolingo", "Spotify", "Airbnb", "Pinterest", "Reddit", "Squarespace", "Canva", "Notion", "Figma", "Webflow", "Intercom"];
const AGENCIES = ["Ogilvy", "WPP", "Publicis", "Omnicom", "Edelman"];
const LUXURY = ["LVMH", "Louis Vuitton", "Dior", "Hermès", "Chanel", "Gucci", "Cartier", "Tiffany & Co.", "Burberry", "Prada", "Ralph Lauren", "Rolex", "Saks Fifth Avenue", "Holt Renfrew", "Neiman Marcus", "Farfetch"];
const TECH_SALES = ["Salesforce", "Oracle", "HubSpot", "Datadog", "Snowflake", "MongoDB", "Okta", "Twilio", "Gong", "Samsara", "Toast", "Vanta", "Intercom", "ClickUp", "Klaviyo", "Braze", "Cloudflare", "Rippling", "Google", "Microsoft", "Amazon", "Elastic", "GitLab"];
const RETAIL = ["Nike", "Lululemon", "Aritzia", "Sephora", "Apple", "Peloton", "Glossier", "Everlane", "StockX"];
const DESIGN_LED = ["Figma", "Notion", "Linear", "Webflow", "Airbnb", "Pinterest", "Duolingo", "Spotify", "Miro", "ClickUp", "Intercom", "Vercel", "Canva", "Stripe", "Ramp"];
const DESIGN_AGENCIES = ["IDEO", "Pentagram", "frog"];
const BIOTECH = ["Recursion", "Flatiron Health", "Benchling", "Moderna", "Genentech", "Pfizer", "Johnson & Johnson", "Illumina", "AbbVie"];

const everything = (desc: string): Track => ({ id: "everything", label: "Everything", description: desc, companies: [], everything: true });

export const MAJORS: Major[] = [
  {
    id: "cs",
    label: "Computer Science / Software Engineering",
    emoji: "💻",
    roleKeywords: ["software engineer", "software developer", "software development engineer", "swe", "backend", "back end", "frontend", "front end", "full stack", "fullstack", "mobile engineer", "platform engineer", "infrastructure engineer", "machine learning engineer", "site reliability", "developer"],
    excludeKeywords: SENIOR,
    tracks: [
      { id: "big_tech", label: "Big Tech", description: "FAANG and the largest tech companies", companies: BIG_TECH },
      { id: "ai", label: "AI & ML", description: "AI labs, model and compute companies", companies: AI_LABS },
      { id: "fintech", label: "Fintech & trading", description: "Payments, banking apps and quant firms", companies: FINTECH_TRADING },
      { id: "startups", label: "Startups & scale-ups", description: "Fast-growing product companies", companies: STARTUPS },
      { id: "gaming", label: "Gaming", description: "Game studios and platforms", companies: GAMING },
      { id: "canada", label: "Canada tech", description: "Strong engineering hiring in Canada", companies: CANADA_TECH },
      everything("Any company with a matching software role"),
    ],
  },
  {
    id: "ece",
    label: "Computer / Electrical Engineering",
    emoji: "🔌",
    roleKeywords: ["hardware engineer", "electrical engineer", "asic", "fpga", "firmware", "embedded", "silicon", "chip", "verification engineer", "design verification", "analog", "digital design", "rf engineer", "power electronics", "physical design", "systems engineer", "software engineer"],
    excludeKeywords: SENIOR,
    tracks: [
      { id: "semis", label: "Semiconductors", description: "Chip design, verification and silicon", companies: SEMIS },
      { id: "devices", label: "Hardware & devices", description: "EVs, drones, robots, consumer hardware", companies: DEVICES },
      { id: "big_tech", label: "Big Tech", description: "Hardware and systems teams at big tech", companies: BIG_TECH },
      everything("Any company with a matching hardware or embedded role"),
    ],
  },
  {
    id: "data",
    label: "Data Science / Statistics / Analytics",
    emoji: "📊",
    roleKeywords: ["data scientist", "data science", "data analyst", "data engineer", "machine learning", "analytics", "business intelligence", "quantitative analyst", "quantitative researcher", "research scientist", "statistician", "decision scientist"],
    excludeKeywords: SENIOR,
    tracks: [
      { id: "big_tech", label: "Big Tech", description: "Data and ML teams at large tech companies", companies: BIG_TECH },
      { id: "ai", label: "AI & ML", description: "AI labs and ML infrastructure", companies: AI_LABS },
      { id: "fintech", label: "Fintech & quant", description: "Quant research, risk and fintech analytics", companies: FINTECH_TRADING },
      { id: "startups", label: "Startups & scale-ups", description: "Analytics at product companies", companies: STARTUPS },
      everything("Any company with a matching data role"),
    ],
  },
  {
    id: "mech",
    label: "Mechanical / Aerospace / Industrial Engineering",
    emoji: "🚀",
    roleKeywords: ["mechanical engineer", "aerospace engineer", "manufacturing engineer", "design engineer", "propulsion", "structures engineer", "test engineer", "robotics engineer", "hardware engineer", "industrial engineer", "quality engineer", "process engineer", "mechatronics"],
    excludeKeywords: SENIOR,
    tracks: [
      { id: "aerospace", label: "Aerospace & space", description: "Rockets, aircraft, defense", companies: AEROSPACE },
      { id: "auto", label: "EV & automotive", description: "Electric vehicles and self-driving", companies: AUTO },
      { id: "robotics", label: "Robotics", description: "Humanoids, drones, autonomy", companies: ROBOTICS },
      everything("Any company with a matching engineering role"),
    ],
  },
  {
    id: "finance",
    label: "Business / Finance / Economics",
    emoji: "📈",
    roleKeywords: ["analyst", "investment banking", "financial analyst", "finance", "private equity", "equity research", "sales and trading", "sales & trading", "asset management", "wealth management", "strategy", "business analyst", "operations", "consultant", "associate", "risk"],
    excludeKeywords: SENIOR,
    tracks: [
      { id: "banking", label: "Banking", description: "Investment banks and big banks (US & Canada)", companies: BANKS },
      { id: "asset", label: "Asset management & trading", description: "Buy side, hedge funds, prop trading", companies: ASSET_MGMT },
      { id: "consulting", label: "Consulting", description: "MBB, Big 4 advisory, Accenture", companies: CONSULTING },
      { id: "tech_biz", label: "Tech (biz ops, strategy, finance)", description: "Business roles at tech companies", companies: TECH_BIZ },
      everything("Any company with a matching business or finance role"),
    ],
  },
  {
    id: "accounting",
    label: "Accounting",
    emoji: "🧾",
    roleKeywords: ["accountant", "accounting", "audit", "tax", "assurance", "controller", "financial reporting", "staff accountant", "advisory"],
    excludeKeywords: SENIOR,
    tracks: [
      { id: "big4", label: "Big 4 & public accounting", description: "Audit, tax and advisory firms", companies: BIG4 },
      { id: "corporate", label: "Corporate accounting", description: "In-house finance teams at large companies", companies: [...BANKS.slice(0, 6), "Amazon", "Google", "Microsoft", "Shopify", "Apple"] },
      everything("Any company with a matching accounting role"),
    ],
  },
  {
    id: "marketing",
    label: "Marketing / Communications",
    emoji: "📣",
    roleKeywords: ["marketing", "brand", "growth", "content", "social media", "communications", "product marketing", "digital marketing", "marketing coordinator", "community", "public relations", "pr "],
    excludeKeywords: SENIOR,
    tracks: [
      { id: "consumer", label: "Consumer brands", description: "Beauty, food, apparel, CPG", companies: CONSUMER },
      { id: "tech_marketing", label: "Tech marketing", description: "Growth and brand at tech companies", companies: TECH_MARKETING },
      { id: "luxury", label: "Luxury", description: "Luxury houses and department stores", companies: LUXURY },
      { id: "agencies", label: "Agencies", description: "Advertising and PR agencies", companies: AGENCIES },
      everything("Any company with a matching marketing role"),
    ],
  },
  {
    id: "sales",
    label: "Sales",
    emoji: "🤝",
    roleKeywords: ["sales", "account executive", "sales development", "business development", "account manager", "sales associate", "client advisor", "client advisor", "customer success", "sales representative", "brand ambassador", "client services"],
    excludeKeywords: SENIOR,
    tracks: [
      { id: "luxury", label: "Luxury sales", description: "Client advisors at luxury houses", companies: LUXURY },
      { id: "tech_sales", label: "Tech sales", description: "SDR / BDR / AE roles at software companies", companies: TECH_SALES },
      { id: "retail", label: "Consumer & retail", description: "Retail and brand sales", companies: RETAIL },
      everything("Any company with a matching sales role"),
    ],
  },
  {
    id: "design",
    label: "Design (UX / Product / Graphic)",
    emoji: "🎨",
    roleKeywords: ["product designer", "ux designer", "ui designer", "ux/ui", "ui/ux", "ux researcher", "user researcher", "visual designer", "graphic designer", "interaction designer", "brand designer", "designer"],
    excludeKeywords: SENIOR,
    tracks: [
      { id: "big_tech", label: "Big Tech", description: "Design teams at the largest tech companies", companies: BIG_TECH },
      { id: "design_led", label: "Design-led companies", description: "Companies known for their product design", companies: DESIGN_LED },
      { id: "agencies", label: "Design agencies", description: "Studios and consultancies", companies: [...DESIGN_AGENCIES, ...AGENCIES] },
      everything("Any company with a matching design role"),
    ],
  },
  {
    id: "life_sciences",
    label: "Biology / Health / Life Sciences",
    emoji: "🧬",
    roleKeywords: ["research associate", "research assistant", "lab", "laboratory", "scientist", "clinical", "biology", "bioinformatics", "regulatory", "quality", "chemist", "biotech"],
    excludeKeywords: SENIOR,
    tracks: [
      { id: "biotech", label: "Biotech & pharma", description: "Drug discovery, pharma, health tech", companies: BIOTECH },
      everything("Any company with a matching life-sciences role"),
    ],
  },
  {
    id: "other",
    label: "Something else",
    emoji: "✨",
    roleKeywords: [],
    excludeKeywords: SENIOR,
    tracks: [everything("Any company with a role matching your keywords")],
  },
];

export const majorById = (id: string) => MAJORS.find((m) => m.id === id);

/** Companies for a set of tracks (deduped, in catalog order). */
export function companiesForTracks(major: Major, trackIds: string[]): string[] {
  const names = new Set<string>();
  for (const t of major.tracks) if (trackIds.includes(t.id)) t.companies.forEach((c) => names.add(c));
  return CATALOG.map((c) => c.name).filter((n) => names.has(n));
}
