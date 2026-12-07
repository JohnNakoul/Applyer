"use client";

import { Briefcase, ExternalLink, EyeOff, Radar, Search, Send, Undo2, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import { send, toast, useApi } from "@/components/hooks";
import { Badge, Button, Card, Empty, IconButton, Input, Loading, PageHeader, Segmented, StatusBadge, timeAgo } from "@/components/ui";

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
  application_status: string | null;
};

const HOW: Record<string, { label: string; auto: boolean }> = {
  greenhouse: { label: "Auto-apply", auto: true },
  lever: { label: "Auto-apply", auto: true },
  ashby: { label: "Auto-apply", auto: true },
  workday: { label: "Auto-apply (beta)", auto: true },
  linkedin: { label: "LinkedIn Easy Apply", auto: true },
  portal: { label: "Needs sign-in", auto: true },
  other: { label: "Company site", auto: false },
};

export default function Jobs() {
  const [tab, setTab] = useState<"matched" | "ignored" | "all">("matched");
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);
  const { data: status } = useApi<{ worker: { busy: boolean } }>("/api/status", { poll: 30000 });
  const { data, reload } = useApi<{ rows: Job[]; counts: { status: string; n: number }[]; total: number }>(`/api/jobs?status=${tab}&q=${encodeURIComponent(debounced)}`, { poll: 60000 });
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
        description="Postings Applyer found for you."
        actions={
          <Button variant="secondary" onClick={async () => (await send("/api/run", "POST", { type: "discover" }), toast("Looking for new jobs…"))}>
            <Radar className="size-4" /> Find jobs now
          </Button>
        }
      />
      <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "matched", label: `Matching ${count("matched")}` },
            { value: "ignored", label: `Filtered ${count("ignored")}` },
            { value: "all", label: "All" },
          ]}
        />
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3.5 top-3 size-4 text-faint" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search company or role" className="pl-10" />
        </div>
      </div>

      {!data ? (
        <Loading />
      ) : !data.rows.length ? (
        <Card>
          <Empty icon={<Briefcase className="size-5" />} title={tab === "matched" ? "No matching jobs yet" : "Nothing here"}>
            {status?.worker.busy
              ? "Applyer is searching right now. The first search checks thousands of postings and can take 10 to 20 minutes; jobs appear here when it's done. You can leave this page."
              : "Press Find jobs now, or widen your search in Settings."}
          </Empty>
        </Card>
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {data.rows.map((j) => {
              const how = HOW[j.ats || "other"] ?? HOW.other;
              const canApply = !j.application_status || ["failed", "declined", "skipped"].includes(j.application_status);
              return (
                <li key={j.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-2">
                      <span className="text-sm font-medium leading-snug">{j.title}</span>
                    </div>
                    <div className="mt-0.5 truncate text-[13px] text-muted">
                      {j.company_name} · {j.location || "Location not listed"} · {timeAgo(j.posted_at || j.discovered_at)}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {j.job_type === "intern" && <Badge tone="accent">Internship</Badge>}
                      {j.job_type === "new_grad" && <Badge tone="accent">New grad</Badge>}
                      <Badge tone={how.auto ? "green" : "neutral"}>
                        {how.auto && <Zap className="size-3" />}
                        {how.label}
                      </Badge>
                      {j.application_status && <StatusBadge status={j.application_status} />}
                    </div>
                    {j.status === "ignored" && j.match_reason && <div className="mt-1.5 text-xs text-faint">Filtered out: {j.match_reason}</div>}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <a href={j.url} target="_blank" rel="noreferrer">
                      <IconButton label="Open posting">
                        <ExternalLink className="size-4" />
                      </IconButton>
                    </a>
                    {j.status === "ignored" ? (
                      <IconButton label="Move back to matching" onClick={() => act(j.id, "restore", "Moved back")}>
                        <Undo2 className="size-4" />
                      </IconButton>
                    ) : (
                      !j.application_status && (
                        <IconButton label="Not interested" onClick={() => act(j.id, "ignore", "Hidden")}>
                          <EyeOff className="size-4" />
                        </IconButton>
                      )
                    )}
                    {canApply && (
                      <Button size="sm" variant="secondary" onClick={() => act(j.id, "apply", "Queued")}>
                        <Send className="size-3.5" /> Apply
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </>
  );
}
