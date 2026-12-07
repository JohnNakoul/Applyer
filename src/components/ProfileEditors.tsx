"use client";

import { Plus, Trash2 } from "lucide-react";
import { DEGREES, FIELDS, SCHOOLS } from "@/lib/education";
import type { Education, Profile, ResumeItem } from "@/lib/types";
import { Button, Combobox, Field, Input, Select, Textarea } from "./ui";

const blankEdu = (): Education => ({ school: "", degree: "", field: "" });

/** Every school/degree you have or are working on (e.g. a bachelor's and a master's). */
export function EducationEditor({ value, onChange }: { value: Education[]; onChange: (next: Education[]) => void }) {
  const list = value.length ? value : [blankEdu()];
  const set = (i: number, patch: Partial<Education>) => onChange(list.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  return (
    <div className="space-y-3">
      {list.map((e, i) => (
        <div key={i} className="rounded-2xl border border-line bg-surface p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-[13px] font-semibold text-muted">{list.length > 1 ? `Education ${i + 1}` : "Education"}</span>
            {list.length > 1 && (
              <button type="button" onClick={() => onChange(list.filter((_, j) => j !== i))} className="rounded-lg p-1.5 text-faint hover:bg-subtle hover:text-rose-600" aria-label="Remove education">
                <Trash2 className="size-4" />
              </button>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="School" className="sm:col-span-2">
              <Combobox value={e.school} onChange={(v) => set(i, { school: v })} options={SCHOOLS} placeholder="Type or pick your school" />
            </Field>
            <Field label="Degree">
              <Combobox value={e.degree} onChange={(v) => set(i, { degree: v })} options={DEGREES} placeholder="Bachelor of Science" />
            </Field>
            <Field label="Field of study">
              <Combobox value={e.field} onChange={(v) => set(i, { field: v })} options={FIELDS} placeholder="Computer Science" />
            </Field>
            <Field label="Start">
              <Input value={e.startDate || ""} onChange={(x) => set(i, { startDate: x.target.value })} placeholder="Sept 2022" />
            </Field>
            <Field label="Graduation (or expected)">
              <Input value={e.endDate || ""} onChange={(x) => set(i, { endDate: x.target.value })} placeholder="May 2026" />
            </Field>
            <Field label="GPA" hint="Optional">
              <Input value={e.gpa || ""} onChange={(x) => set(i, { gpa: x.target.value })} placeholder="3.7/4.0" />
            </Field>
            <Field label="Location" hint="Optional">
              <Input value={e.location || ""} onChange={(x) => set(i, { location: x.target.value })} placeholder="Montréal, QC" />
            </Field>
          </div>
        </div>
      ))}
      <Button variant="secondary" className="w-full" onClick={() => onChange([...list, blankEdu()])}>
        <Plus className="size-4" /> Add another degree
      </Button>
    </div>
  );
}

const uid = () => Math.random().toString(36).slice(2, 10);
export const blankExperience = (): ResumeItem => ({ id: uid(), kind: "experience", title: "", organization: "", location: "", startDate: "", endDate: "", bullets: [], technologies: [], onMainResume: true });

/** Jobs and internships. These are what application forms get for "work experience" and what the resume is built from. */
export function ExperienceEditor({ value, onChange }: { value: ResumeItem[]; onChange: (next: ResumeItem[]) => void }) {
  const set = (i: number, patch: Partial<ResumeItem>) => onChange(value.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  return (
    <div className="space-y-3">
      {value.map((e, i) => (
        <div key={e.id} className="rounded-2xl border border-line bg-surface p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="truncate text-[13px] font-semibold text-muted">{e.organization || e.title || `Experience ${i + 1}`}</span>
            <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="rounded-lg p-1.5 text-faint hover:bg-subtle hover:text-rose-600" aria-label="Remove experience">
              <Trash2 className="size-4" />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Company">
              <Input value={e.organization || ""} onChange={(x) => set(i, { organization: x.target.value })} placeholder="Shopify" />
            </Field>
            <Field label="Job title">
              <Input value={e.title} onChange={(x) => set(i, { title: x.target.value })} placeholder="Software Engineer Intern" />
            </Field>
            <Field label="Start">
              <Input value={e.startDate || ""} onChange={(x) => set(i, { startDate: x.target.value })} placeholder="May 2025" />
            </Field>
            <Field label="End">
              <Input value={e.endDate || ""} onChange={(x) => set(i, { endDate: x.target.value })} placeholder="Aug 2025 or Present" />
            </Field>
            <Field label="Location" className="sm:col-span-2">
              <Input value={e.location || ""} onChange={(x) => set(i, { location: x.target.value })} placeholder="Montréal, QC" />
            </Field>
            <Field label="What you did" hint="One point per line. The AI tailors these for each job." className="sm:col-span-2">
              <Textarea
                value={e.bullets.join("\n")}
                onChange={(x) => set(i, { bullets: x.target.value.split("\n") })}
                onBlur={() => set(i, { bullets: e.bullets.map((b) => b.replace(/^\s*[•\-*]\s*/, "").trim()).filter(Boolean) })}
                placeholder={"Built …\nImproved … by 40%"}
              />
            </Field>
          </div>
        </div>
      ))}
      <Button variant="secondary" className="w-full" onClick={() => onChange([...value, blankExperience()])}>
        <Plus className="size-4" /> {value.length ? "Add another job" : "Add a job or internship"}
      </Button>
    </div>
  );
}

const DECLINE = "Decline to self-identify";
/** Your answers to the voluntary questions; Applyer maps them to whatever wording each form uses. */
const EEO: { key: keyof Profile["eeo"]; label: string; options: string[] }[] = [
  { key: "gender", label: "Gender", options: [DECLINE, "Male", "Female", "Non-binary"] },
  { key: "transgender", label: "Do you identify as transgender?", options: [DECLINE, "No", "Yes"] },
  { key: "sexualOrientation", label: "Sexual orientation", options: [DECLINE, "Heterosexual / straight", "Gay or lesbian", "Bisexual", "Queer", "Asexual", "Another orientation"] },
  { key: "race", label: "Race / ethnicity", options: [DECLINE, "Asian", "East Asian", "South Asian", "Southeast Asian", "Black or African American", "Hispanic or Latino", "Middle Eastern or North African", "White", "Native American or Alaska Native", "Native Hawaiian or Other Pacific Islander", "Two or More Races"] },
  { key: "hispanicLatino", label: "Hispanic or Latino", options: [DECLINE, "Yes", "No"] },
  { key: "veteran", label: "Veteran / military status", options: ["I am not a veteran", "I identify as a protected veteran", "I am a veteran, but not a protected veteran", "I am on active duty or in the reserves", DECLINE] },
  { key: "disability", label: "Disability", options: ["I do not want to answer", "No, I do not have a disability", "Yes, I have a disability (or previously had a disability)"] },
];

export function EeoEditor({ value, onChange }: { value: Profile["eeo"]; onChange: (next: Profile["eeo"]) => void }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {EEO.map((q) => {
        const cur = value[q.key] || q.options[0];
        const options = q.options.includes(cur) ? q.options : [cur, ...q.options];
        return (
          <Field key={q.key} label={q.label}>
            <Select value={cur} onChange={(e) => onChange({ ...value, [q.key]: e.target.value })} options={options.map((o) => ({ value: o, label: o }))} />
          </Field>
        );
      })}
    </div>
  );
}
