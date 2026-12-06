"use client";

import { ArrowLeft, ArrowRight, Download, FileCode2, HelpCircle, Plus, Sparkles, Trash2, Wand2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { confetti, send, toast, useApi } from "@/components/hooks";
import { Button, Card, cx, Field, Input, TagInput, Textarea } from "@/components/ui";
import type { Education, Profile, ResumeBank, ResumeItem, SkillGroup } from "@/lib/types";

const STEPS = ["About you", "Education", "Experience", "Projects", "Skills & extras", "Your resume"];
const uid = () => Math.random().toString(36).slice(2, 10);

type Draft = ResumeItem & { description?: string; followUps?: string[] };
/** Drop builder-only fields before saving. */
function toItem(d: Draft): ResumeItem {
  const item: Draft = { ...d, bullets: d.bullets.filter((b) => b.trim()) };
  delete item.description;
  delete item.followUps;
  return item;
}
const blank = (kind: ResumeItem["kind"]): Draft => ({ id: uid(), kind, title: "", organization: "", location: "", startDate: "", endDate: "", bullets: [], technologies: [], onMainResume: true, description: "" });

export default function BuildResume() {
  const { data: profileData } = useApi<Profile>("/api/profile");
  const { data: bankData } = useApi<ResumeBank>("/api/resume");
  const [step, setStep] = useState(0);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [education, setEducation] = useState<Education[]>([{ school: "", degree: "", field: "" }]);
  const [items, setItems] = useState<Draft[]>([]);
  const [skills, setSkills] = useState<SkillGroup[]>([]);
  const [extraSkills, setExtraSkills] = useState("");
  const [extras, setExtras] = useState<{ heading: string; lines: string[] }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<{ pdf: string; tex: string; pages: number } | null>(null);
  const [loaded, setLoaded] = useState(false);

  // Start from whatever you've already entered.
  useEffect(() => {
    if (loaded || !profileData || !bankData) return;
    const t = setTimeout(() => {
      setProfile(profileData);
      const edu = bankData.education.length ? bankData.education : profileData.education;
      if (edu.length) setEducation(edu);
      setItems(bankData.items.filter((i) => i.onMainResume));
      setSkills(bankData.skills);
      setExtras(bankData.extras);
      setLoaded(true);
    }, 0);
    return () => clearTimeout(t);
  }, [profileData, bankData, loaded]);

  if (!profile) return <div className="text-sm text-violet-900/60">Loading…</div>;

  const setP = (fn: (p: Profile) => void) => {
    const c = structuredClone(profile);
    fn(c);
    setProfile(c);
  };
  const setItem = (id: string, fn: (d: Draft) => void) => setItems((list) => list.map((d) => (d.id === id ? (() => { const c = structuredClone(d); fn(c); return c; })() : d)));

  const writeBullets = async (d: Draft) => {
    setBusy(d.id);
    try {
      const r = await send<{ bullets: string[]; technologies: string[]; followUps: string[] }>("/api/resume/build", "POST", {
        action: "bullets",
        kind: d.kind,
        title: d.title,
        organization: d.organization,
        description: d.description,
        technologies: d.technologies,
      });
      setItem(d.id, (x) => {
        x.bullets = r.bullets;
        x.technologies = Array.from(new Set([...x.technologies, ...r.technologies]));
        x.followUps = r.followUps;
      });
    } catch (e) {
      toast(String(e instanceof Error ? e.message : e), "error");
    } finally {
      setBusy(null);
    }
  };

  const suggest = async () => {
    setBusy("skills");
    try {
      const r = await send<{ skills: SkillGroup[] }>("/api/resume/build", "POST", { action: "skills", items: items.map((i) => ({ title: i.title, technologies: i.technologies, bullets: i.bullets })), extra: extraSkills });
      setSkills(r.skills);
    } catch (e) {
      toast(String(e instanceof Error ? e.message : e), "error");
    } finally {
      setBusy(null);
    }
  };

  const finish = async () => {
    setBusy("save");
    try {
      await send("/api/profile", "PUT", profile);
      const bank: ResumeBank = {
        items: items.filter((i) => i.title.trim()).map((d) => toItem(d)),
        skills,
        education: education.filter((e) => e.school.trim()),
        extras: extras.filter((x) => x.heading.trim() && x.lines.some((l) => l.trim())),
      };
      setResult(await send<{ pdf: string; tex: string; pages: number }>("/api/resume/build", "POST", { action: "save", bank }));
      confetti();
      setStep(STEPS.length - 1);
    } catch (e) {
      toast(String(e instanceof Error ? e.message : e), "error");
    } finally {
      setBusy(null);
    }
  };

  const itemEditor = (kind: ResumeItem["kind"]) => {
    const list = items.filter((i) => i.kind === kind);
    return (
      <div className="space-y-4">
        {list.length === 0 && (
          <p className="rounded-2xl bg-violet-50 p-4 text-sm text-violet-900/70">
            {kind === "experience"
              ? "No work experience yet? That's normal. Jobs, internships, research, TA work, freelance and part-time jobs all count. You can also skip this and let your projects carry the resume."
              : "Class projects, hackathons, personal apps, research, club work: anything you built counts."}
          </p>
        )}
        {list.map((d) => (
          <div key={d.id} className="rounded-2xl border border-violet-100 p-5">
            <div className="grid gap-3 md:grid-cols-2">
              <Field label={kind === "experience" ? "Role title" : "Project name"}>
                <Input value={d.title} onChange={(e) => setItem(d.id, (x) => (x.title = e.target.value))} placeholder={kind === "experience" ? "Software Engineering Intern" : "Campus Marketplace App"} />
              </Field>
              {kind === "experience" ? (
                <Field label="Company / organization">
                  <Input value={d.organization} onChange={(e) => setItem(d.id, (x) => (x.organization = e.target.value))} />
                </Field>
              ) : (
                <Field label="Link (optional)">
                  <Input value={d.link || ""} onChange={(e) => setItem(d.id, (x) => (x.link = e.target.value))} placeholder="github.com/you/project" />
                </Field>
              )}
              {kind === "experience" && (
                <Field label="Location">
                  <Input value={d.location} onChange={(e) => setItem(d.id, (x) => (x.location = e.target.value))} placeholder="Toronto, ON" />
                </Field>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Start">
                  <Input value={d.startDate} onChange={(e) => setItem(d.id, (x) => (x.startDate = e.target.value))} placeholder="May 2025" />
                </Field>
                <Field label="End">
                  <Input value={d.endDate} onChange={(e) => setItem(d.id, (x) => (x.endDate = e.target.value))} placeholder="Aug 2025 / Present" />
                </Field>
              </div>
              <Field label="Technologies / tools" className="md:col-span-2">
                <TagInput value={d.technologies} onChange={(v) => setItem(d.id, (x) => (x.technologies = v))} placeholder="Python, React, Excel, Figma…" />
              </Field>
            </div>
            <Field label="What did you do? Write it like you'd explain it to a friend." className="mt-4">
              <Textarea
                value={d.description}
                onChange={(e) => setItem(d.id, (x) => (x.description = e.target.value))}
                className="min-h-28 text-[13px]"
                placeholder="I built the backend for our team's app that lets students sell used textbooks. Made the API in Node, set up the Postgres database, and added search. About 300 students used it in the first month."
              />
            </Field>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => writeBullets(d)} loading={busy === d.id} disabled={!d.title.trim() || !d.description?.trim()}>
                <Wand2 className="size-3.5" /> {d.bullets.length ? "Rewrite bullets" : "Write my bullets"}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setItems((l) => l.filter((x) => x.id !== d.id))}>
                <Trash2 className="size-3.5" /> Remove
              </Button>
            </div>
            {d.bullets.length > 0 && (
              <div className="mt-4 space-y-2">
                {d.bullets.map((b, bi) => (
                  <div key={bi} className="flex gap-2">
                    <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-fuchsia-400" />
                    <Textarea value={b} onChange={(e) => setItem(d.id, (x) => (x.bullets[bi] = e.target.value))} className="min-h-0 py-1.5 text-[13px]" rows={2} />
                  </div>
                ))}
              </div>
            )}
            {!!d.followUps?.length && (
              <div className="mt-3 rounded-xl bg-sky-50 p-3 text-[13px] text-sky-900">
                <div className="mb-1 flex items-center gap-1.5 font-semibold">
                  <HelpCircle className="size-4" /> Make it stronger: add these to your description and rewrite
                </div>
                <ul className="list-disc pl-5">
                  {d.followUps.map((q) => <li key={q}>{q}</li>)}
                </ul>
              </div>
            )}
          </div>
        ))}
        <Button variant="secondary" onClick={() => setItems((l) => [...l, blank(kind)])}>
          <Plus className="size-4" /> Add {kind === "experience" ? "an experience" : "a project"}
        </Button>
      </div>
    );
  };

  return (
    <>
      <div className="mb-6 flex items-center gap-3">
        <Link href="/resume" className="rounded-xl p-1.5 text-violet-900/50 hover:bg-violet-100">
          <ArrowLeft className="size-5" />
        </Link>
        <div>
          <div className="text-sm font-semibold text-fuchsia-700">Resume builder</div>
          <h1 className="font-display text-3xl font-bold text-violet-950">Build your resume</h1>
        </div>
      </div>
      <p className="-mt-3 mb-6 max-w-2xl text-sm text-violet-900/60">
        Uses the layout of Jake&apos;s Resume, the one-page LaTeX template most tech recruiters know. You get a PDF and the .tex file for Overleaf.
      </p>

      <div className="mb-6 flex gap-2">
        {STEPS.map((s, i) => (
          <button key={s} onClick={() => i < STEPS.length - 1 && setStep(i)} className="flex-1 text-left">
            <div className={cx("h-1.5 rounded-full", i <= step ? "brand-gradient" : "bg-violet-100")} />
            <div className={cx("mt-2 text-xs font-semibold", i === step ? "text-violet-950" : "text-violet-900/40")}>{s}</div>
          </button>
        ))}
      </div>

      <Card className="pop-in" key={step}>
        {step === 0 && (
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="First name"><Input value={profile.firstName} onChange={(e) => setP((p) => (p.firstName = e.target.value))} /></Field>
            <Field label="Last name"><Input value={profile.lastName} onChange={(e) => setP((p) => (p.lastName = e.target.value))} /></Field>
            <Field label="Email"><Input type="email" value={profile.email} onChange={(e) => setP((p) => (p.email = e.target.value))} /></Field>
            <Field label="Phone"><Input value={profile.phone} onChange={(e) => setP((p) => (p.phone = e.target.value))} /></Field>
            <Field label="City"><Input value={profile.address.city} onChange={(e) => setP((p) => (p.address.city = e.target.value))} /></Field>
            <Field label="State / Province"><Input value={profile.address.region} onChange={(e) => setP((p) => (p.address.region = e.target.value))} /></Field>
            <Field label="LinkedIn"><Input value={profile.links.linkedin || ""} onChange={(e) => setP((p) => (p.links.linkedin = e.target.value))} placeholder="linkedin.com/in/you" /></Field>
            <Field label="GitHub"><Input value={profile.links.github || ""} onChange={(e) => setP((p) => (p.links.github = e.target.value))} placeholder="github.com/you" /></Field>
            <Field label="Portfolio / website"><Input value={profile.links.portfolio || ""} onChange={(e) => setP((p) => (p.links.portfolio = e.target.value))} /></Field>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            {education.map((e, i) => (
              <div key={i} className="grid gap-3 md:grid-cols-6">
                <Field label="School" className="md:col-span-2"><Input value={e.school} onChange={(ev) => setEducation((l) => l.map((x, j) => (j === i ? { ...x, school: ev.target.value } : x)))} placeholder="University of Waterloo" /></Field>
                <Field label="Degree"><Input value={e.degree} onChange={(ev) => setEducation((l) => l.map((x, j) => (j === i ? { ...x, degree: ev.target.value } : x)))} placeholder="Bachelor of Science" /></Field>
                <Field label="Field"><Input value={e.field} onChange={(ev) => setEducation((l) => l.map((x, j) => (j === i ? { ...x, field: ev.target.value } : x)))} placeholder="Computer Science" /></Field>
                <Field label="GPA (optional)"><Input value={e.gpa || ""} onChange={(ev) => setEducation((l) => l.map((x, j) => (j === i ? { ...x, gpa: ev.target.value } : x)))} placeholder="3.7/4.0" /></Field>
                <Field label="Graduation"><Input value={e.endDate || ""} onChange={(ev) => setEducation((l) => l.map((x, j) => (j === i ? { ...x, endDate: ev.target.value } : x)))} placeholder="May 2027" /></Field>
                <Field label="Start"><Input value={e.startDate || ""} onChange={(ev) => setEducation((l) => l.map((x, j) => (j === i ? { ...x, startDate: ev.target.value } : x)))} placeholder="Sep 2023" /></Field>
                <Field label="Location"><Input value={e.location || ""} onChange={(ev) => setEducation((l) => l.map((x, j) => (j === i ? { ...x, location: ev.target.value } : x)))} placeholder="Waterloo, ON" /></Field>
              </div>
            ))}
            <Button variant="secondary" onClick={() => setEducation((l) => [...l, { school: "", degree: "", field: "" }])}>
              <Plus className="size-4" /> Add school
            </Button>
          </div>
        )}

        {step === 2 && itemEditor("experience")}
        {step === 3 && itemEditor("project")}

        {step === 4 && (
          <div className="space-y-6">
            <div>
              <Field label="Any other skills not mentioned above?" hint="Languages, tools, certifications. Comma separated.">
                <Input value={extraSkills} onChange={(e) => setExtraSkills(e.target.value)} placeholder="Java, SQL, Git, Excel" />
              </Field>
              <Button className="mt-3" variant="secondary" onClick={suggest} loading={busy === "skills"}>
                <Sparkles className="size-4" /> Organize my skills
              </Button>
            </div>
            {skills.map((g, gi) => (
              <div key={gi} className="grid gap-3 md:grid-cols-[180px_1fr_auto]">
                <Input value={g.name} onChange={(e) => setSkills((l) => l.map((x, j) => (j === gi ? { ...x, name: e.target.value } : x)))} />
                <TagInput value={g.items} onChange={(v) => setSkills((l) => l.map((x, j) => (j === gi ? { ...x, items: v } : x)))} />
                <Button size="sm" variant="ghost" onClick={() => setSkills((l) => l.filter((_, j) => j !== gi))}><Trash2 className="size-3.5" /></Button>
              </div>
            ))}
            <Button size="sm" variant="ghost" onClick={() => setSkills((l) => [...l, { name: "Languages", items: [] }])}><Plus className="size-3.5" /> Skill group</Button>

            <div className="border-t border-violet-50 pt-5">
              <div className="mb-2 text-sm font-semibold text-violet-950">Extras (optional)</div>
              <p className="mb-3 text-xs text-violet-900/55">Awards, leadership, clubs, certifications. One per line.</p>
              {extras.map((x, i) => (
                <div key={i} className="mb-3 grid gap-3 md:grid-cols-[200px_1fr_auto]">
                  <Input value={x.heading} onChange={(e) => setExtras((l) => l.map((y, j) => (j === i ? { ...y, heading: e.target.value } : y)))} placeholder="Awards" />
                  <Textarea value={x.lines.join("\n")} onChange={(e) => setExtras((l) => l.map((y, j) => (j === i ? { ...y, lines: e.target.value.split("\n") } : y)))} className="min-h-16 text-[13px]" />
                  <Button size="sm" variant="ghost" onClick={() => setExtras((l) => l.filter((_, j) => j !== i))}><Trash2 className="size-3.5" /></Button>
                </div>
              ))}
              <Button size="sm" variant="secondary" onClick={() => setExtras((l) => [...l, { heading: "", lines: [] }])}><Plus className="size-3.5" /> Add section</Button>
            </div>
          </div>
        )}

        {step === 5 && result && (
          <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
            <iframe src={`/api/files/${result.pdf}#view=FitH&toolbar=0`} className="h-[720px] w-full rounded-xl border border-violet-100" />
            <div className="space-y-3">
              <div className="font-display text-xl font-bold text-violet-950">Your resume is ready</div>
              <p className="text-sm text-violet-900/60">
                It&apos;s saved as your main resume, so Applyer will tailor it for each job.{result.pages > 1 && " It runs past one page: trim a few bullets or extras."}
              </p>
              <a href={`/api/files/${result.pdf}?download`} className="block">
                <Button className="w-full"><Download className="size-4" /> Download PDF</Button>
              </a>
              <a href={`/api/files/${result.tex}?download`} className="block">
                <Button variant="secondary" className="w-full"><FileCode2 className="size-4" /> Jake&apos;s template .tex</Button>
              </a>
              <p className="text-xs text-violet-900/50">In Overleaf: New Project → Upload Project, then upload the .tex file.</p>
              <Link href="/resume" className="block">
                <Button variant="ghost" className="w-full">Rate it and keep editing →</Button>
              </Link>
            </div>
          </div>
        )}

        {step < 5 && (
          <div className="mt-8 flex justify-between">
            <Button variant="ghost" onClick={() => setStep(step - 1)} disabled={step === 0}>
              <ArrowLeft className="size-4" /> Back
            </Button>
            {step < 4 ? (
              <Button onClick={() => setStep(step + 1)}>
                {step === 2 && !items.some((i) => i.kind === "experience") ? "Skip for now" : "Continue"} <ArrowRight className="size-4" />
              </Button>
            ) : (
              <Button onClick={finish} loading={busy === "save"} disabled={!profile.firstName || !education.some((e) => e.school.trim())}>
                <Sparkles className="size-4" /> Build my resume
              </Button>
            )}
          </div>
        )}
      </Card>
    </>
  );
}
