"use client";

import { Plus, Save, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { send, toast, useApi } from "@/components/hooks";
import { Badge, Button, Card, Field, Input, PageHeader, Select, Textarea, Toggle } from "@/components/ui";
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

  if (!data) return <div className="text-sm text-violet-900/60">Loading…</div>;
  const p = data;
  const up = (fn: (p: Profile) => void) => {
    setData((d) => {
      if (!d) return d;
      const c = structuredClone(d);
      fn(c);
      return c;
    });
    setDirty(true);
  };
  const save = async () => {
    setSaving(true);
    try {
      await send("/api/profile", "PUT", data);
      setDirty(false);
      toast("Profile saved");
    } catch (e) {
      toast(String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  const text = (label: string, get: string | undefined, set: (x: Profile, v: string) => void, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label}>
      <Input value={get || ""} onChange={(e) => up((x) => set(x, e.target.value))} {...props} />
    </Field>
  );

  return (
    <>
      <PageHeader
        title="Profile"
        description="Everything an application form might ask. Applyer answers from here first, then uses AI for anything new."
        actions={
          <Button onClick={save} loading={saving} disabled={!dirty}>
            <Save className="size-4" /> {dirty ? "Save changes" : "Saved"}
          </Button>
        }
      />
      <div className="space-y-6">
        <Card title="Contact">
          <div className="grid gap-4 md:grid-cols-3">
            {text("First name", p.firstName, (x, v) => (x.firstName = v))}
            {text("Last name", p.lastName, (x, v) => (x.lastName = v))}
            {text("Preferred name", p.preferredName, (x, v) => (x.preferredName = v), { placeholder: "optional" })}
            {text("Email", p.email, (x, v) => (x.email = v), { type: "email" })}
            {text("Phone", p.phone, (x, v) => (x.phone = v), { type: "tel", placeholder: "+1 555 123 4567" })}
            {text("Pronouns", p.pronouns, (x, v) => (x.pronouns = v), { placeholder: "optional" })}
            {text("Street address", p.address.street, (x, v) => (x.address.street = v))}
            {text("City", p.address.city, (x, v) => (x.address.city = v))}
            {text("State / Province", p.address.region, (x, v) => (x.address.region = v))}
            {text("Postal code", p.address.postalCode, (x, v) => (x.address.postalCode = v))}
            {text("Country", p.address.country, (x, v) => (x.address.country = v))}
          </div>
        </Card>

        <Card title="Links">
          <div className="grid gap-4 md:grid-cols-2">
            {text("LinkedIn", p.links.linkedin, (x, v) => (x.links.linkedin = v), { placeholder: "https://linkedin.com/in/…" })}
            {text("GitHub", p.links.github, (x, v) => (x.links.github = v), { placeholder: "https://github.com/…" })}
            {text("Portfolio / website", p.links.portfolio, (x, v) => (x.links.portfolio = v))}
            {text("Other", p.links.other, (x, v) => (x.links.other = v))}
          </div>
        </Card>

        <Card title="Education" description="Used for school / degree / graduation date questions." actions={<Button size="sm" variant="ghost" onClick={() => up((x) => x.education.push({ school: "", degree: "", field: "" }))}><Plus className="size-3.5" /> Add</Button>}>
          {!p.education.length && <p className="text-[13px] text-violet-900/60">Filled automatically when you import your resume.</p>}
          <div className="space-y-4">
            {p.education.map((e, i) => (
              <div key={i} className="grid gap-3 md:grid-cols-[2fr_1.5fr_1.5fr_0.7fr_1fr_1fr_auto]">
                {text("School", e.school, (x, v) => (x.education[i].school = v))}
                {text("Degree", e.degree, (x, v) => (x.education[i].degree = v), { placeholder: "Bachelor of Science" })}
                {text("Field", e.field, (x, v) => (x.education[i].field = v), { placeholder: "Computer Science" })}
                {text("GPA", e.gpa, (x, v) => (x.education[i].gpa = v))}
                {text("Start", e.startDate, (x, v) => (x.education[i].startDate = v), { placeholder: "Sep 2023" })}
                {text("Graduation", e.endDate, (x, v) => (x.education[i].endDate = v), { placeholder: "May 2027" })}
                <Button size="sm" variant="ghost" className="self-end" onClick={() => up((x) => x.education.splice(i, 1))}>
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Work authorization" description="Answered per job, based on the job's country.">
            <div className="space-y-4">
              <Toggle checked={p.workAuth.authorizedUS} onChange={(v) => up((x) => (x.workAuth.authorizedUS = v))} label="Authorized to work in the US" />
              <Toggle checked={p.workAuth.needsSponsorshipUS} onChange={(v) => up((x) => (x.workAuth.needsSponsorshipUS = v))} label="Will need sponsorship in the US (now or future)" />
              <Toggle checked={p.workAuth.authorizedCanada} onChange={(v) => up((x) => (x.workAuth.authorizedCanada = v))} label="Authorized to work in Canada" />
              <Toggle checked={p.workAuth.needsSponsorshipCanada} onChange={(v) => up((x) => (x.workAuth.needsSponsorshipCanada = v))} label="Will need sponsorship in Canada" />
              {text("Citizenship", p.workAuth.citizenship, (x, v) => (x.workAuth.citizenship = v), { placeholder: "e.g. Canadian" })}
            </div>
          </Card>

          <Card title="Availability & preferences">
            <div className="space-y-4">
              {text("Earliest start date", p.availability.earliestStart, (x, v) => (x.availability.earliestStart = v), { placeholder: "May 2027" })}
              <Toggle checked={p.availability.willingToRelocate} onChange={(v) => up((x) => (x.availability.willingToRelocate = v))} label="Willing to relocate" />
              {text("Salary expectation", p.salaryExpectation, (x, v) => (x.salaryExpectation = v), { placeholder: "e.g. Open / market rate" })}
              {text("How did you hear about us (default)", p.howDidYouHear, (x, v) => (x.howDidYouHear = v))}
            </div>
          </Card>
        </div>

        <Card title="Voluntary self-identification (EEO)" description="US forms ask these. Declining is always an option and doesn't affect your application.">
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="Gender"><Select value={p.eeo.gender} onChange={(e) => up((x) => (x.eeo.gender = e.target.value))} options={opts(EEO.gender)} /></Field>
            <Field label="Race / ethnicity"><Select value={p.eeo.race} onChange={(e) => up((x) => (x.eeo.race = e.target.value))} options={opts(EEO.race)} /></Field>
            <Field label="Hispanic or Latino"><Select value={p.eeo.hispanicLatino} onChange={(e) => up((x) => (x.eeo.hispanicLatino = e.target.value))} options={opts(EEO.hispanicLatino)} /></Field>
            <Field label="Veteran status"><Select value={p.eeo.veteran} onChange={(e) => up((x) => (x.eeo.veteran = e.target.value))} options={opts(EEO.veteran)} /></Field>
            <Field label="Disability"><Select value={p.eeo.disability} onChange={(e) => up((x) => (x.eeo.disability = e.target.value))} options={opts(EEO.disability)} /></Field>
          </div>
        </Card>

        <Card title="Site accounts" description="Workday (and some other portals) need an account per company. Applyer signs in or creates one with your email and this password.">
          <div className="max-w-sm">
            {text("Account password", p.accountPassword, (x, v) => (x.accountPassword = v), { type: "password", autoComplete: "new-password" })}
          </div>
          <p className="mt-2 text-xs text-violet-900/60">Stored only on this computer (data/applyer.db). Use a password you don&apos;t use anywhere important.</p>
        </Card>

        <Card
          title="Answer bank"
          description="Reusable answers to custom questions. Answers the AI writes during applications are saved here (marked AI) so you can review or correct them."
          actions={<Button size="sm" variant="ghost" onClick={() => up((x) => x.answers.unshift({ question: "", answer: "" }))}><Plus className="size-3.5" /> Add</Button>}
        >
          {!p.answers.length && <p className="text-[13px] text-violet-900/60">Empty for now. It fills up as Applyer meets new questions.</p>}
          <div className="space-y-3">
            {p.answers.map((a, i) => (
              <div key={i} className="grid gap-3 md:grid-cols-[1fr_1.4fr_auto]">
                <div className="relative">
                  <Textarea value={a.question} onChange={(e) => up((x) => (x.answers[i].question = e.target.value))} className="min-h-16" placeholder="Question" />
                  {a.learned && (
                    <Badge color="violet" className="absolute right-2 top-2">
                      <Sparkles className="size-3" /> AI
                    </Badge>
                  )}
                </div>
                <Textarea value={a.answer} onChange={(e) => up((x) => ((x.answers[i].answer = e.target.value), (x.answers[i].learned = false)))} className="min-h-16" placeholder="Answer" />
                <Button size="sm" variant="ghost" onClick={() => up((x) => x.answers.splice(i, 1))}>
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
