# Applyer

A website that finds jobs, tailors your resume and cover letter for each one, and applies for you. Works on phones and computers. Free to host.

## What it does

- **Setup in about five minutes**: your details, your major (CS, engineering, data, finance, accounting, marketing, sales, design, life sciences or your own), what you want (internships, new grad), and where (Big Tech, AI, fintech, luxury sales, aerospace, *Everything*…). You get a company list to edit at any time.
- **Finds jobs** from your companies' job boards (Greenhouse, Lever, Ashby, Workday), the big-tech career sites (Google, Amazon, Meta, Microsoft, Apple), the daily SimplifyJobs internship / new-grad lists, Adzuna (every field), and LinkedIn (through the extension).
- **Tailors your resume** for each job: picks your most relevant experiences and projects and rewrites bullets to match. Company names, titles, project names and dates never change. Re-tailors until the ATS score reaches your target.
- **Resume templates**: Jake's Resume (recommended), Classic, Modern, Compact, Two-column, or upload any resume you like (PDF, Word, .tex, screenshot) and Applyer recreates the design.
- **Resume reviewer**: a score, an estimated ranking, what's working, and fixes. Accept them all, tell the AI what to change in your own words, or keep your resume as it is.
- **No resume?** The builder walks you through it and writes the bullets with you.
- **Cover letters** (optional): your own letter adapted to each job, or a new one each time.
- **Applies automatically**, or **asks first** (it emails you the resume and you approve, skip or edit).
- **Respects limits** like Google's 3 applications per 30 days, and asks before using one.
- **One inbox** for everything that needs you: approvals, CAPTCHAs, sign-ins.
- **Chrome extension** for sites that need you to be signed in (LinkedIn Easy Apply, Google, Amazon, Meta, Microsoft, Apple): it applies from your own browser.
- **Tracks everything**: each application with the exact resume, cover letter, answers and a screenshot.

## How it's built

| Piece | Runs on | Cost |
|---|---|---|
| Website + API (Next.js) | Vercel | Free (Hobby) |
| Database (Postgres; also stores resumes and screenshots) | Neon | Free |
| Background worker (finds jobs, tailors, applies with a real browser) | GitHub Actions, every 3 hours and whenever you press Run now | Free (2,000 min/month on private repos) |
| AI | Google Gemini, one shared key | Free tier |
| Applying on sign-in sites | The Chrome extension in your own browser | Free |

## Deploy it (free, about 20 minutes)

You need accounts on GitHub, [Vercel](https://vercel.com), [Neon](https://neon.tech) and Google. No credit card.

### 1. Database (Neon)
1. Create a Neon project (any region close to you).
2. On the project dashboard click **Connect**, turn on **Connection pooling**, and copy the connection string. It looks like `postgres://user:pass@ep-…-pooler.….neon.tech/neondb?sslmode=require`. This is your `DATABASE_URL`.

The tables create themselves on first use.

### 2. Gemini key
1. Open https://aistudio.google.com/apikey and sign in with your Google account.
2. Click **Create API key** (pick the default project if asked).
3. Copy the key (it starts with `AIza`). This is your `GEMINI_API_KEY`. Every account on your site uses it.

### 3. Website (Vercel)
1. In Vercel: **Add New → Project**, import this GitHub repo. Keep the defaults.
2. Under **Environment Variables** add:
   - `DATABASE_URL`: from step 1
   - `GEMINI_API_KEY`: from step 2
   - `AUTH_SECRET`: any long random text (for example from https://www.uuidgenerator.net, two UUIDs joined)
3. Click **Deploy**. Your site is live at `https://<project>.vercel.app`. Create your account there.

### 4. Worker (GitHub Actions)
1. In GitHub: repo **Settings → Secrets and variables → Actions → New repository secret**. Add `DATABASE_URL` and `GEMINI_API_KEY` (same values as above).
2. In the same place, open the **Variables** tab and add `APPLYER_URL` = your Vercel address (used in email links).
3. Check the **Actions** tab: the "worker" workflow runs every 3 hours. Click **Run workflow** once to try it.

### 5. Make "Run now" instant (recommended)
1. GitHub → your avatar → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Repository access: **Only select repositories** → this repo. Permissions: **Actions → Read and write**. Generate and copy it.
3. In Vercel → Project → **Settings → Environment Variables** add `GITHUB_DISPATCH_TOKEN` (the token) and `GITHUB_REPO` (e.g. `your-name/Applyer`), then redeploy.

### 6. Sign in with Google, GitHub or Discord (optional, each one separate)
Each button appears on the login page once its two values are set in Vercel (then redeploy). In every case the **callback / redirect URL** is `https://<your site>/api/auth/callback/<google|github|discord>`.
- **Google**: [Google Cloud Console](https://console.cloud.google.com) → create a project → **APIs & Services → OAuth consent screen** (External, add your email as a test user) → **Credentials → Create credentials → OAuth client ID** → Web application → add the redirect URL. Copy into `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.
- **GitHub**: GitHub → Settings → Developer settings → **OAuth Apps → New OAuth App**. Homepage URL = your site, callback URL as above. Generate a client secret. Copy into `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`.
- **Discord**: [Discord Developer Portal](https://discord.com/developers/applications) → **New Application** → **OAuth2** → add the redirect URL, copy the client ID and reset/copy the secret into `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET`.

Signing in with a provider whose verified email matches an existing account signs you into that account.

### Optional
- **Email notifications**: create a Gmail account for the site, turn on 2-Step Verification, then Google Account → Security → **App passwords** → create one. Add `GMAIL_USER` and `GMAIL_APP_PASSWORD` to both Vercel and GitHub secrets.
- **Adzuna** (job search in every field): free keys at https://developer.adzuna.com. Add `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` to both Vercel and GitHub secrets.

## The Chrome extension

On your site, open **Extension**, download it, and follow the steps: unzip, `chrome://extensions` → Developer mode → **Load unpacked**, then paste your site's address and a token. Sign in to LinkedIn and the big-tech career sites in Chrome as you normally would. Press **Apply to my queue** in the extension whenever you like.

## Run it on your computer (development)

Requires Node.js 22.5+.

```bash
npm install
npx playwright install chromium
cp .env.example .env.local      # add GEMINI_API_KEY; AUTH_SECRET can be anything locally
npm run dev                      # embedded Postgres + website + worker
```

Open http://localhost:3000. No database install needed: `npm run dev` starts an embedded Postgres (stored in `.localdb/`).

Useful scripts: `npm run typecheck`, `npm run lint`, `npm run build:extension`, `npm run worker:once`, and `npx tsx worker/dev/smoke-scan.ts [url]` (read-only scan of a real application form).

## Does it run while I'm offline?

Yes, for most of it. The worker runs on GitHub's servers every 3 hours, so with **Keep going on its own** on (the default), Applyer finds new jobs, tailors your resume and applies while your computer is off. Two things still need you:
- **Sign-in sites** (LinkedIn, Google, Amazon, Meta, Microsoft, Apple) go through the Chrome extension, so Chrome has to be open on your computer. Tick **Keep applying every 3 hours while Chrome is open** in the extension and it works through them on its own.
- **Practice mode** (on at first), **Ask me first** mode, application limits (Google's 3 per 30 days), CAPTCHAs and email codes wait for you in *Needs you*.

## Good to know

- Start in **practice mode** (on by default): forms get filled and screenshotted but not submitted. Turn it off in Settings once a few look right.
- Auto-apply is solid on Greenhouse, Lever and Ashby. Workday and "other sites" are beta: anything unexpected goes to *Needs you* with your tailored resume ready.
- Indeed blocks automated access, so its jobs are apply-yourself (Adzuna lists many of them).
- Automated applying can break a site's terms. LinkedIn restricts accounts that apply too fast; the extension goes slowly and has a daily cap.
- The resume ranking compared with other applicants is the AI's estimate; Applyer doesn't see anyone else's resume.
