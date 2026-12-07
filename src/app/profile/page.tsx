"use client";

import { Plus, Save, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { send, toast, useApi } from "@/components/hooks";
import { Badge, Button, Card, Field, Input, Loading, PageHeader, Textarea, Toggle } from "@/components/ui";
import { EducationEditor, EeoEditor } from "@/components/ProfileEditors";
import { WorkAuthEditor, workCountries } from "@/components/WorkAuthEditor";
import type { Profile, Settings } from "@/lib/types";


export default function ProfilePage() {
  const { data, setData } = useApi<Profile>("/api/profile");
  const { data: settings } = useApi<Settings>("/api/settings");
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

        <Card title="Education" description="Every degree you have or are working on. Pick from the lists or type your own.">
          <EducationEditor value={p.education} onChange={(list) => up((x) => (x.education = list))} />
        </Card>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Availability">
            <div className="space-y-5">
              {text("Earliest start date", p.availability.earliestStart, (x, v) => (x.availability.earliestStart = v), { placeholder: "May 2027" })}
              <Toggle checked={p.availability.willingToRelocate} onChange={(v) => up((x) => (x.availability.willingToRelocate = v))} label="Willing to relocate" />
              {text("Salary expectation", p.salaryExpectation, (x, v) => (x.salaryExpectation = v), { placeholder: "Open" })}
              {text("How did you hear about us (default answer)", p.howDidYouHear, (x, v) => (x.howDidYouHear = v))}
            </div>
          </Card>
          <Card title="Citizenship">
            <div className="space-y-3">
              {text("Countries of citizenship", p.workAuth.citizenship, (x, v) => (x.workAuth.citizenship = v), { placeholder: "e.g. Canada" })}
              <p className="text-xs leading-relaxed text-muted">Used for questions like &ldquo;What is your citizenship?&rdquo;. Country-specific answers are below.</p>
            </div>
          </Card>

        </div>

        <Card title="Work authorization" description="Set it for each country you apply in. Applyer answers based on where each job is.">
          <WorkAuthEditor value={p.workAuth} onChange={(w) => up((x) => (x.workAuth = w))} countries={workCountries(settings?.search.countries)} />
        </Card>

        <Card title="Voluntary self-identification" description="Asked on most US forms (gender, race, veteran, disability, LGBTQ+). Declining never affects your application.">
          <EeoEditor value={p.eeo} onChange={(v) => up((x) => (x.eeo = v))} />
        </Card>

        <Card
          title="Job-site sign-ins"
          description="Workday, Amazon, Oracle and similar sites need an account. The Chrome extension signs in (or creates the account) for you with these, so you never type them again."
          actions={
            <Button size="sm" variant="ghost" onClick={() => up((x) => void (x.siteLogins = [...(x.siteLogins || []), { site: "", email: x.email, password: "" }]))}>
              <Plus className="size-3.5" /> Add a site
            </Button>
          }
        >
          <div className="space-y-4">
            <div className="max-w-sm">{text("Default password (every other site)", p.accountPassword, (x, v) => (x.accountPassword = v), { type: "password", autoComplete: "new-password" })}</div>
            {(p.siteLogins || []).map((l, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
                <Input value={l.site} onChange={(e) => up((x) => (x.siteLogins![i].site = e.target.value))} placeholder="Site, e.g. myworkdayjobs.com" aria-label="Site" />
                <Input value={l.email} onChange={(e) => up((x) => (x.siteLogins![i].email = e.target.value))} placeholder="Email" aria-label="Email" />
                <Input type="password" value={l.password} onChange={(e) => up((x) => (x.siteLogins![i].password = e.target.value))} placeholder="Password" aria-label="Password" autoComplete="new-password" />
                <Button variant="ghost" onClick={() => up((x) => void x.siteLogins!.splice(i, 1))} aria-label="Remove">
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
            <p className="text-xs leading-relaxed text-muted">
              Tip: &ldquo;myworkdayjobs.com&rdquo; covers every Workday company (each one keeps its own account, created with the same email and password). Use a password you don&apos;t use anywhere important. Sites that email a code on every sign-in still need you once.
            </p>
          </div>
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
