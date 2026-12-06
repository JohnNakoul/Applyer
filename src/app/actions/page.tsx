"use client";

import { Check, Download, ExternalLink, Inbox, RotateCcw, ShieldAlert, X } from "lucide-react";
import { useState } from "react";
import { send, toast, useApi } from "@/components/hooks";
import { Badge, Button, Card, Empty, PageHeader, StatusBadge, timeAgo } from "@/components/ui";

type Row = {
  id: number;
  company_id: number | null;
  company_name: string;
  title: string;
  url: string;
  status: string;
  location: string | null;
  error: string | null;
  resume_pdf: string | null;
  screenshot: string | null;
  updated_at: string;
};
type Company = { id: number; usage: { used: number; limit: number; remaining: number; windowDays: number } | null };
type Notification = { id: number; kind: string; title: string; body: string; link: string | null; read: number; created_at: string };

export default function Actions() {
  const { data, reload } = useApi<Row[]>("/api/applications?status=needs_you", { poll: 6000 });
  const { data: companies, reload: reloadCompanies } = useApi<Company[]>("/api/companies");
  const { data: notes, reload: reloadNotes } = useApi<Notification[]>("/api/notifications", { poll: 10000 });
  const [busy, setBusy] = useState<string | null>(null);

  const act = async (id: number, action: string, msg: string) => {
    setBusy(`${id}:${action}`);
    try {
      await send(`/api/applications/${id}`, "POST", { action });
      toast(msg);
      reload();
      reloadCompanies();
    } catch (e) {
      toast(String(e), "error");
    } finally {
      setBusy(null);
    }
  };

  const confirm = (data || []).filter((r) => r.status === "awaiting_confirmation");
  const manual = (data || []).filter((r) => r.status !== "awaiting_confirmation");
  const usage = (cid: number | null) => companies?.find((c) => c.id === cid)?.usage;
  const unread = (notes || []).filter((n) => !n.read).length;

  return (
    <>
      <PageHeader title="Needs you" description="Things Applyer can't (or shouldn't) do on its own." />

      <div className="space-y-6">
        <Card title={`Confirm before applying (${confirm.length})`} description="Companies with application limits (like Google's 3 per 30 days) wait for your OK.">
          {confirm.length === 0 ? (
            <Empty title="Nothing to confirm" />
          ) : (
            <ul className="divide-y divide-zinc-100">
              {confirm.map((r) => {
                const u = usage(r.company_id);
                return (
                  <li key={r.id} className="flex flex-wrap items-center gap-4 py-3.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{r.title}</div>
                      <div className="text-[13px] text-zinc-500">
                        {r.company_name} · {r.location || "location n/a"} ·{" "}
                        <a href={r.url} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">
                          view posting
                        </a>
                      </div>
                    </div>
                    {u && (
                      <Badge color={u.remaining === 0 ? "red" : u.remaining === 1 ? "amber" : "gray"}>
                        {u.remaining} of {u.limit} left this {u.windowDays}-day window
                      </Badge>
                    )}
                    <div className="flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => act(r.id, "decline", "Declined")} loading={busy === `${r.id}:decline`}>
                        <X className="size-3.5" /> Skip
                      </Button>
                      <Button size="sm" variant="success" onClick={() => act(r.id, "approve", "Approved: tailoring and applying…")} loading={busy === `${r.id}:approve`}>
                        <Check className="size-3.5" /> Apply
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card title={`Apply manually (${manual.length})`} description="CAPTCHAs, email verification, unsupported sites, or auto-apply turned off. Your tailored resume is ready for each.">
          {manual.length === 0 ? (
            <Empty icon={<Inbox className="size-8" />} title="All clear" />
          ) : (
            <ul className="divide-y divide-zinc-100">
              {manual.map((r) => (
                <li key={r.id} className="py-3.5">
                  <div className="flex flex-wrap items-start gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">{r.title}</span>
                        <StatusBadge status={r.status} />
                      </div>
                      <div className="text-[13px] text-zinc-500">
                        {r.company_name} · {timeAgo(r.updated_at)}
                      </div>
                      {r.error && (
                        <div className="mt-1.5 flex items-start gap-1.5 text-[13px] text-amber-800">
                          <ShieldAlert className="mt-0.5 size-3.5 shrink-0" /> {r.error}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {r.resume_pdf && (
                        <a href={`/api/files/${r.resume_pdf}?download`}>
                          <Button size="sm" variant="secondary">
                            <Download className="size-3.5" /> Resume
                          </Button>
                        </a>
                      )}
                      <a href={r.url} target="_blank" rel="noreferrer">
                        <Button size="sm" variant="secondary">
                          <ExternalLink className="size-3.5" /> Open
                        </Button>
                      </a>
                      <Button size="sm" variant="ghost" onClick={() => act(r.id, "retry", "Retrying…")} loading={busy === `${r.id}:retry`} title="Try auto-applying again">
                        <RotateCcw className="size-3.5" />
                      </Button>
                      <Button size="sm" variant="success" onClick={() => act(r.id, "mark_applied", "Marked as applied")} loading={busy === `${r.id}:mark_applied`}>
                        <Check className="size-3.5" /> I applied
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title="Notifications"
          actions={
            unread > 0 && (
              <Button size="sm" variant="ghost" onClick={async () => (await send("/api/notifications", "POST"), reloadNotes())}>
                Mark all read
              </Button>
            )
          }
        >
          {!notes?.length ? (
            <Empty title="No notifications yet" />
          ) : (
            <ul className="max-h-96 space-y-3 overflow-y-auto">
              {notes.map((n) => (
                <li key={n.id} className="flex gap-3 text-sm">
                  <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read ? "bg-zinc-200" : "bg-indigo-500"}`} />
                  <div className="min-w-0">
                    <div className="font-medium text-zinc-800">{n.title}</div>
                    <div className="whitespace-pre-line text-[13px] text-zinc-500">{n.body}</div>
                    <div className="text-xs text-zinc-400">{timeAgo(n.created_at)}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
