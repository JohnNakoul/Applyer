"use client";

import { Field, Select, Toggle } from "./ui";
import type { CountryAuth, Profile, WorkCountry } from "@/lib/types";

const STATUS: Record<WorkCountry, string[]> = {
  US: [
    "US citizen",
    "US permanent resident (green card)",
    "TN eligible (Canadian or Mexican citizen)",
    "F-1 student (CPT / OPT eligible)",
    "H-1B",
    "Other US work visa",
    "Not currently authorized",
  ],
  Canada: [
    "Canadian citizen",
    "Canadian permanent resident",
    "Study permit (allowed to work)",
    "Post-graduation work permit (PGWP)",
    "Other Canadian work permit",
    "Not currently authorized",
  ],
};
const FLAG: Record<WorkCountry, string> = { US: "🇺🇸 United States", Canada: "🇨🇦 Canada" };

/** Work authorization, one card per country you're applying in. */
export function WorkAuthEditor({ value, onChange, countries }: { value: Profile["workAuth"]; onChange: (next: Profile["workAuth"]) => void; countries: WorkCountry[] }) {
  const set = (c: WorkCountry, patch: Partial<CountryAuth>) => onChange({ ...value, [c]: { ...value[c], ...patch } });
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {countries.map((c) => {
        const a = value[c];
        return (
          <div key={c} className="space-y-5 rounded-2xl border border-line bg-surface p-5">
            <div className="text-[15px] font-semibold">{FLAG[c]}</div>
            <Field label="Your status">
              <Select
                value={a.status}
                onChange={(e) => {
                  const status = e.target.value;
                  const citizenOrPR = /citizen$|permanent resident/i.test(status) && !/TN/.test(status);
                  // Sensible defaults for the toggles below; you can still change them.
                  set(c, status ? { status, authorized: citizenOrPR || /permit|PGWP|TN|OPT|H-1B|visa/i.test(status), ...(citizenOrPR ? { needsSponsorshipNow: false, needsSponsorshipFuture: false } : {}) } : { status });
                }}
                options={[{ value: "", label: "Choose…" }, ...STATUS[c].map((s) => ({ value: s, label: s }))]}
              />
            </Field>
            <Toggle checked={a.authorized} onChange={(v) => set(c, { authorized: v })} label="Authorized to work here" />
            <Toggle checked={a.needsSponsorshipNow} onChange={(v) => set(c, { needsSponsorshipNow: v })} label="Need visa sponsorship now" />
            <Toggle checked={a.needsSponsorshipFuture} onChange={(v) => set(c, { needsSponsorshipFuture: v })} label="Will need sponsorship in the future" description="Forms often ask this separately, e.g. once a student permit or TN ends." />
            <Toggle checked={a.relocate} onChange={(v) => set(c, { relocate: v })} label="Willing to relocate within this country" />
            {c === "US" && (
              <Field label="Security clearance">
                <Select
                  value={a.clearance || "None"}
                  onChange={(e) => set(c, { clearance: e.target.value })}
                  options={["None", "Public Trust", "Secret", "Top Secret", "Top Secret / SCI"].map((v) => ({ value: v, label: v }))}
                />
              </Field>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** The work countries from your search settings (Remote doesn't need its own card). */
export function workCountries(selected: string[] | undefined): WorkCountry[] {
  const list = (selected || []).filter((c): c is WorkCountry => c === "US" || c === "Canada");
  return list.length ? list : ["US", "Canada"];
}
