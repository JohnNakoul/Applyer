"use client";

import { Briefcase, ExternalLink, EyeOff, Radar, Search, Send, Undo2 } from "lucide-react";
import { useEffect, useState } from "react";
import { send, toast, useApi } from "@/components/hooks";
import { Badge, Button, Card, cx, Empty, Input, PageHeader, StatusBadge, timeAgo } from "@/components/ui";

type Job = {
  id: string;
  source: string;
  company_name: string;
  title: string;
  location: string | null;
  url: string;
  ats: string | null;
  job_type: string | null;
  posted_at: string | null;
  discovered_at: string;
  status: string;
  match_reason: string | null;
  application_id: number | null;
  application_status: string | null;
};

const TABS = [
  { value: "matched", label: "Matching" },
  { value: "ignored", label: "Filtered out" },
  { value: "all", label: "All" },
];

const ATS_LABEL: Record<string, { label: string; auto: boolean }> = {
  greenhouse: { label: "Greenhouse", auto: true },
  lever: { label: "Lever", auto: true },
  ashby: { label: "Ashby", auto: true },
  workday: { label: "Workday (beta)", auto: true },
  other: { label: "Other site", auto: false },
};

export default function Jobs() {
  const [tab, setTab] = useState("matched");
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);
  const { data, reload } = useApi<{ rows: Job[]; counts: { status: string; n: number }[]; total: number }>(
    `/api/jobs?status=${tab}&q=${encodeURIComponent(debounced)}`,
    { poll: 15000 },
  );
  const count = (s: string) => (s === "all" ? data?.total : data?.counts.find((c) => c.status === s)?.n) ?? 0;

  const act = async (id: string, action: string, msg: string) => {
    try {
      await send(`/api/jobs/${encodeURIComponent(id)}`, "POST", { action });
      toast(msg);
      reload();
    } catch (e) {
      toast(String(e), "error");
    }
  };

  return (
    <>
      <PageHeader
        title="Jobs"
        description="Postings found from your companies' job boards and the SimplifyJobs internship / new-grad lists."
        actions={
          <Button variant="secondary" onClick={async () => (await send("/api/run", "POST", { type: "discover" }), toast("Searching for new jobs…"))}>
            <Radar className="size-4" /> Find jobs now
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex rounded-lg border border-violet-100 bg-white p-0.5">
          {TABS.map((t) => (
            <button
              key={t.value}
              onClick={() => setTab(t.value)}
              className={cx("rounded-md px-3 py-1.5 text-[13px] font-medium", tab === t.value ? "bg-[#1b1236] text-white" : "text-violet-900/70 hover:text-violet-950")}
            >
              {t.label} <span className="opacity-60">{count(t.value).toLocaleString()}</span>
            </button>
          ))}
        </div>
        <div className="relative w-72">
          <Search className="absolute left-3 top-2.5 size-4 text-violet-900/40" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search company or role" className="pl-9" />
        </div>
      </div>

      <Card className="overflow-hidden [&>div]:p-0">
        {!data?.rows.length ? (
          <Empty icon={<Briefcase className="size-8" />} title={tab === "matched" ? "No matching jobs yet" : "Nothing here"}>
            Press “Find jobs now”, or widen your search in Settings.
          </Empty>
        ) : (
          <ul className="divide-y divide-violet-50">
            {data.rows.map((j) => {
              const ats = ATS_LABEL[j.ats || "other"] ?? ATS_LABEL.other;
              return (
                <li key={j.id} className="flex flex-wrap items-center gap-4 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-violet-950">{j.title}</span>
                      {j.job_type === "intern" && <Badge color="blue">Intern</Badge>}
                      {j.job_type === "new_grad" && <Badge color="indigo">New grad</Badge>}
                    </div>
                    <div className="truncate text-[13px] text-violet-900/60">
                      {j.company_name} · {j.location || "n/a"} · posted {timeAgo(j.posted_at || j.discovered_at)}
                    </div>
                    {j.status === "ignored" && j.match_reason && <div className="text-xs text-violet-900/40">Filtered: {j.match_reason}</div>}
                  </div>
                  <Badge color={ats.auto ? "green" : "gray"}>{ats.auto ? `Auto · ${ats.label}` : "Manual apply"}</Badge>
                  {j.application_status && <StatusBadge status={j.application_status} />}
                  <div className="flex gap-1.5">
                    <a href={j.url} target="_blank" rel="noreferrer">
                      <Button size="sm" variant="ghost" title="Open posting">
                        <ExternalLink className="size-3.5" />
                      </Button>
                    </a>
                    {j.status === "ignored" ? (
                      <Button size="sm" variant="ghost" onClick={() => act(j.id, "restore", "Moved to matching")} title="Restore">
                        <Undo2 className="size-3.5" />
                      </Button>
                    ) : (
                      !j.application_status && (
                        <Button size="sm" variant="ghost" onClick={() => act(j.id, "ignore", "Hidden")} title="Not interested">
                          <EyeOff className="size-3.5" />
                        </Button>
                      )
                    )}
                    {(!j.application_status || ["failed", "declined", "skipped"].includes(j.application_status)) && (
                      <Button size="sm" variant="secondary" onClick={() => act(j.id, "apply", "Queued: tailoring and applying…")}>
                        <Send className="size-3.5" /> Apply
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
