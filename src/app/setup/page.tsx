"use client";

import { ArrowLeft, ArrowRight, CheckCircle2, FileUp, Hammer, Loader2, Plus, Search, Sparkles, X, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { confetti, send, toast, useApi } from "@/components/hooks";
import { Button, cx, Field, Input, OptionCard, Progress, Select } from "@/components/ui";
import { AiKeyCard } from "@/components/AiKey";
import { EducationEditor, EeoEditor, ExperienceEditor } from "@/components/ProfileEditors";
import { ApplySection, NotificationsSection, SearchSection, SourcesSection, TailoringSection } from "@/components/SettingsSections";
import { WorkAuthEditor, workCountries } from "@/components/WorkAuthEditor";
import { CATALOG, careerMajors, companiesForTracks, MAJORS, mergeMajors } from "@/lib/catalog";
import type { ResumeContact } from "@/lib/resume/import";
import type { Profile, ResumeBank, ResumeItem, Settings } from "@/lib/types";

type ResumeChoice = "upload" | "build" | "later";

// The resume comes early so it can fill in the steps after it (contact, studies, experience).
// Order: you (resume → details → studies → experience → work authorization), then what you want (roles → companies → sources),
// then how Applyer works for you (tailoring → applying → notifications). The AI key comes first: reading the resume needs it.
const ALL_STEPS = [
  "Welcome",
  "Your AI",
  "Your resume",
  "About you",
  "Your field",
  "Your degrees",
  "Work experience",
  "Work authorization",
  "Voluntary questions",
  "What you're looking for",
  "Where to apply",
  "Your companies",
  "Where to look",
  "Resume tailoring",
  "How to apply",
  "Notifications",
  "All set",
] as const;
/** Settings the setup page doesn't own: other components save these themselves, so never send stale copies. */
const forSave = (s: Settings) => {
  const rest: Partial<Settings> = { ...s };
  delete rest.resumeTemplate;
  delete rest.coverLetterTailoring;
  delete rest.llm;
  return rest;
};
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
  const [majorIds, setMajorIds] = useState<string[]>(["cs"]);
  const [customMajor, setCustomMajor] = useState("");
  const [tracks, setTracks] = useState<string[]>(["big_tech"]);
  const [companies, setCompanies] = useState<string[] | null>(null);
  const { data: status } = useApi<{ setup: { emailAvailable: boolean } }>("/api/status");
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
      // New accounts start fresh: only jobs posted from today on (you can turn it off on the "looking for" step).
      const fresh = !settingsData.setupDone && settingsData.search.notBefore === undefined;
      setSettings(fresh ? { ...settingsData, search: { ...settingsData.search, notBefore: new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }) } } : settingsData);
      if (settingsData.career.onboarded) {
        setMajorIds(careerMajors(settingsData.career));
        setCustomMajor(settingsData.career.customMajor || "");
        setTracks(settingsData.career.tracks);
      }
      setLoaded(true);
    }, 0);
    return () => clearTimeout(t);
  }, [profileData, settingsData, bankData, loaded]);

  const major = mergeMajors(majorIds);
  // Email notifications only exist when the site has an email account set up.
  const STEPS = ALL_STEPS.filter((n) => !(n === "Notifications" && status && !status.setup.emailAvailable));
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
      // The name on your resume beats the one from your Google/GitHub account.
      if (c.firstName?.trim()) p.firstName = c.firstName.trim();
      if (c.lastName?.trim()) p.lastName = c.lastName.trim();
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

  const aiOk = !!settings.llm.managed || !!settings.llm.apiKey;
  const saveSettings = async (patch: Partial<Settings> = {}) => setSettings(await send<Settings>("/api/settings", "PUT", { ...forSave(settings), ...patch }));

  const canContinue = (() => {
    switch (STEPS[step]) {
      case "About you":
        return !!(profile.firstName.trim() && profile.lastName.trim() && /@/.test(profile.email) && profile.phone.trim());
      case "Your field":
        return majorIds.length > 0 && (!majorIds.includes("other") || customMajor.trim().length > 1);
      case "Your degrees":
        return profile.education.some((e) => e.school.trim());
      case "What you're looking for":
        return settings.search.jobTypes.length > 0 && settings.search.countries.length > 0 && settings.search.roleKeywords.length > 0;
      case "Where to apply":
        return tracks.length > 0;
      case "Your AI":
        return aiOk;
      case "Notifications":
        return !settings.notifications.emailEnabled || !settings.notifications.to || /@/.test(settings.notifications.to);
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
      if (name === "About you" || name === "Your degrees" || name === "Work authorization" || name === "Voluntary questions") await send("/api/profile", "PUT", profile);
      if (name === "Work experience") {
        const clean = { ...bank, items: bank.items.filter((i) => i.kind !== "experience" || i.title.trim() || i.organization?.trim()) };
        await send("/api/resume", "PUT", clean);
        setBank(clean);
      }
      if (name === "What you're looking for") await saveSettings();
      if (name === "Your companies") {
        const sr = settings.search;
        await send("/api/career", "POST", { major: majorIds[0], majors: majorIds, customMajor, tracks, jobTypes: sr.jobTypes, roleKeywords: sr.roleKeywords, excludeKeywords: sr.excludeKeywords, countries: sr.countries, companies: chosenCompanies });
        // The server picks sensible job sources for your field; load them for the next step.
        setSettings((await (await fetch("/api/settings", { cache: "no-store" })).json()) as Settings);
      }
      if (name === "Where to look" || name === "Resume tailoring" || name === "How to apply") await saveSettings();
      // The last step before "All set" finishes setup.
      if (STEPS[step + 1] === "All set") {
        await saveSettings({ setupDone: true, career: { ...settings.career, onboarded: true, major: majorIds[0], majors: majorIds, customMajor, tracks } });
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

          {stepName === "Your field" && (
            <StepIntro title="What's your field?" subtitle="Pick one or more (for example Cybersecurity and IT). This picks the roles, keywords and companies that fit you. You can change it any time.">
              <div className="grid gap-2.5 sm:grid-cols-2">
                {MAJORS.map((m) => (
                  <OptionCard
                    key={m.id}
                    on={majorIds.includes(m.id)}
                    title={m.label}
                    onClick={() => {
                      const next = majorIds.includes(m.id) ? majorIds.filter((x) => x !== m.id) : [...majorIds, m.id];
                      setMajorIds(next);
                      if (!next.length) return;
                      const merged = mergeMajors(next);
                      upS((x) => ((x.search.roleKeywords = merged.roleKeywords), (x.search.excludeKeywords = merged.excludeKeywords)));
                      setTracks([merged.tracks[0].id]);
                      setCompanies(null);
                    }}
                  />
                ))}
              </div>
              {majorIds.length > 1 && <p className="mt-4 text-[13px] text-muted">Selected: {majorIds.map((id) => MAJORS.find((m) => m.id === id)?.label).join(", ")}</p>}
              {majorIds.includes("other") && (
                <Field label="Your major" className="mt-4">
                  <Input value={customMajor} onChange={(e) => setCustomMajor(e.target.value)} placeholder="e.g. Architecture, Psychology, Nursing" />
                </Field>
              )}
            </StepIntro>
          )}

          {stepName === "Your degrees" && (
            <StepIntro title="Your degrees" subtitle="Add each one, e.g. your bachelor's and your master's. Pick from the lists or type your own.">
              <EducationEditor value={profile.education} onChange={(list) => up((p) => (p.education = list))} />
            </StepIntro>
          )}

          {stepName === "Work experience" && (
            <StepIntro title="Work experience" subtitle="Jobs, internships and co-ops. Application forms that ask for your experience get these, and your resume is tailored from them.">
              <ExperienceEditor value={experiences} onChange={setExperiences} />
              {!experiences.length && <p className="mt-3 text-[13px] text-muted">No experience yet? That&apos;s fine. Continue, and add projects on the Resume page later.</p>}
            </StepIntro>
          )}

          {stepName === "What you're looking for" && (
            <StepIntro title="What are you looking for?" subtitle="Applyer only applies to job titles that contain one of your roles. The suggestions come from your field; edit them freely.">
              <SearchSection s={settings} up={upS} />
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

          {stepName === "Your AI" && (
            <StepIntro title="Connect your AI" subtitle="Your own key, so you never wait on anyone else. Google Gemini is free and takes about a minute.">
              <AiKeyCard settings={settings} onChange={(n) => setSettings({ ...settings, llm: n.llm })} />
            </StepIntro>
          )}

          {stepName === "Where to look" && (
            <StepIntro title="Where should Applyer look?" subtitle="We turned on the sources that fit your field. Adjust if you like.">
              <SourcesSection s={settings} up={upS} />
            </StepIntro>
          )}

          {stepName === "Resume tailoring" && (
            <StepIntro title="How should your resume be tailored?" subtitle="For every job, Applyer reorders and rewords your resume to match it. Names, titles and dates never change.">
              <TailoringSection s={settings} up={upS} />
              <div className="mt-8 border-t border-line pt-6">
                <SubLabel>Cover letters</SubLabel>
                <Select
                  value={settings.apply.coverLetter}
                  onChange={(e) => upS((s) => (s.apply.coverLetter = e.target.value as Settings["apply"]["coverLetter"]))}
                  options={[
                    { value: "when_required", label: "Only when the form requires one" },
                    { value: "always", label: "Always, when the form has a spot" },
                    { value: "never", label: "Never" },
                  ]}
                />
                <p className="mt-2 text-[13px] text-muted">Cover letters are tailored to each job too. Upload your own letter to adapt on the Resume page.</p>
              </div>
            </StepIntro>
          )}

          {stepName === "Notifications" && (
            <StepIntro title="Email notifications" subtitle="Get an email when Applyer needs you (approvals, CAPTCHAs, sign-ins), with the tailored resume attached.">
              <NotificationsSection s={settings} up={upS} />
            </StepIntro>
          )}

          {stepName === "Your resume" && (
            <ResumeStep
              aiOk={aiOk}
              choice={resumeChoice}
              setChoice={setResumeChoice}
              done={resumeDone}
              onImported={(summary, b, c) => (setResumeDone(summary), applyResume(b, c))}
              aiCard={<AiKeyCard settings={settings} onChange={(n) => setSettings({ ...settings, llm: n.llm })} compact />}
            />
          )}

          {stepName === "Work authorization" && (
            <StepIntro title="Work authorization" subtitle="Almost every form asks this. Set it for each country you picked; Applyer answers based on where each job is.">
              <WorkAuthEditor value={profile.workAuth} onChange={(w) => up((p) => (p.workAuth = w))} countries={workCountries(settings.search.countries)} />
            </StepIntro>
          )}

          {stepName === "Voluntary questions" && (
            <StepIntro title="Voluntary questions" subtitle="Most US forms ask these. Answer once and Applyer picks the matching option on every form, whatever its wording. Declining never affects your application.">
              <EeoEditor value={profile.eeo} onChange={(v) => up((p) => (p.eeo = v))} />
            </StepIntro>
          )}

          {stepName === "How to apply" && (
            <StepIntro title="How should Applyer apply?" subtitle="Practice mode is on to start: forms get filled but not submitted until you turn it off.">
              <ApplySection s={settings} up={upS} />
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
              {stepName === "Your AI" && settings.llm.managed && (
                <Button variant="secondary" size="lg" onClick={next} disabled={busy}>
                  <span className="sm:hidden">Skip</span>
                  <span className="hidden sm:inline">Skip, use the free shared AI</span>
                </Button>
              )}
              <Button size="lg" onClick={next} loading={busy} disabled={!canContinue}>
                {step === 0 ? "Let's start" : stepName === "Your AI" && settings.llm.managed ? "Continue" : STEPS[step + 1] === "All set" ? "Finish setup" : "Continue"} {!busy && <ArrowRight className="size-4" />}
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

function ResumeStep({
  aiOk,
  choice,
  setChoice,
  done,
  onImported,
  aiCard,
}: {
  aiCard: React.ReactNode;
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
        <div className="mt-5 rounded-2xl border border-line bg-surface p-5">
          <p className="mb-4 text-[13px] font-medium">Reading resumes uses the AI. Connect your free key first:</p>
          {aiCard}
        </div>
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
