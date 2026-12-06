# Applyer

Finds jobs, tailors your resume and cover letter for each one, and applies for you. Runs locally on your computer.

## What it does

- **Finds jobs** at the companies you pick (Greenhouse, Lever, Ashby and Workday job boards), from the daily SimplifyJobs internship / new-grad lists, and optionally from Adzuna for non-tech fields.
- **Onboarding by major**: pick your major (CS, ECE, data, mechanical/aerospace, finance, accounting, marketing, sales, design, life sciences, or your own), the levels you want, and tracks like *Big Tech*, *AI*, *Luxury sales* or *Everything*. You get a company list you can edit at any time.
- **Tailors your resume** for every job: picks your most relevant experiences and projects from your bank and rewrites bullets to match the job. Company names, job titles, project names and dates never change. Three modes: select only, select + rewrite, or aggressive (swaps technologies, adds skills).
- **Checks the ATS score** of the actual PDF (keyword coverage + parseability) and re-tailors until it hits your target.
- **Tailors your cover letter** (optional): adapts your own base letter to each job, lightly or fully, or writes one from scratch.
- **Applies automatically** with Playwright: fills every field from your profile, your answer bank, or AI for custom questions. Uploads the resume and cover letter. Saves a screenshot.
- **Asks first when you want it to**: with auto-apply off, it emails you the tailored resume and waits for you to approve, skip, or edit it.
- **Respects limits**: companies like Google (3 applications per 30 days) wait for your confirmation and show how many you have left.
- **Falls back to you** when a site shows a CAPTCHA, needs an email code, or has no auto-apply adapter. You get a notification with the link and your tailored resume.
- **Rates your resume** with recruiter-style scores, an estimated ranking, and fixes you can apply in one click.
- **Builds a resume from scratch** in Jake's Resume format (PDF + Overleaf `.tex`) if you don't have one.
- **Tracks everything**: every application with the exact resume, answers and screenshot.

## Setup

Requirements: Node.js 22.5+ and Windows, macOS or Linux.

```bash
npm install
npx playwright install chromium
npm run dev
```

Open http://localhost:3000. `npm run dev` starts the web UI and the background worker together.

Then, in the app:

1. **Onboarding**: major, levels, tracks, companies.
2. **Settings → AI provider**: paste a free Google Gemini key from https://aistudio.google.com/apikey. Groq, OpenRouter, DeepSeek, Ollama, OpenAI and Anthropic also work.
3. **Profile**: contact details, work authorization, EEO answers, and a password for sites that need an account (Workday).
4. **Resume**: import yours (PDF, DOCX, LaTeX, text) or build one. Add extra projects and experiences to the bank.
5. Leave **dry run** on for the first few runs: forms get filled and screenshotted but not submitted. Check them in Applications, then turn dry run off.
6. Optional: **Gmail notifications** using an app password (Google Account → Security → 2-Step Verification → App passwords).

## Notes

- All data (database, resumes, screenshots, browser profile with logins) lives in `./data`, which is git-ignored.
- Auto-apply works on Greenhouse, Lever and Ashby forms. Workday is experimental. Google, Meta, Amazon, Apple and Microsoft have their own portals: their jobs are found, tailored and sent to *Needs you* for now.
- Automated applying may break a site's terms of service, and LinkedIn/Indeed-style sites ban accounts for it. Keep the daily limit reasonable.
- The resume ranking against other applicants is an AI estimate; Applyer has no access to other people's resumes.

## Dev scripts

- `npm run typecheck`, `npm run lint`
- `npx tsx worker/dev/smoke-scan.ts [url]`: read-only scan of real application forms (prints detected fields, never fills).
- `npx tsx worker/dev/smoke-discover.ts`: job discovery + matching.
- `npx tsx worker/dev/check-catalog.ts`: validates the majors/tracks catalog.

Writing rules for AI-generated text come from [no-ai-slop](https://github.com/petergyang/no-ai-slop) (MIT), vendored in `.claude/skills/no-ai-slop`.
