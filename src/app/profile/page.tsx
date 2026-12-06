"use client";

import { Plus, Save, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { send, toast, useApi } from "@/components/hooks";
import { Badge, Button, Card, Field, Input, Loading, PageHeader, Select, Textarea, Toggle } from "@/components/ui";
import type { Profile } from "@/lib/types";

const DECLINE = "Decline to self-identify";
const EEO = {
  gender: [DECLINE, "Male", "Female", "Non-binary"],
  race: [DECLINE, "Asian", "Black or African American", "Hispanic or Latino", "White", "Native American or Alaska Native", "Native Hawaiian or Other Pacific Islander", "Two or More Races"],
  hispanicLatino: [DECLINE, "Yes", "No"],
  veteran: ["I am not a protected veteran", "I identify as one or more of the classifications of protected veteran", DECLINE],
  disability: ["I do not want to answer", "No, I do not have a disability", "Yes, I have a disability (or previously had a disability)"],
};
const opts = (a: string[]) => a.map((v) => ({ value: v, label: v }));

export default function ProfilePage() {
  const { data, setData } = useApi<Profile>("/api/profile");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  if (!data) return <Loading />;
  const p = data;

  const up = (fn: (x: Profile) => void) => {
    const c = structuredClone(p);
    fn(c);
    setData(c);
    setDirty(true);
  };
  const save = async () => {
    setSaving(true);
    try {
      await send("/api/profile", "PUT", p);
      setDirty(false);
      toast("Profile saved");
    } catch (e) {
      toast(String(e), "error");
    } finally {
      setSaving(false);
    }
  };
  const text = (label: string, value: string | undefined, set: (x: Profile, v: string) => void, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label}>
      <Input value={value || ""} onChange={(e) => up((x) => set(x, e.target.value))} {...props} />
    </Field>
  );

  return (
    <>
      <PageHeader
        title="Profile"
        description="Everything application forms ask for. Applyer answers from here first."
        actions={
          <Button onClick={save} loading={saving} disabled={!dirty}>
            <Save className="size-4" /> {dirty ? "Save changes" : "Saved"}
          </Button>
        }
      />
      <div className="space-y-5">
        <Card title="Contact">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {text("First name", p.firstName, (x, v) => (x.firstName = v), { autoComplete: "given-name" })}
            {text("Last name", p.lastName, (x, v) => (x.lastName = v), { autoComplete: "family-name" })}
            {text("Preferred name", p.preferredName, (x, v) => (x.preferredName = v), { placeholder: "Optional" })}
            {text("Email", p.email, (x, v) => (x.email = v), { type: "email", autoComplete: "email" })}
            {text("Phone", p.phone, (x, v) => (x.phone = v), { type: "tel", autoComplete: "tel" })}
            {text("Pronouns", p.pronouns, (x, v) => (x.pronouns = v), { placeholder: "Optional" })}
            {text("Street address", p.address.street, (x, v) => (x.address.street = v), { autoComplete: "street-address" })}
            {text("City", p.address.city, (x, v) => (x.address.city = v))}
            {text("State / province", p.address.region, (x, v) => (x.address.region = v))}
            {text("Postal code", p.address.postalCode, (x, v) => (x.address.postalCode = v))}
            {text("Country", p.address.country, (x, v) => (x.address.country = v))}
          </div>
        </Card>

        <Card title="Links">
          <div className="grid gap-4 sm:grid-cols-2">
            {text("LinkedIn", p.links.linkedin, (x, v) => (x.links.linkedin = v), { placeholder: "linkedin.com/in/you" })}
            {text("GitHub", p.links.github, (x, v) => (x.links.github = v), { placeholder: "github.com/you" })}
            {text("Portfolio or website", p.links.portfolio, (x, v) => (x.links.portfolio = v))}
            {text("Other", p.links.other, (x, v) => (x.links.other = v))}
          </div>
        </Card>

        <Card
          title="Education"
          actions={
            <Button size="sm" variant="ghost" onClick={() => up((x) => void x.education.push({ school: "", degree: "", field: "" }))}>
              <Plus className="size-3.5" /> Add
            </Button>
          }
        >
          <div className="space-y-6">
            {p.education.map((e, i) => (
              <div key={i} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {text("School", e.school, (x, v) => (x.education[i].school = v))}
                {text("Degree", e.degree, (x, v) => (x.education[i].degree = v))}
                {text("Field of study", e.field, (x, v) => (x.education[i].field = v))}
                {text("GPA", e.gpa, (x, v) => (x.education[i].gpa = v))}
                {text("Start", e.startDate, (x, v) => (x.education[i].startDate = v))}
                <div className="flex items-end gap-2">
                  <div className="flex-1">{text("Graduation", e.endDate, (x, v) => (x.education[i].endDate = v))}</div>
                  <Button variant="ghost" onClick={() => up((x) => void x.education.splice(i, 1))} aria-label="Remove">
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Work authorization" description="Answered per job, based on the job's country.">
            <div className="space-y-5">
              <Toggle checked={p.workAuth.authorizedUS} onChange={(v) => up((x) => (x.workAuth.authorizedUS = v))} label="Authorized to work in the US" />
              <Toggle checked={p.workAuth.needsSponsorshipUS} onChange={(v) => up((x) => (x.workAuth.needsSponsorshipUS = v))} label="Need US visa sponsorship" description="Now or in the future" />
              <Toggle checked={p.workAuth.authorizedCanada} onChange={(v) => up((x) => (x.workAuth.authorizedCanada = v))} label="Authorized to work in Canada" />
              <Toggle checked={p.workAuth.needsSponsorshipCanada} onChange={(v) => up((x) => (x.workAuth.needsSponsorshipCanada = v))} label="Need Canadian sponsorship" />
              {text("Citizenship", p.workAuth.citizenship, (x, v) => (x.workAuth.citizenship = v))}
            </div>
          </Card>
          <Card title="Availability">
            <div className="space-y-5">
              {text("Earliest start date", p.availability.earliestStart, (x, v) => (x.availability.earliestStart = v), { placeholder: "May 2027" })}
              <Toggle checked={p.availability.willingToRelocate} onChange={(v) => up((x) => (x.availability.willingToRelocate = v))} label="Willing to relocate" />
              {text("Salary expectation", p.salaryExpectation, (x, v) => (x.salaryExpectation = v), { placeholder: "Open" })}
              {text("How did you hear about us (default answer)", p.howDidYouHear, (x, v) => (x.howDidYouHear = v))}
            </div>
          </Card>
        </div>

        <Card title="Voluntary self-identification" description="Asked on most US forms. Declining never affects your application.">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Gender"><Select value={p.eeo.gender} onChange={(e) => up((x) => (x.eeo.gender = e.target.value))} options={opts(EEO.gender)} /></Field>
            <Field label="Race / ethnicity"><Select value={p.eeo.race} onChange={(e) => up((x) => (x.eeo.race = e.target.value))} options={opts(EEO.race)} /></Field>
            <Field label="Hispanic or Latino"><Select value={p.eeo.hispanicLatino} onChange={(e) => up((x) => (x.eeo.hispanicLatino = e.target.value))} options={opts(EEO.hispanicLatino)} /></Field>
            <Field label="Veteran status"><Select value={p.eeo.veteran} onChange={(e) => up((x) => (x.eeo.veteran = e.target.value))} options={opts(EEO.veteran)} /></Field>
            <Field label="Disability"><Select value={p.eeo.disability} onChange={(e) => up((x) => (x.eeo.disability = e.target.value))} options={opts(EEO.disability)} /></Field>
          </div>
        </Card>

        <Card title="Account password for job sites" description="Some sites (Workday) need an account for each company. Applyer signs in or creates one with your email and this password.">
          <div className="max-w-sm">{text("Password", p.accountPassword, (x, v) => (x.accountPassword = v), { type: "password", autoComplete: "new-password" })}</div>
          <p className="mt-2 text-xs text-muted">Use a password you don&apos;t use anywhere important.</p>
        </Card>

        <Card
          title="Saved answers"
          description="Answers to custom questions, reused on future applications. Ones the AI wrote are marked so you can check them."
          actions={
            <Button size="sm" variant="ghost" onClick={() => up((x) => void x.answers.unshift({ question: "", answer: "" }))}>
              <Plus className="size-3.5" /> Add
            </Button>
          }
        >
          {!p.answers.length && <p className="text-[13px] text-muted">Nothing yet. This fills up as Applyer meets new questions.</p>}
          <div className="space-y-4">
            {p.answers.map((a, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1.4fr_auto]">
                <div>
                  <Textarea value={a.question} onChange={(e) => up((x) => (x.answers[i].question = e.target.value))} className="min-h-16" placeholder="Question" />
                  {a.learned && (
                    <Badge tone="violet" className="mt-1.5">
                      <Sparkles className="size-3" /> Written by AI
                    </Badge>
                  )}
                </div>
                <Textarea value={a.answer} onChange={(e) => up((x) => ((x.answers[i].answer = e.target.value), (x.answers[i].learned = false)))} className="min-h-16" placeholder="Answer" />
                <Button variant="ghost" onClick={() => up((x) => void x.answers.splice(i, 1))} aria-label="Remove">
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
