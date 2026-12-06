"use client";

import { ArrowLeft, ArrowRight, Check, Plus, Rocket, Search, X, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { confetti, send, toast } from "@/components/hooks";
import { Button, cx, Input, TagInput } from "@/components/ui";
import { CATALOG, companiesForTracks, MAJORS } from "@/lib/catalog";
import type { Settings } from "@/lib/types";

type JobType = Settings["search"]["jobTypes"][number];
type Country = Settings["search"]["countries"][number];

const STEPS = ["Your major", "What you want", "Where to apply", "Your companies"];
const AUTO = new Set(["greenhouse", "lever", "ashby", "workday"]);

export default function Onboarding() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [majorId, setMajorId] = useState("cs");
  const [customMajor, setCustomMajor] = useState("");
  const major = MAJORS.find((m) => m.id === majorId)!;
  const [jobTypes, setJobTypes] = useState<JobType[]>(["intern", "new_grad"]);
  const [keywords, setKeywords] = useState<string[]>(major.roleKeywords);
  const [countries, setCountries] = useState<Country[]>(["US", "Canada"]);
  const [tracks, setTracks] = useState<string[]>([major.tracks[0].id]);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [q, setQ] = useState("");
  const [saving, setSaving] = useState(false);

  const chooseMajor = (id: string) => {
    const m = MAJORS.find((x) => x.id === id)!;
    setMajorId(id);
    setKeywords(m.roleKeywords);
    setTracks([m.tracks[0].id]);
    setPicked(null);
  };

  const trackCompanies = useMemo(() => {
    const ids = tracks.includes("everything") ? major.tracks.map((t) => t.id) : tracks;
    return companiesForTracks(major, ids);
  }, [major, tracks]);
  const companies = picked ?? trackCompanies;

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const canNext = [majorId !== "other" || customMajor.trim().length > 1, jobTypes.length > 0 && countries.length > 0 && keywords.length > 0, tracks.length > 0, true][step];

  const finish = async () => {
    setSaving(true);
    try {
      await send("/api/career", "POST", { major: majorId, customMajor, tracks, jobTypes, roleKeywords: keywords, countries, companies });
      confetti();
      toast("You're set up. Next: import your resume.");
      router.push("/resume");
    } catch (e) {
      toast(String(e), "error");
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-8 flex items-center gap-3">
        <div className="brand-gradient flex size-10 items-center justify-center rounded-xl shadow-lg shadow-fuchsia-500/30">
          <Rocket className="size-5 text-white" />
        </div>
        <div className="font-display text-xl font-bold text-violet-950">Applyer</div>
        <button onClick={() => router.push("/")} className="ml-auto text-sm text-violet-900/50 hover:text-violet-900">
          Skip for now
        </button>
      </div>

      {/* progress */}
      <div className="mb-8 flex gap-2">
        {STEPS.map((s, i) => (
          <div key={s} className="flex-1">
            <div className={cx("h-1.5 rounded-full transition-all", i <= step ? "brand-gradient" : "bg-violet-100")} />
            <div className={cx("mt-2 text-xs font-semibold", i === step ? "text-violet-950" : "text-violet-900/40")}>{s}</div>
          </div>
        ))}
      </div>

      <div key={step} className="pop-in rounded-3xl border border-violet-100 bg-white p-8 shadow-[0_20px_60px_-30px_rgba(76,29,149,0.35)]">
        {step === 0 && (
          <>
            <h1 className="font-display text-3xl font-bold text-violet-950">What do you study?</h1>
            <p className="mt-2 text-violet-900/60">This picks the roles, keywords and companies that make sense for you. You can change everything later.</p>
            <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3">
              {MAJORS.map((m) => (
                <button
                  key={m.id}
                  onClick={() => chooseMajor(m.id)}
                  className={cx(
                    "flex items-center gap-3 rounded-2xl border-2 p-4 text-left transition-all hover:-translate-y-0.5",
                    majorId === m.id ? "border-fuchsia-400 bg-gradient-to-br from-violet-50 to-fuchsia-50 shadow-md" : "border-violet-100 hover:border-violet-200",
                  )}
                >
                  <span className="text-2xl">{m.emoji}</span>
                  <span className="text-sm font-semibold leading-snug text-violet-950">{m.label}</span>
                </button>
              ))}
            </div>
            {majorId === "other" && (
              <div className="mt-5 max-w-md">
                <label className="mb-1.5 block text-sm font-semibold text-violet-950">Your major</label>
                <Input value={customMajor} onChange={(e) => setCustomMajor(e.target.value)} placeholder="e.g. Architecture, Psychology, Nursing" autoFocus />
              </div>
            )}
          </>
        )}

        {step === 1 && (
          <>
            <h1 className="font-display text-3xl font-bold text-violet-950">What are you looking for?</h1>
            <p className="mt-2 text-violet-900/60">Pick every level that fits. Applyer only applies to job titles containing one of your role keywords.</p>
            <div className="mt-6 space-y-6">
              <div>
                <div className="mb-2 text-sm font-semibold text-violet-950">Level</div>
                <div className="flex flex-wrap gap-2">
                  {([
                    ["intern", "Internships & co-op"],
                    ["new_grad", "New grad / entry level"],
                    ["any", "Any level"],
                  ] as const).map(([v, label]) => (
                    <Chip key={v} on={jobTypes.includes(v)} onClick={() => setJobTypes(toggle(jobTypes, v))}>
                      {label}
                    </Chip>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-2 text-sm font-semibold text-violet-950">Role keywords</div>
                <TagInput value={keywords} onChange={setKeywords} placeholder="Add a role, press Enter" />
              </div>
              <div>
                <div className="mb-2 text-sm font-semibold text-violet-950">Where</div>
                <div className="flex flex-wrap gap-2">
                  {([
                    ["US", "🇺🇸 United States"],
                    ["Canada", "🇨🇦 Canada"],
                    ["Remote", "🏠 Remote"],
                  ] as const).map(([v, label]) => (
                    <Chip key={v} on={countries.includes(v)} onClick={() => setCountries(toggle(countries, v))}>
                      {label}
                    </Chip>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h1 className="font-display text-3xl font-bold text-violet-950">I&apos;m applying to…</h1>
            <p className="mt-2 text-violet-900/60">Choose one or more. You&apos;ll see and edit the full company list next.</p>
            <div className="mt-6 grid gap-3 md:grid-cols-2">
              {major.tracks.map((t) => {
                const on = tracks.includes(t.id);
                const n = t.everything ? null : companiesForTracks(major, [t.id]).length;
                return (
                  <button
                    key={t.id}
                    onClick={() => {
                      setPicked(null);
                      setTracks(t.everything ? (on ? [] : ["everything"]) : toggle(tracks.filter((x) => x !== "everything"), t.id));
                    }}
                    className={cx(
                      "relative rounded-2xl border-2 p-5 text-left transition-all hover:-translate-y-0.5",
                      on ? "border-fuchsia-400 bg-gradient-to-br from-violet-50 via-fuchsia-50 to-orange-50 shadow-md" : "border-violet-100 hover:border-violet-200",
                      t.everything && "md:col-span-2",
                    )}
                  >
                    {on && (
                      <span className="brand-gradient absolute right-4 top-4 flex size-6 items-center justify-center rounded-full text-white">
                        <Check className="size-3.5" />
                      </span>
                    )}
                    <div className="flex items-center gap-2 font-display text-lg font-bold text-violet-950">
                      {t.everything && <Zap className="size-5 text-orange-500" />} {t.label}
                    </div>
                    <div className="mt-1 text-sm text-violet-900/60">{t.description}</div>
                    <div className="mt-3 text-xs font-semibold text-fuchsia-700">
                      {t.everything ? "Applies broadly: your selected companies plus any matching posting it finds" : `${n} companies`}
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {step === 3 && (
          <CompanyStep
            companies={companies}
            setCompanies={(c) => setPicked(c)}
            everything={tracks.includes("everything")}
            q={q}
            setQ={setQ}
          />
        )}

        <div className="mt-8 flex items-center justify-between">
          <Button variant="ghost" onClick={() => setStep(step - 1)} disabled={step === 0}>
            <ArrowLeft className="size-4" /> Back
          </Button>
          {step < STEPS.length - 1 ? (
            <Button onClick={() => setStep(step + 1)} disabled={!canNext}>
              Continue <ArrowRight className="size-4" />
            </Button>
          ) : (
            <Button onClick={finish} loading={saving}>
              Start applying <Rocket className="size-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cx(
        "rounded-full border-2 px-4 py-2 text-sm font-semibold transition-all",
        on ? "border-transparent brand-gradient text-white shadow-md shadow-fuchsia-500/20" : "border-violet-100 text-violet-900/70 hover:border-violet-200",
      )}
    >
      {children}
    </button>
  );
}

function CompanyStep({ companies, setCompanies, everything, q, setQ }: { companies: string[]; setCompanies: (c: string[]) => void; everything: boolean; q: string; setQ: (s: string) => void }) {
  const [adding, setAdding] = useState("");
  const all = useMemo(() => CATALOG.map((c) => c.name).sort((a, b) => a.localeCompare(b)), []);
  const shown = companies.filter((c) => c.toLowerCase().includes(q.toLowerCase()));
  const info = (n: string) => CATALOG.find((c) => c.name === n);
  const autoCount = companies.filter((n) => AUTO.has(info(n)?.ats ?? "")).length;

  const add = () => {
    const name = all.find((n) => n.toLowerCase() === adding.trim().toLowerCase());
    if (!name) return toast("Pick a company from the list. You can add any other company later on the Companies page.", "error");
    if (!companies.includes(name)) setCompanies([...companies, name]);
    setAdding("");
  };

  return (
    <>
      <h1 className="font-display text-3xl font-bold text-violet-950">Your company list</h1>
      <p className="mt-2 text-violet-900/60">
        {companies.length} companies selected. {autoCount} can be applied to automatically; the rest have their own career sites, so those land in &ldquo;Needs you&rdquo; with your tailored resume ready.
        {everything && " With Everything on, Applyer also applies to matching jobs at companies outside this list."}
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <div className="relative w-64">
          <Search className="absolute left-3 top-2.5 size-4 text-violet-300" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter" className="pl-9" />
        </div>
        <div className="flex gap-2">
          <Input list="catalog" value={adding} onChange={(e) => setAdding(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="Add a company…" className="w-56" />
          <datalist id="catalog">{all.filter((n) => !companies.includes(n)).map((n) => <option key={n} value={n} />)}</datalist>
          <Button variant="secondary" onClick={add}>
            <Plus className="size-4" /> Add
          </Button>
        </div>
      </div>
      <div className="mt-5 flex max-h-[380px] flex-wrap gap-2 overflow-y-auto">
        {shown.map((n) => {
          const auto = AUTO.has(info(n)?.ats ?? "");
          return (
            <span key={n} className={cx("inline-flex items-center gap-1.5 rounded-full border py-1.5 pl-3 pr-1.5 text-sm font-medium", auto ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-violet-100 bg-violet-50/60 text-violet-900")}>
              {auto && <Zap className="size-3.5 text-emerald-500" />}
              {n}
              <button onClick={() => setCompanies(companies.filter((x) => x !== n))} className="rounded-full p-0.5 text-violet-900/40 hover:bg-white hover:text-rose-600" aria-label={`Remove ${n}`}>
                <X className="size-3.5" />
              </button>
            </span>
          );
        })}
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-violet-900/50">
        <Zap className="size-3.5 text-emerald-500" /> = auto-apply supported
      </p>
    </>
  );
}
