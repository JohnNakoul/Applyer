"use client";

import { ArrowLeft, ArrowRight, Check, CheckCircle2, ExternalLink, FileUp, Hammer, Loader2, Plus, Search, Sparkles, X, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { confetti, send, toast, useApi } from "@/components/hooks";
import { Button, Chip, cx, Field, Input, OptionCard, Progress, Select, TagInput, Toggle } from "@/components/ui";
import { EducationEditor, ExperienceEditor } from "@/components/ProfileEditors";
import { WorkAuthEditor, workCountries } from "@/components/WorkAuthEditor";
import { CATALOG, companiesForTracks, MAJORS } from "@/lib/catalog";
import type { ResumeContact } from "@/lib/resume/import";
import type { Profile, ResumeBank, ResumeItem, Settings } from "@/lib/types";

type JobType = Settings["search"]["jobTypes"][number];
type Country = Settings["search"]["countries"][number];
type ResumeChoice = "upload" | "build" | "later";

// The resume comes early so it can fill in the steps after it (contact, studies, experience).
const ALL_STEPS = ["Welcome", "Connect AI", "Your resume", "About you", "Your studies", "Work experience", "What you want", "Where to apply", "Your companies", "Work authorization", "How to apply", "All set"] as const;
const AUTO = new Set(["greenhouse", "lever", "ashby", "workday"]);
const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export default function Setup() {
  const router = useRouter();
  const { data: profileData } = useApi<Profile>("/api/profile");
  const { data: settingsData } = useApi<Settings>("/api/settings");
  const { data: bankData } = useApi<ResumeBank>("/api/resume");
  const [bank, setBank] = useState<ResumeBank | null>(null);
  const [step, setStep] = useState(0);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [majorId, setMajorId] = useState("cs");
  const [customMajor, setCustomMajor] = useState("");
  const [jobTypes, setJobTypes] = useState<JobType[]>(["intern", "new_grad"]);
  const [keywords, setKeywords] = useState<string[]>(MAJORS[0].roleKeywords);
  const [countries, setCountries] = useState<Country[]>(["US", "Canada"]);
  const [tracks, setTracks] = useState<string[]>(["big_tech"]);
  const [companies, setCompanies] = useState<string[] | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [aiOk, setAiOk] = useState(false);
  const [resumeChoice, setResumeChoice] = useState<ResumeChoice>("upload");
  const [resumeDone, setResumeDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Load what already exists (re-running setup keeps your answers).
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (loaded || !profileData || !settingsData || !bankData) return;
    const t = setTimeout(() => {
      setProfile({ ...profileData, education: profileData.education.length ? profileData.education : [{ school: "", degree: "", field: "" }] });
      setBank(bankData);
      setSettings(settingsData);
      if (settingsData.career.onboarded) {
        setMajorId(settingsData.career.major);
        setCustomMajor(settingsData.career.customMajor || "");
        setTracks(settingsData.career.tracks);
        setJobTypes(settingsData.search.jobTypes);
        setKeywords(settingsData.search.roleKeywords);
        setCountries(settingsData.search.countries);
      }
      setAiOk(!!settingsData.llm.apiKey || !!settingsData.llm.managed);
      setLoaded(true);
    }, 0);
    return () => clearTimeout(t);
  }, [profileData, settingsData, bankData, loaded]);

  const major = MAJORS.find((m) => m.id === majorId)!;
  // The AI step only appears when the site doesn't provide a shared key.
  const STEPS = ALL_STEPS.filter((n) => !(n === "Connect AI" && settings?.llm.managed));
  const trackCompanies = useMemo(() => companiesForTracks(major, tracks.includes("everything") ? major.tracks.map((t) => t.id) : tracks), [major, tracks]);
  const chosenCompanies = companies ?? trackCompanies;

  if (!profile || !settings || !bank) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-muted">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );
  }

  const up = (fn: (p: Profile) => void) => {
    const c = structuredClone(profile);
    fn(c);
    setProfile(c);
  };
  const upS = (fn: (s: Settings) => void) => {
    const c = structuredClone(settings);
    fn(c);
    setSettings(c);
  };
  const experiences = bank.items.filter((i) => i.kind === "experience");
  const setExperiences = (list: ResumeItem[]) => setBank({ ...bank, items: [...list, ...bank.items.filter((i) => i.kind !== "experience")] });

  // Fill the profile from what the resume says, without overwriting anything already typed.
  const applyResume = (b: ResumeBank, c: ResumeContact) => {
    setBank(b);
    up((p) => {
      const fill = (cur: string | undefined, v: string | undefined) => (cur && cur.trim() ? cur : v?.trim() || cur || "");
      p.firstName = fill(p.firstName, c.firstName);
      p.lastName = fill(p.lastName, c.lastName);
      p.email = fill(p.email, c.email);
      p.phone = fill(p.phone, c.phone);
      p.address.city = fill(p.address.city, c.city);
      p.address.region = fill(p.address.region, c.region);
      p.address.country = fill(p.address.country, c.country);
      p.links.linkedin = fill(p.links.linkedin, c.linkedin);
      p.links.github = fill(p.links.github, c.github);
      p.links.portfolio = fill(p.links.portfolio, c.portfolio);
      const noEducationYet = !p.education.some((e) => e.school.trim());
      if (noEducationYet && b.education.length) p.education = b.education;
    });
  };

  const canContinue = (() => {
    switch (STEPS[step]) {
      case "About you":
        return !!(profile.firstName.trim() && profile.lastName.trim() && /@/.test(profile.email) && profile.phone.trim());
      case "Your studies":
        return (majorId !== "other" || customMajor.trim().length > 1) && profile.education.some((e) => e.school.trim());
      case "What you want":
        return jobTypes.length > 0 && countries.length > 0 && keywords.length > 0;
      case "Where to apply":
        return tracks.length > 0;
      case "Connect AI":
        return aiOk;
      case "Your resume":
        return resumeChoice !== "upload" || !!resumeDone;
      default:
        return true;
    }
  })();

  // Save whatever the current step collected, then move on.
  const next = async () => {
    setBusy(true);
    try {
      const name = STEPS[step];
      if (name === "About you" || name === "Your studies" || name === "Work authorization") await send("/api/profile", "PUT", profile);
      if (name === "Work experience") {
        const clean = { ...bank, items: bank.items.filter((i) => i.kind !== "experience" || i.title.trim() || i.organization?.trim()) };
        await send("/api/resume", "PUT", clean);
        setBank(clean);
      }
      if (name === "Your companies")
        await send("/api/career", "POST", { major: majorId, customMajor, tracks, jobTypes, roleKeywords: keywords, countries, companies: chosenCompanies });
      if (name === "How to apply") {
        const fresh = await send<Settings>("/api/settings", "PUT", { ...settings, setupDone: true, career: { ...settings.career, onboarded: true, major: majorId, customMajor, tracks } });
        setSettings(fresh);
        confetti();
      }
      setStep((s) => s + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      toast(String(e instanceof Error ? e.message : e), "error");
    } finally {
      setBusy(false);
    }
  };

  const isLast = step === STEPS.length - 1;
  const stepName = STEPS[step];

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      {/* Top bar with progress */}
      <header className="sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-4 px-5 py-3.5">
          <span className="flex size-8 items-center justify-center rounded-xl bg-ink text-bg">
            <Sparkles className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex justify-between text-xs text-muted">
              <span className="font-medium text-ink">{stepName}</span>
              {step > 0 && !isLast && (
                <span>
                  Step {step} of {STEPS.length - 2}
                </span>
              )}
            </div>
            <Progress value={(step / (STEPS.length - 1)) * 100} className="mt-1.5" />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pb-28 pt-6 md:pt-8">
        <div key={step} className="fade-up">
          {stepName === "Welcome" && <Welcome />}

          {stepName === "About you" && (
            <StepIntro title="First, a bit about you" subtitle="This goes on your resume and into every application form.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="First name"><Input autoFocus value={profile.firstName} onChange={(e) => up((p) => (p.firstName = e.target.value))} autoComplete="given-name" /></Field>
                <Field label="Last name"><Input value={profile.lastName} onChange={(e) => up((p) => (p.lastName = e.target.value))} autoComplete="family-name" /></Field>
                <Field label="Email"><Input type="email" value={profile.email} onChange={(e) => up((p) => (p.email = e.target.value))} autoComplete="email" /></Field>
                <Field label="Phone"><Input type="tel" value={profile.phone} onChange={(e) => up((p) => (p.phone = e.target.value))} autoComplete="tel" placeholder="+1 555 123 4567" /></Field>
                <Field label="City"><Input value={profile.address.city} onChange={(e) => up((p) => (p.address.city = e.target.value))} autoComplete="address-level2" /></Field>
                <Field label="State / province"><Input value={profile.address.region} onChange={(e) => up((p) => (p.address.region = e.target.value))} autoComplete="address-level1" /></Field>
                <Field label="Country"><Input value={profile.address.country} onChange={(e) => up((p) => (p.address.country = e.target.value))} autoComplete="country-name" /></Field>
                <Field label="LinkedIn" hint="Optional"><Input value={profile.links.linkedin || ""} onChange={(e) => up((p) => (p.links.linkedin = e.target.value))} placeholder="linkedin.com/in/you" /></Field>
                <Field label="GitHub or portfolio" hint="Optional" className="sm:col-span-2"><Input value={profile.links.github || ""} onChange={(e) => up((p) => (p.links.github = e.target.value))} placeholder="github.com/you" /></Field>
              </div>
            </StepIntro>
          )}

          {stepName === "Your studies" && (
            <StepIntro title="What do you study?" subtitle="This picks the roles, keywords and companies that fit you. You can change it any time.">
              <div className="grid gap-2.5 sm:grid-cols-2">
                {MAJORS.map((m) => (
                  <OptionCard
                    key={m.id}
                    on={majorId === m.id}
                    icon={m.emoji}
                    title={m.label}
                    onClick={() => {
                      setMajorId(m.id);
                      setKeywords(m.roleKeywords);
                      setTracks([m.tracks[0].id]);
                      setCompanies(null);
                    }}
                  />
                ))}
              </div>
              {majorId === "other" && (
                <Field label="Your major" className="mt-4">
                  <Input value={customMajor} onChange={(e) => setCustomMajor(e.target.value)} placeholder="e.g. Architecture, Psychology, Nursing" />
                </Field>
              )}
              <SubLabel className="mt-8">Your degrees</SubLabel>
              <p className="-mt-1.5 mb-3 text-[13px] text-muted">Add each one, e.g. your bachelor&apos;s and your master&apos;s. Pick from the list or type your own.</p>
              <EducationEditor value={profile.education} onChange={(list) => up((p) => (p.education = list))} />
            </StepIntro>
          )}

          {stepName === "Work experience" && (
            <StepIntro title="Work experience" subtitle="Jobs, internships and co-ops. Application forms that ask for your experience get these, and your resume is tailored from them.">
              <ExperienceEditor value={experiences} onChange={setExperiences} />
              {!experiences.length && <p className="mt-3 text-[13px] text-muted">No experience yet? That&apos;s fine. Continue, and add projects on the Resume page later.</p>}
            </StepIntro>
          )}

          {stepName === "What you want" && (
            <StepIntro title="What are you looking for?" subtitle="Applyer only applies to job titles that contain one of your role keywords.">
              <SubLabel>Level</SubLabel>
              <div className="flex flex-wrap gap-2">
                <Chip on={jobTypes.includes("intern")} onClick={() => setJobTypes(toggle(jobTypes, "intern"))}>Internships & co-op</Chip>
                <Chip on={jobTypes.includes("new_grad")} onClick={() => setJobTypes(toggle(jobTypes, "new_grad"))}>New grad & entry level</Chip>
                <Chip on={jobTypes.includes("any")} onClick={() => setJobTypes(toggle(jobTypes, "any"))}>Any level</Chip>
              </div>
              <SubLabel className="mt-7">Roles</SubLabel>
              <TagInput value={keywords} onChange={setKeywords} placeholder="Add a role and press Enter" />
              <SubLabel className="mt-7">Where</SubLabel>
              <div className="flex flex-wrap gap-2">
                <Chip on={countries.includes("US")} onClick={() => setCountries(toggle(countries, "US"))}>United States</Chip>
                <Chip on={countries.includes("Canada")} onClick={() => setCountries(toggle(countries, "Canada"))}>Canada</Chip>
                <Chip on={countries.includes("Remote")} onClick={() => setCountries(toggle(countries, "Remote"))}>Remote</Chip>
              </div>
            </StepIntro>
          )}

          {stepName === "Where to apply" && (
            <StepIntro title="Where do you want to apply?" subtitle="Pick one or more. You'll see the full company list next.">
              <div className="grid gap-2.5">
                {major.tracks.map((t) => (
                  <OptionCard
                    key={t.id}
                    on={tracks.includes(t.id)}
                    icon={t.everything ? <Zap className="size-5 text-amber-500" /> : undefined}
                    title={t.label}
                    description={t.everything ? "Your companies plus any matching job Applyer finds, anywhere." : `${t.description} · ${companiesForTracks(major, [t.id]).length} companies`}
                    onClick={() => {
                      setCompanies(null);
                      setTracks(t.everything ? (tracks.includes("everything") ? [] : ["everything"]) : toggle(tracks.filter((x) => x !== "everything"), t.id));
                    }}
                  />
                ))}
              </div>
            </StepIntro>
          )}

          {stepName === "Your companies" && <CompanyStep companies={chosenCompanies} setCompanies={setCompanies} everything={tracks.includes("everything")} />}

          {stepName === "Connect AI" && <AiStep settings={settings} apiKey={apiKey} setApiKey={setApiKey} ok={aiOk} setOk={setAiOk} onSaved={setSettings} />}

          {stepName === "Your resume" && (
            <ResumeStep
              aiOk={aiOk}
              choice={resumeChoice}
              setChoice={setResumeChoice}
              done={resumeDone}
              onImported={(summary, b, c) => (setResumeDone(summary), applyResume(b, c))}
            />
          )}

          {stepName === "Work authorization" && (
            <StepIntro title="Work authorization" subtitle="Almost every form asks this. Set it for each country you picked; Applyer answers based on where each job is.">
              <WorkAuthEditor value={profile.workAuth} onChange={(w) => up((p) => (p.workAuth = w))} countries={workCountries(countries)} />
              <p className="mt-4 text-[13px] leading-relaxed text-muted">
                Optional demographic questions (gender, ethnicity, veteran, disability) default to &ldquo;decline to answer&rdquo;. You can change them on your Profile page.
              </p>
            </StepIntro>
          )}

          {stepName === "How to apply" && (
            <StepIntro title="How should Applyer apply?" subtitle="You can change all of this later in Settings.">
              <div className="grid gap-2.5">
                <OptionCard
                  on={!settings.apply.autoApply}
                  onClick={() => upS((s) => (s.apply.autoApply = false))}
                  title="Ask me first"
                  description="Applyer tailors everything, then sends you the resume to approve, skip or edit before it applies."
                />
                <OptionCard
                  on={settings.apply.autoApply}
                  onClick={() => upS((s) => (s.apply.autoApply = true))}
                  title="Apply automatically"
                  description="Applyer applies on its own. You still confirm companies with limits (like Google's 3 per month)."
                />
              </div>
              <div className="mt-6 space-y-5 rounded-2xl border border-line bg-surface p-5">
                <Toggle
                  checked={settings.apply.dryRun}
                  onChange={(v) => upS((s) => (s.apply.dryRun = v))}
                  label="Start in practice mode"
                  description="Fills real forms and saves screenshots, but doesn't press submit. Recommended for your first few runs."
                />
                <div>
                  <div className="mb-1.5 text-sm font-medium">Cover letters</div>
                  <Select
                    value={settings.apply.coverLetter}
                    onChange={(e) => upS((s) => (s.apply.coverLetter = e.target.value as Settings["apply"]["coverLetter"]))}
                    options={[
                      { value: "when_required", label: "Only when the form requires one" },
                      { value: "always", label: "Always, when the form has a spot" },
                      { value: "never", label: "Never" },
                    ]}
                  />
                </div>
                <Toggle checked={settings.schedule.enabled} onChange={(v) => upS((s) => (s.schedule.enabled = v))} label="Keep going on its own" description="Applyer looks for new jobs and applies every few hours, even when you're offline." />
              </div>
            </StepIntro>
          )}

          {stepName === "All set" && (
            <div className="pt-6 text-center">
              <div className="mx-auto flex size-16 items-center justify-center rounded-3xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="size-8" />
              </div>
              <h1 className="mt-6 text-3xl font-semibold tracking-tight">You&apos;re all set</h1>
              <p className="mx-auto mt-3 max-w-md text-[15px] leading-relaxed text-muted">
                {resumeChoice === "build"
                  ? "Next, build your resume. It takes about 10 minutes, and Applyer writes the bullet points with you."
                  : settings.apply.dryRun
                    ? "Applyer will start in practice mode. Press Run now on the home screen, look over a few practice runs, then switch practice mode off in Settings."
                    : "Press Run now on the home screen and Applyer will find jobs, tailor your resume and start applying."}
              </p>
              <div className="mx-auto mt-8 flex max-w-xs flex-col gap-2.5">
                {resumeChoice === "build" ? (
                  <Button size="lg" onClick={() => router.push("/resume/build")}>
                    <Hammer className="size-4" /> Build my resume
                  </Button>
                ) : (
                  <Button size="lg" onClick={() => router.push("/")}>
                    Go to Applyer <ArrowRight className="size-4" />
                  </Button>
                )}
                <Button variant="ghost" onClick={() => router.push("/settings")}>
                  Optional: set up email notifications
                </Button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Sticky footer navigation (thumb-friendly on phones) */}
      {!isLast && (
        <footer className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg/90 backdrop-blur">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-5 py-3.5">
            <Button variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={step === 0 || busy}>
              <ArrowLeft className="size-4" /> Back
            </Button>
            <div className="flex items-center gap-2">
              {stepName === "Connect AI" && !aiOk && (
                <Button variant="ghost" onClick={() => setStep((s) => s + 1)} disabled={busy}>
                  Skip for now
                </Button>
              )}
              <Button size="lg" onClick={next} loading={busy} disabled={!canContinue}>
                {step === 0 ? "Let's start" : stepName === "How to apply" ? "Finish setup" : "Continue"} {!busy && <ArrowRight className="size-4" />}
              </Button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- pieces

function StepIntro({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <>
      <h1 className="text-[26px] font-semibold leading-tight tracking-tight md:text-3xl">{title}</h1>
      {subtitle && <p className="mt-2 text-[15px] leading-relaxed text-muted">{subtitle}</p>}
      <div className="mt-8">{children}</div>
    </>
  );
}

function SubLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cx("mb-2.5 text-sm font-medium", className)}>{children}</div>;
}

function Welcome() {
  const points = [
    ["Finds jobs", "From the companies you choose, the big-tech career sites, and daily internship and new-grad lists."],
    ["Tailors your resume", "Picks your most relevant experience for each job and checks the ATS score before sending."],
    ["Applies for you", "Fills out the application forms, or asks you first. Anything it can't finish lands in one inbox for you."],
  ];
  return (
    <div>
      <div className="flex size-11 items-center justify-center rounded-2xl bg-ink text-bg">
        <Sparkles className="size-5" />
      </div>
      <h1 className="mt-4 text-3xl font-semibold leading-tight tracking-tight">Welcome to Applyer</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">Let&apos;s set up your account. It takes about five minutes, and you can change anything later.</p>
      <div className="mt-5 space-y-2.5">
        {points.map(([t, d], i) => (
          <div key={t} className="flex gap-3.5 rounded-2xl border border-line bg-surface px-4 py-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[13px] font-semibold text-accent-ink">{i + 1}</span>
            <div>
              <div className="text-sm font-semibold">{t}</div>
              <div className="mt-0.5 text-[13px] leading-relaxed text-muted">{d}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CompanyStep({ companies, setCompanies, everything }: { companies: string[]; setCompanies: (c: string[]) => void; everything: boolean }) {
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState("");
  const all = useMemo(() => CATALOG.map((c) => c.name).sort((a, b) => a.localeCompare(b)), []);
  const info = (n: string) => CATALOG.find((c) => c.name === n);
  const shown = companies.filter((c) => c.toLowerCase().includes(q.toLowerCase()));
  const autoCount = companies.filter((n) => AUTO.has(info(n)?.ats ?? "")).length;
  const add = () => {
    const name = all.find((n) => n.toLowerCase() === adding.trim().toLowerCase());
    if (!name) return toast("Pick a company from the list. You can add any company later on the Companies page.", "error");
    if (!companies.includes(name)) setCompanies([...companies, name]);
    setAdding("");
  };
  return (
    <StepIntro
      title="Your company list"
      subtitle={`${companies.length} companies selected. Remove any you don't want, or add more.${everything ? " With Everything on, Applyer also applies to matching jobs outside this list." : ""}`}
    >
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-3 size-4 text-faint" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your list" className="pl-10" />
        </div>
        <div className="flex flex-1 gap-2">
          <Input list="catalog" value={adding} onChange={(e) => setAdding(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="Add a company" />
          <datalist id="catalog">{all.filter((n) => !companies.includes(n)).map((n) => <option key={n} value={n} />)}</datalist>
          <Button variant="secondary" onClick={add} aria-label="Add company">
            <Plus className="size-4" />
          </Button>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        {shown.map((n) => {
          const auto = AUTO.has(info(n)?.ats ?? "");
          return (
            <span key={n} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface py-1.5 pl-3 pr-1.5 text-sm">
              {auto && <Zap className="size-3.5 text-amber-500" />}
              {n}
              <button onClick={() => setCompanies(companies.filter((x) => x !== n))} className="rounded-full p-1 text-faint hover:bg-subtle hover:text-ink" aria-label={`Remove ${n}`}>
                <X className="size-3.5" />
              </button>
            </span>
          );
        })}
      </div>
      <p className="mt-5 flex items-start gap-2 text-[13px] leading-relaxed text-muted">
        <Zap className="mt-0.5 size-3.5 shrink-0 text-amber-500" />
        {autoCount} of these can be applied to fully automatically. For the rest, Applyer finds the jobs and tailors your resume, and big-tech sites work once you sign in on the Accounts page.
      </p>
    </StepIntro>
  );
}

function AiStep({ settings, apiKey, setApiKey, ok, setOk, onSaved }: { settings: Settings; apiKey: string; setApiKey: (v: string) => void; ok: boolean; setOk: (v: boolean) => void; onSaved: (s: Settings) => void }) {
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const test = async () => {
    setTesting(true);
    setError(null);
    try {
      const llm = { ...settings.llm, provider: "gemini" as const, model: settings.llm.provider === "gemini" ? settings.llm.model : "gemini-flash-latest", apiKey: apiKey.trim() };
      await send("/api/llm", "POST", { action: "test", llm });
      onSaved(await send<Settings>("/api/settings", "PUT", { ...settings, llm }));
      setOk(true);
      toast("Connected");
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e).slice(0, 240));
    } finally {
      setTesting(false);
    }
  };
  const steps: React.ReactNode[] = [
    <>
      Open{" "}
      <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
        Google AI Studio <ExternalLink className="size-3.5" />
      </a>{" "}
      and sign in with any Google account.
    </>,
    <>Click <b>Create API key</b>. If it asks for a project, pick the default one or create a new one.</>,
    <>Copy the key. It starts with <code className="rounded bg-subtle px-1.5 py-0.5 text-[13px]">AIza</code>.</>,
    <>Paste it below and click <b>Connect</b>.</>,
  ];
  return (
    <StepIntro title="Connect the AI" subtitle="Applyer uses Google's Gemini to read your resume, tailor it, and answer application questions. The free tier is plenty, and no credit card is needed.">
      <ol className="space-y-3">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3 text-[15px] leading-relaxed">
            <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-subtle text-xs font-semibold text-muted">{i + 1}</span>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      <div className="mt-7 rounded-2xl border border-line bg-surface p-5">
        {ok && !apiKey ? (
          <div className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            <Check className="size-4" /> AI is connected. You can continue.
          </div>
        ) : (
          <>
            <Field label="Gemini API key">
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input type="password" value={apiKey} onChange={(e) => (setApiKey(e.target.value), setOk(false))} placeholder="AIza…" autoComplete="off" spellCheck={false} />
                <Button variant="accent" onClick={test} loading={testing} disabled={apiKey.trim().length < 20}>
                  Connect
                </Button>
              </div>
            </Field>
            {ok && (
              <div className="mt-3 flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
                <Check className="size-4" /> Connected
              </div>
            )}
            {error && <div className="mt-3 rounded-xl bg-rose-500/10 px-3 py-2 text-[13px] text-rose-700 dark:text-rose-400">That key didn&apos;t work: {error}</div>}
          </>
        )}
      </div>
      <p className="mt-4 text-[13px] leading-relaxed text-muted">
        Your key is stored only on this computer. On the free tier Google may use what you send (including your resume) to improve its models. Other providers are available in Settings.
      </p>
    </StepIntro>
  );
}

function ResumeStep({
  aiOk,
  choice,
  setChoice,
  done,
  onImported,
}: {
  aiOk: boolean;
  choice: ResumeChoice;
  setChoice: (c: ResumeChoice) => void;
  done: string | null;
  onImported: (summary: string, bank: ResumeBank, contact: ResumeContact) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const upload = async (f: File) => {
    const fd = new FormData();
    fd.set("mode", "replace");
    fd.set("file", f);
    setBusy(true);
    try {
      const r = await send<{ bank: ResumeBank; contact: ResumeContact }>("/api/resume/import", "POST", fd);
      const exp = r.bank.items.filter((i) => i.kind === "experience").length;
      const proj = r.bank.items.filter((i) => i.kind === "project").length;
      onImported(
        `Read ${f.name}: ${exp} experience${exp === 1 ? "" : "s"}, ${proj} project${proj === 1 ? "" : "s"}, ${r.bank.education.length} degree${r.bank.education.length === 1 ? "" : "s"}. The next steps are filled in from it; check them as you go.`,
        r.bank,
        r.contact || {},
      );
    } catch (e) {
      toast(String(e instanceof Error ? e.message : e), "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <StepIntro title="Start with your resume" subtitle="Applyer reads it to fill in the next steps for you (contact, studies, work experience), then tailors it for every job.">
      <div className="grid gap-2.5">
        <OptionCard on={choice === "upload"} onClick={() => setChoice("upload")} icon={<FileUp className="size-5 text-muted" />} title="I have a resume" description="PDF, Word, or the .tex file from Overleaf." />
        <OptionCard on={choice === "build"} onClick={() => setChoice("build")} icon={<Hammer className="size-5 text-muted" />} title="Build one with me" description="Answer a few questions and Applyer writes a clean one-page resume (Jake's Resume format) right after setup." />
        <OptionCard on={choice === "later"} onClick={() => setChoice("later")} title="I'll do it later" description="Fill in the next steps by hand. You can add a resume from the Resume page." />
      </div>
      {choice !== "later" && !aiOk && (
        <p className="mt-5 rounded-2xl bg-amber-500/10 p-4 text-[13px] leading-relaxed text-amber-800 dark:text-amber-300">
          Reading and writing resumes uses the AI. Go back one step to connect it, or choose &ldquo;I&apos;ll do it later&rdquo;.
        </p>
      )}
      {choice === "upload" && aiOk && (
        <div className="mt-5">
          <input ref={fileRef} type="file" accept=".pdf,.docx,.tex,.txt,.md" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          {done ? (
            <div className="flex items-start gap-2.5 rounded-2xl bg-emerald-500/10 p-4 text-sm text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              <span>
                {done}{" "}
                <button className="font-medium underline" onClick={() => fileRef.current?.click()}>
                  Use a different file
                </button>
              </span>
            </div>
          ) : (
            <button
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-line-strong bg-surface px-6 py-10 text-center transition-colors hover:border-accent hover:bg-accent-soft/40"
            >
              {busy ? <Loader2 className="size-6 animate-spin text-accent" /> : <FileUp className="size-6 text-muted" />}
              <span className="text-sm font-medium">{busy ? "Reading your resume (about 20 seconds)…" : "Choose your resume file"}</span>
              <span className="text-xs text-muted">Overleaf: Menu → Download → Source, then pick the main .tex file</span>
            </button>
          )}
        </div>
      )}
    </StepIntro>
  );
}
