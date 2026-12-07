@AGENTS.md

# Applyer: guide for agents

Read this before changing anything. It describes what the product is, how the code fits together, how it's deployed, the decisions the owner already made, and the traps earlier agents hit. Keep it current: when you change architecture, env vars, deploy steps or a decision below, update this file in the same commit.

## 1. What Applyer is

A **website** (no desktop app) that finds jobs and applies to them for the user, with zero input once it's set up.

- **Who it's for:** anyone can sign up. Planned scale: about 100 users on free tiers.
- **This repo is public.** Never commit secrets, real user data, personal details, or the owner's deployment details (site address, account names). Use `<site>` placeholders here; agents working for the owner keep those details in their private memory.
- **Deploys:** pushing to `main` makes Vercel redeploy automatically; the site address stays the same. `<site>` below means the base address only (no `/login`).
- **Costs:** everything must stay free (Vercel Hobby, Neon free Postgres, GitHub Actions, Gemini free tier). Don't add paid services.

### Features (all built)

1. **Onboarding**
   - First-launch step-by-step setup at `/setup`. `settings.setupDone` gates the app; the Shell redirects to `/setup` until it's true.
   - Step order: Welcome → Your AI (required) → **Your resume** (the AI reads it, including hidden PDF link URLs, to pre-fill the next steps) → About you → Your field (major; 26 options) → Your degrees (several) → Work experience (saved as resume-bank `experience` items) → Work authorization → Voluntary questions (EEO: gender, race, veteran/military, disability, LGBTQ+; `EeoEditor`) → What you're looking for → Where to apply → Your companies → Where to look → Resume tailoring (+ cover letters) → Resume look (template) → How to apply → Notifications (only if the site has email) → All set.
   - **Every option on the Settings page appears in setup.** Both use the same components in `src/components/SettingsSections.tsx`; add new settings there so they show up in both places. Setup saves with `forSave()` (leaves out `resumeTemplate`, `coverLetterTailoring`, `llm`, which other components save themselves) so it never writes stale copies.
   - Majors → track ("big tech", "special field", "everything") → a company list per major that the user can edit. Data lives in `src/lib/catalog.ts` (26 majors, about 297 companies). New companies go in `EXTRA` *and* a track list; existing accounts get them once through `ADDED` in `src/lib/weekly.ts` (`addNewCatalogCompanies`, run at the start of each cycle). Prefer Greenhouse/Lever/Ashby boards (fully automatic) and confirm slugs against their public APIs first.
   - Job types (intern / new grad / …) and countries (US, Canada, Remote).
2. **Profile**
   - Everything forms ask for.
   - Work authorization is set **separately per country** (US and Canada each get their own status, sponsorship now/future, relocate and clearance).
3. **Resume**
   - **Import:** PDF, DOCX, .tex or plain text; the AI turns it into a structured "bank".
   - **Builder:** for people with no resume (`/resume/build`).
   - **Templates:** Jake's (recommended), classic, modern, compact, twocol, or the user's own template (uploaded as PDF/Word/etc. and turned into a template by the AI).
   - **LaTeX export.**
4. **Tailoring** per job
   - Modes: select / rewrite / aggressive.
   - **It never changes company or project names**; it only edits and reorders bullets and, optionally, technologies.
   - "Aggressive" technology swaps are allowed on purpose: the owner accepts that risk and puts it on the user.
   - Each tailored resume gets an ATS keyword/parse score.
5. **Resume rater:** rule checks plus AI tips, and a comparison to other applicants. The reviewer gives three choices: accept all changes / tell the AI what to change / keep the current resume.
6. **Cover letter:** optional, with its own tailorer (source plus strength).
7. **Auto-apply** (can be turned off)
   - **Low match:** if the best tailored resume still scores below `tailoring.minAtsScore`, the application goes to `awaiting_review` with the reason in `error` (shown in Needs you → Ready to send: approve to apply anyway, or skip). No cover letter is written for it.
   - **Start fresh** (`search.notBefore`, YYYY-MM-DD, on by default for new accounts in setup): jobs posted (or first seen, if the date is unknown) before that day are filtered out.
   - When it's off, each application waits in `awaiting_review` with approve / skip / modify, plus an email.
   - Practice mode (`apply.dryRun`, **on by default**) fills forms but never submits.
8. **Rate-limited companies:** e.g. Google allows 3 applications per 30 days. The user is notified before applying, with the number remaining.
9. **Weekly summary** (`src/lib/weekly.ts`, `notifications.weeklySummary`, on by default): Monday's first run sends a notification/email with the past week.
   **Shared AI cache** (`system_kv`, cleaned after 30 days): job-description keywords (`kw:` + hash, `extractKeywords`) and dropdown picks (`pick:` + hash, `aiPick`) are reused across users. Never cache anything personal there beyond what's in the key's hash.
9b. **Tracking:** every application is stored with the exact resume (and cover letter) used.
10. **"Needs you":** CAPTCHA, sign-in walls or failures become `manual_required`, and the user gets a notification with the link.
11. **"Downbad" mode:** apply broadly through LinkedIn/Indeed/Adzuna sources.
12. **Chrome extension** (`/extension` page, `extension/`): fills forms in the user's own browser.
   - Gets the queue of `manual_required` applications: sign-in portals, LinkedIn Easy Apply, and **all Workday jobs** (Workday shows headless browsers a Cloudflare "Security Check"; never try to get past it).
   - **Fill this page** (popup): fills any application the user has open, page by page, with the main resume (`/api/extension/file` without `app` renders it), and stops before Submit.
   - **Sign-ins:** on a password page it asks `/api/extension/login?host=` for the saved sign-in (Profile → Job-site sign-ins, `profile.siteLogins`, else email + `accountPassword`), signs in, or creates the account on Workday. At most 2 tries per host per tab.
   - Dropdown matching mirrors `answers.ts` (`bestOption`, `sameName`), and asks the server's AI (`/api/extension/answers` with `pick`) when no option matches.
13. **Sign-in options:** email + password, or Google / GitHub / Discord.
14. **Runs while the user is offline:** GitHub Actions, about every 30 minutes; each user picks their own interval (30 min–6 h) and active hours (default 8 AM–8 PM ET). Three triggers, because GitHub's cron alone skipped runs for 9+ hours (Dec 2026):
   - the cron in `worker.yml` (best effort);
   - a **self-chain**: the `next` job sleeps 25 min after each run (overnight, until ~7 AM ET) and dispatches the next run, unless a newer run exists (newest run carries the chain, so there's only one);
   - a **safety net** in `/api/status`: if no worker heartbeat for 45 min between 8 AM and 9 PM ET, the first page load wakes it (at most every 15 min).

## 2. Owner's decisions (don't re-ask, don't undo)

- The project is a website only and must work well on mobile.
- Free hosting only. **AI: every user brings their own key** (owner's decision, Dec 2026). Setup step "Your AI" (right after Welcome, required, because reading the resume needs it) and Settings → AI offer Gemini (free, recommended), Claude, OpenAI, DeepSeek, Groq, OpenRouter, with step-by-step links and an estimated cost per 100 applications (~30k tokens per application). The shared pool code still exists (`sharedPool()` in `src/lib/llm.ts`: Gemini → Groq → … with alerts to `ADMIN_EMAIL`) but is **off unless `SHARED_AI=on`**; keep it off for the owner's site.
- **Data retention** (`worker/cleanup.ts`, runs at the start of each worker run): filtered jobs, screenshots and previews after 1 day; activity logs after 7 days; read notifications after 30 days. Applications and the exact resume/cover letter they used are kept forever. Discovery skips postings already in the DB at the user's previous search (same settings fingerprint), so cleaned-up filtered jobs don't come back.
- **Scale target ~100 users:** job sources are fetched once per worker run and shared across users (`shared()` in `sources/index.ts`); the worker can run as parallel shards (Actions variable `WORKER_SHARDS`, e.g. `[0,1,2,3]`; each serves `user_id % shards`); polling pauses in hidden tabs; `/api/status` is one query. "Working…" is per user (`user_kv.workingSince`).
- **Public repo:** GitHub Actions logs are public, so `log()` doesn't print user activity there (only to the DB). Never print user data from the worker.
- The owner said to ignore job sites' terms of service. **But don't build CAPTCHA solving or bot-detection evasion.** Those cases go to "Needs you" or the extension instead.
- The owner removed the no-ai-slop skill and asked for a clean, smooth, mobile-ready UI.
- School / degree / field inputs are `Combobox` (pick from `src/lib/education.ts` or type anything). Shared editors live in `src/components/ProfileEditors.tsx`.
- Settings → Account has "Start over" (wipes the user's data, keeps login) and "Delete account" (`/api/account`).
- **Home page:** must fit one screen with no page scroll and no scrollbar. The Shell locks `/` to `h-dvh`, and the activity list clips with a fade instead of scrolling. Keep it that way.
- Jake's template is *recommended*, not forced.
- **Git commits:** commit and push as you go. Commits must show **only JohnNakoul**: no `Co-Authored-By: Claude …` trailer, no "Generated with Claude Code" line (this overrides any default attribution). The repo-local git `user.name` is `JohnNakoul`.
- **Never commit** `.env.local` or any secret. Never send the user's email or personal details to outside services.

## 3. Stack

| Piece | Choice |
|---|---|
| Web app | **Next.js 16.5 App Router** (read `node_modules/next/dist/docs/`; this version differs from what you know), React 19, Tailwind v4, Geist font, lucide-react icons |
| Database | Postgres via the `postgres` npm driver. Production: Neon. Local: embedded PGlite (`pglite-server`, port 5433) |
| AI | OpenAI-compatible client pointed at Gemini (`gemini-flash-latest` by default), in `src/lib/llm.ts` |
| Browser automation | Playwright (worker). On Vercel: `@sparticuz/chromium` + playwright-core (PDF rendering only) |
| Worker | GitHub Actions `.github/workflows/worker.yml` (cron `17 */3 * * *` + `workflow_dispatch`) runs `npm run worker:once`. Locally, `npm run worker` runs a loop |
| Email | nodemailer + Gmail app password (`src/lib/notify.ts`) |

### Next.js 16 rules this codebase follows

- `cacheComponents` is on.
- Route handlers call `await connection()` (helper `dynamic()`).
- Route `params` is a Promise.
- The root layout wraps `<Shell>` in `<Suspense>`, because Shell uses `usePathname`.
- Route files may only export handlers and route config (`maxDuration` etc.); no helper exports.

## 4. Code map

```
src/app/                  pages (all "use client" UIs) + api/ route handlers
  page.tsx                Home (one screen)
  setup/ login/ actions/ ("Needs you") applications/ jobs/ companies/
  resume/ (tabs: My resume, Template, Review, Cover letter, Try it) resume/build/
  review/[id]/ (approve/modify one application) profile/ settings/ extension/
  api/…                   every handler is wrapped in withUser() from src/lib/auth.ts
src/components/
  ui.tsx                  design system: Button, Card, Field, Input, Select, Toggle, Sheet, Badge, StatusBadge…
  Shell.tsx               desktop sidebar / mobile top bar + bottom tabs + "More" sheet; setup redirect; sign out
  hooks.ts                useApi (redirects to /login on 401, optional poll), send, toast, confetti
  WorkAuthEditor.tsx      per-country work authorization cards
  ResumeExtras.tsx, TemplatePicker.tsx
src/lib/
  db.ts                   Postgres access: all/get/run with ? placeholders; runAs/uid (AsyncLocalStorage user context);
                          kvGet/kvSet (user_kv), sysGet/sysSet, saveFile/readFile (bytea), insertMany, schema + SCHEMA_VERSION
  auth.ts                 scrypt passwords, HMAC session cookie "applyer_session", extension tokens "apx_…", createUser, NO_PASSWORD
  oauth.ts                Google/GitHub/Discord code flow; siteOrigin() decides the callback URL
  store.ts                settings/profile/resume-bank load+save, DEFAULT_SETTINGS, server env overrides, migrations
  types.ts                Settings, Profile, ResumeBank, Application, AppStatus…
  pipeline.ts             runCycle: discover → match → createApplications → tailor/resume/cover → processApplication
  dispatch.ts             wakeWorker(): triggers the GitHub Actions workflow (throttled 60s)
  sources/                job discovery: simplify.ts (SimplifyJobs lists), boards.ts (Greenhouse/Lever/Ashby/Workday APIs),
                          portals.ts (Amazon/Google/Apple/Microsoft/Meta), adzuna.ts, index.ts
  apply/                  Playwright engine: scan (SCAN_JS form scanner), answers.ts (profile rules → saved answers → AI),
                          fill, adapters (greenhouse/lever/ashby single page, workday, generic multistep), captcha detection
  resume/                 import, tailor, ats, rate, build, templates (Mustache HTML), customTemplate, render (PDF), fonts
  coverletter.ts, notify.ts, llm.ts, writing.ts, catalog.ts, companySeed.ts, browser.ts, paths.ts
worker/                   core.ts (claims commands with FOR UPDATE SKIP LOCKED), run-once.ts (Actions), index.ts (local loop)
worker/dev/               ad-hoc check scripts (check-oauth, check-workauth, check-templates, check-catalog, smoke-scan, screens, probe-portals)
extension/                MV3 Chrome extension (background.js, content.js, popup.*); lib/scan.js is GENERATED
scripts/build-extension.ts  generates extension/lib/scan.js from the scanner and zips to public/applyer-extension.zip
```

### Data model (multi-user)

- **Tables:** `users`, `user_identities` (OAuth links), `user_kv` (settings/profile/bank as JSON), `system_kv`, `companies` (per user), `jobs` (shared across users), `user_jobs` (per-user status), `applications`, `notifications`, `logs`, `commands` (worker queue), `files` (bytea: resumes, PDFs), `extension_tokens`.
- **Changing the schema:** bump `SCHEMA_VERSION` in `db.ts`.
- **Per-user code:** run it inside `runAs(userId, fn)`. `uid()` reads the current user.

### Application lifecycle

`AppStatus` (in `types.ts`): `awaiting_confirmation` (rate-limited company, asks first) · `awaiting_review` (auto-apply off) · `queued` → `processing` → `applied` | `dry_run` (practice mode) | `ready_manual` | `manual_required` ("Needs you") | `failed` · or `declined` / `skipped`. For sign-in sites, `processApplication` marks the application `manual_required` and stores the cover letter PDF so the extension or the user can finish it.

## 5. Environment variables

All are documented in `.env.example`. Where they're set:

| Where | Variables |
|---|---|
| **Vercel** (Production) | `DATABASE_URL`, `AUTH_SECRET`, `GEMINI_API_KEY`, `GOOGLE_*`, `GITHUB_CLIENT_*`, `DISCORD_*`, `GITHUB_REPO`, `GITHUB_DISPATCH_TOKEN` (+ optional `GMAIL_*`, `ADZUNA_*`, `APPLYER_URL`) |
| **GitHub Actions** → *Secrets* tab → Repository secrets | `DATABASE_URL`, `GEMINI_API_KEY` (+ optional `GMAIL_*`, `ADZUNA_*`). **Not** the Variables tab: the workflow's "Check secrets" step fails loudly if they're missing or on the wrong tab |
| **GitHub Actions** → *Variables* tab | `APPLYER_URL` = `https://<site>` (no `/login`) |
| **Local** `.env.local` (gitignored) | `DATABASE_URL=postgres://postgres:postgres@localhost:5433/postgres`, `AUTH_SECRET` |

### OAuth callback URLs (must match exactly)

- `https://<site>/api/auth/callback/google`
- `https://<site>/api/auth/callback/github`
- `https://<site>/api/auth/callback/discord`

To check what the live site uses, open `https://<site>/api/auth/providers?setup`.

## 6. Running and checking

- **Install and run:** `npm install`, then `npm run dev`. That starts the embedded DB, the web server and the worker together.
- **Checks:** `npm run typecheck`, `npm run lint`. `npm run build` also rebuilds the extension.
- **Dev scripts:** `npx tsx --env-file=.env.local worker/dev/<script>.ts`.
- **Memory:** the owner's machine is low on memory, and long-running dev servers have been killed before. Don't leave background servers running, and don't restart a killed one unless the user asks.
- **Shell:** Windows plus Git Bash. Use scratchpad paths, not `/tmp`, for files Node reads. Bash heredocs have eaten backslashes in regexes before, so use the Write/Edit tools for code containing `\`.

### What has never been verified end-to-end

- Anything that calls Gemini locally (there's no key on the dev machine).
- A real (non-practice) submission.
- The extension in a real Chrome.

Say so honestly if asked.

## 7. Gotchas and their fixes (don't reintroduce)

- **PDF rendering on Vercel** needs `./node_modules/playwright-core/**` in `outputFileTracingIncludes` (it reads `browsers.json` at runtime). Without it, the builder and template thumbnails fail with "Cannot find module …/playwright-core/browsers.json".
- **AI routes** use `maxDuration = 300` (Vercel fluid compute). `chat()` sends Gemini `reasoning_effort: "low"` (falls back without it on a 400) and stops retrying before ~240 s so the user gets a readable error (`friendlyAiError`) instead of a 504.
- **Python heredocs** turn `\b` in normal strings into a backspace character. Use raw strings or the Edit tool for regex code.

- **Scripts run in the page by Playwright** (`page.evaluate`) are kept as **strings** (SCAN_JS etc.). tsx injects `__name` into functions, which breaks them.
- **PGlite** breaks with concurrent connections ("bind message supplies N parameters"). For the embedded DB, keep `--max-connections=1`, pool `max 1` and `idle_timeout 1`.
- **Fonts in PDFs:** `withFonts` must insert after `<head>`. Anything before the doctype triggers quirks mode and wrong page counts. Page measurement uses the max element bottom.
- **Workday:**
  - On HTTP 429, retry once after 15s, then throw `RateLimited` and skip Workday for the rest of the run.
  - Some tenants return 422 (AMD → custom portal).
- **Greenhouse:** has hidden duplicate inputs. The scanner skips `aria-hidden`/`tabindex=-1` low-opacity inputs, and file fields use the question text as the label.
- **Ashby:** checkbox groups are grouped by the smallest container, plus the field's own heading inside its fieldset.
- **Work-authorization country:** decided from the question text ("Canada/Canadian" or "United States/U.S./USA/America"), otherwise from the job's location. Never match a bare "us": it breaks "require us to sponsor". Test with `worker/dev/check-workauth.ts`.
- **OAuth:**
  - `siteOrigin()` uses `APPLYER_URL`, then Vercel's production domain, then the request origin.
  - Vercel preview URLs must never be used for callbacks.
  - The start route redirects to the main origin first, so the state cookie and the callback are on the same host.
- **Profile edit setters:** they receive a structuredClone `(x, v)`. Don't mutate state.
- **Components:** never define them inside render (inputs lose focus). Use render functions.
- **Template thumbnails:** the custom-template thumbnail id is `yours`, because `/custom` is the upload route.
- **Dropdowns (fill.ts):** open the list *before* typing (typing "Decline to self-identify" hides "I don't wish to answer"), scope options to the input's `aria-controls` list (Greenhouse pages also carry ~250 hidden phone-country `role=option`s), then try shorter queries, then the AI (`aiPick`), then "Other". `bestOption` ignores accents/apostrophes, knows degree spellings, and never crosses a negation ("not a veteran" ≠ "protected veteran"). School names use the strict `sameName` (a different school sharing one word is worse than "Other"). Test with `worker/dev/check-dropdowns.ts` (real forms, never submits).
- **Vercel Function Storage (Hobby: 10 GB total, across all kept deployments):** Chromium (`@sparticuz/chromium/bin`, ~66 MB) + playwright-core (~14 MB) are added via `outputFileTracingIncludes` **only** to the routes that draw PDFs/previews (list in `next.config.ts`; use `*` for dynamic segments, not `[id]`). Adding them to `/api/**` once filled the 10 GB in a day. If you add a route that renders, add it to that list, and check `.next/server/app/<route>/route.js.nft.json` after `next build`. `vercel.json` `ignoreCommand` skips deploys when only `worker/`, docs or other non-site files changed.
- **Data transfer:** `withUser` adds an ETag to JSON GET responses and answers `304` with no body when the client's `If-None-Match` matches; `useApi` sends it. Keep polling slow (status 15–30 s, lists 30–60 s) and hidden-tab polling off.
