# Applyer

**Your job search on autopilot.** Applyer finds jobs at the companies you choose, tailors your resume (and cover letter) for each one, and fills out the applications for you, on a schedule, even while your computer is off.

It's a website that works on phones and computers, and it can be hosted entirely on free tiers.

---

## What it does

| | |
|---|---|
| **Quick setup** | Upload your resume and Applyer fills in your profile, studies and work experience. You then pick your field (CS, engineering, data, finance, sales, design, life sciences…), the level (internship, co-op, new grad), the countries, and a company list you can edit. |
| **Finds jobs** | Company job boards (Greenhouse, Lever, Ashby, Workday), big-tech career sites (Google, Amazon, Meta, Microsoft, Apple), the daily SimplifyJobs internship and new-grad lists, Adzuna (every field), and LinkedIn (through the Chrome extension). |
| **Tailors your resume** | Picks your most relevant experiences and projects for each job and rewords bullets to match it. Company names, titles, project names and dates never change. It re-tailors until the ATS keyword score reaches your target. Three strengths: *pick only*, *pick and reword*, *stretch*. |
| **Resume templates** | Jake's Resume (recommended), Classic, Modern, Compact, Two-column, or upload any resume (PDF, Word, .tex, screenshot) and Applyer recreates its design. You also get a .tex file for Overleaf. |
| **Resume reviewer** | A score, what works, and concrete fixes. Accept them all, tell the AI what to change in your own words, or keep your resume as it is. |
| **No resume yet?** | A builder walks you through it and writes the bullet points with you. |
| **Cover letters** | Optional, tailored the same way. |
| **Applies for you** | Automatically, or *ask me first* (you approve, skip or edit each one). *Practice mode* fills forms without submitting. |
| **Respects limits** | For example Google's 3 applications per 30 days: Applyer asks before using one. |
| **One inbox** | Everything that needs you (approvals, CAPTCHAs, sign-ins) lands in *Needs you*, with an optional email. |
| **Tracks everything** | Every application keeps the exact resume, cover letter and answers it used. |

Applyer doesn't solve CAPTCHAs. When a site needs a human, it stops and asks you.

## How it works

```
 Browser / phone ──▶ Website + API (Next.js on Vercel) ──▶ Postgres (Neon)
                                                              ▲
 GitHub Actions worker (every 3 h, or on "Run now") ──────────┘
   finds jobs → matches → tailors (Gemini) → fills forms (Playwright)

 Chrome extension (optional) ── applies on sites where you're signed in (LinkedIn, big tech)
```

| Piece | Runs on | Cost |
|---|---|---|
| Website and API | Vercel (Hobby) | Free |
| Database (also stores resumes) | Neon | Free (0.5 GB) |
| Background worker (every 30 min, 8 AM–9 PM Eastern) | GitHub Actions | Free and unlimited on public repos |
| AI | A shared pool of free providers (Gemini, Groq, Cerebras, OpenRouter); users can add their own key for any provider, including Claude and OpenAI | Free |
| Sign-in sites | The Chrome extension, in the user's own browser | Free |

## Self-hosting (free, about 20 minutes)

You need accounts on GitHub, [Vercel](https://vercel.com), [Neon](https://neon.tech) and Google. No credit card.

**1. Fork this repo.** Keep the fork public if you want unlimited GitHub Actions minutes; private repos get 2,000 minutes a month.

**2. Database (Neon).** Create a project, click **Connect**, turn on **Connection pooling**, and copy the connection string (its host contains `-pooler`). That's your `DATABASE_URL`. The tables create themselves.

**3. Website (Vercel).** Go to **Add New → Project** and import your fork. Add these environment variables, then click **Deploy**:

| Variable | Value |
|---|---|
| `DATABASE_URL` | from step 2 |
| `AUTH_SECRET` | any long random string |
| `GEMINI_API_KEY`, `GROQ_API_KEY`, `CEREBRAS_API_KEY`, `OPENROUTER_API_KEY` | the **shared AI pool** (each optional, more = more capacity): one free account at [Gemini](https://aistudio.google.com/apikey), [Groq](https://console.groq.com/keys), [Cerebras](https://cloud.cerebras.ai) and [OpenRouter](https://openrouter.ai/keys). When one is rate-limited the next takes over. |

**4. Worker (GitHub Actions).** In your fork, go to **Settings → Secrets and variables → Actions**:
- On the **Secrets** tab, add `DATABASE_URL` and the same AI pool keys.
- On the **Variables** tab, add `APPLYER_URL` = your site's address.

Then open the **Actions** tab and run the *worker* workflow once.

**5. Instant "Run now" (recommended).** Create a fine-grained GitHub token for your fork only, with **Actions: Read and write**. In Vercel, add it as `GITHUB_DISPATCH_TOKEN`, plus `GITHUB_REPO` = `your-name/Applyer`.

**6. Optional extras.** Each one is documented in [`.env.example`](.env.example):
- **Sign in with Google / GitHub / Discord:** set `*_CLIENT_ID` / `*_CLIENT_SECRET`. The redirect URL to register is `https://<your site>/api/auth/callback/<google|github|discord>`, and `https://<your site>/api/auth/providers?setup` shows the exact URLs.
- **Email notifications:** `GMAIL_USER` + `GMAIL_APP_PASSWORD`, in both Vercel and Actions.
- **Adzuna** job search: `ADZUNA_APP_ID` + `ADZUNA_APP_KEY`.

### Many users

- **AI quota:** the shared pool rotates between free providers. If it's ever used up, users are asked to add their own key (Gemini is free; Claude, OpenAI, DeepSeek, Groq and OpenRouter also work, with an estimated cost per 100 applications shown).
- **Job boards are fetched once per run** and shared across users.
- **Parallel workers:** for more parallelism, set the Actions variable `WORKER_SHARDS` to e.g. `[0,1,2,3]` to run 4 workers side by side. Each one serves a quarter of the users.
- **Database size:** old data is cleaned up automatically (see below).

### Data retention

Kept: your profile, your resume, and every application with the resume and cover letter it used.

Removed automatically:

| Data | Removed after |
|---|---|
| Filtered (non-matching) jobs, screenshots, resume previews | 1 day |
| Activity log | 7 days |
| Read notifications | 30 days |

Users can wipe their data (**Settings → Start over**) or delete their account at any time.

## The Chrome extension

On your site, open **Extension** and download it. Then go to `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and connect it with your site address and a token. It applies from your own browser on sites where you're signed in, slowly, with a daily cap for LinkedIn.

## Development

Requires Node.js 22.5+.

```bash
npm install
npx playwright install chromium
cp .env.example .env.local   # add GEMINI_API_KEY; AUTH_SECRET can be anything locally
npm run dev                   # embedded Postgres + website + worker, no database install needed
```

Then open http://localhost:3000.

Checks: `npm run typecheck`, `npm run lint`, `npm run build`.

Code layout and conventions for contributors (and AI agents) are in [`CLAUDE.md`](CLAUDE.md).

## Responsible use

- **Start in practice mode** (on by default) and look over a few filled forms before letting it submit.
- **Terms of service:** automated applying can break some sites' terms, and LinkedIn restricts accounts that apply too quickly. You're responsible for how you use it.
- **"Stretch" tailoring** can list technologies you haven't used. Only send what you can talk about in an interview.
- **AI-written answers** to custom questions are marked so you can review them in your profile.
