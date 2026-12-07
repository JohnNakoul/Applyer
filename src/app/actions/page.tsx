"use client";

import { Check, Download, ExternalLink, Eye, Inbox, Puzzle, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { confetti, send, toast, useApi } from "@/components/hooks";
import { AtsScore, Badge, Button, Card, Empty, IconButton, Loading, PageHeader, timeAgo } from "@/components/ui";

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
  ats_score: number | null;
  updated_at: string;
};
type Company = { id: number; usage: { used: number; limit: number; remaining: number; windowDays: number } | null };
type Notification = { id: number; kind: string; title: string; body: string; read: number; created_at: string };

function Row({ title, sub, children, extra }: { title: string; sub: React.ReactNode; children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{title}</div>
        <div className="mt-0.5 text-[13px] text-muted">{sub}</div>
        {extra}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </li>
  );
}

export default function NeedsYou() {
  const { data, reload } = useApi<Row[]>("/api/applications?status=needs_you", { poll: 30000 });
  const { data: companies, reload: reloadCompanies } = useApi<Company[]>("/api/companies");
  const { data: notes, reload: reloadNotes } = useApi<Notification[]>("/api/notifications", { poll: 60000 });
  const [busy, setBusy] = useState<string | null>(null);

  const act = async (id: number, action: string, msg: string) => {
    setBusy(`${id}:${action}`);
    try {
      await send(`/api/applications/${id}`, "POST", { action });
      toast(msg);
      if (action === "approve" || action === "mark_applied") confetti(40);
      reload();
      reloadCompanies();
    } catch (e) {
      toast(String(e), "error");
    } finally {
      setBusy(null);
    }
  };

  if (!data) return <Loading />;
  const review = data.filter((r) => r.status === "awaiting_review");
  const confirm = data.filter((r) => r.status === "awaiting_confirmation");
  const manual = data.filter((r) => !["awaiting_review", "awaiting_confirmation"].includes(r.status));
  const usage = (cid: number | null) => companies?.find((c) => c.id === cid)?.usage;
  const unread = (notes || []).filter((n) => !n.read).length;
  const b = (id: number, a: string) => busy === `${id}:${a}`;

  return (
    <>
      <PageHeader title="Needs you" description="Everything waiting on a decision or a quick hand from you, in one place." />

      {data.length === 0 && (
        <Card className="mb-6">
          <Empty icon={<Inbox className="size-5" />} title="You're all caught up">
            When Applyer needs your OK or can&apos;t finish an application on its own, it shows up here.
          </Empty>
        </Card>
      )}

      <div className="space-y-6">
        {review.length > 0 && (
          <Card title={`Ready to send (${review.length})`} description="Waiting for your OK: ones you asked to check first, and low matches (ATS score below your target). Approve to send, Skip to drop it, or open one to edit first." padded={false}>
            <ul className="divide-y divide-line px-5">
              {review.map((r) => (
                <Row
                  key={r.id}
                  title={r.title}
                  sub={`${r.company_name}${r.location ? ` · ${r.location}` : ""}`}
                  extra={r.error && <p className="mt-2 text-[13px] leading-relaxed text-amber-700 dark:text-amber-400">{r.error}</p>}
                >
                  <AtsScore score={r.ats_score} label />
                  <IconButton label="Skip" onClick={() => act(r.id, "decline", "Skipped")}>
                    <X className="size-4" />
                  </IconButton>
                  <Link href={`/review/${r.id}`}>
                    <Button size="sm" variant="secondary">
                      <Eye className="size-3.5" /> Review
                    </Button>
                  </Link>
                  <Button size="sm" onClick={() => act(r.id, "approve", "Approved. Sending now.")} loading={b(r.id, "approve")}>
                    <Check className="size-3.5" /> Approve
                  </Button>
                </Row>
              ))}
            </ul>
          </Card>
        )}

        {confirm.length > 0 && (
          <Card title={`Confirm first (${confirm.length})`} description="These companies limit how often you can apply, so Applyer checks with you." padded={false}>
            <ul className="divide-y divide-line px-5">
              {confirm.map((r) => {
                const u = usage(r.company_id);
                return (
                  <Row
                    key={r.id}
                    title={r.title}
                    sub={
                      <>
                        {r.company_name} ·{" "}
                        <a href={r.url} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                          view posting
                        </a>
                      </>
                    }
                    extra={u && <Badge tone={u.remaining === 0 ? "red" : u.remaining === 1 ? "amber" : "neutral"} className="mt-2">{u.remaining} of {u.limit} left this {u.windowDays}-day window</Badge>}
                  >
                    <Button size="sm" variant="ghost" onClick={() => act(r.id, "decline", "Skipped")} loading={b(r.id, "decline")}>
                      Skip
                    </Button>
                    <Button size="sm" onClick={() => act(r.id, "approve", "Approved")} loading={b(r.id, "approve")}>
                      Apply
                    </Button>
                  </Row>
                );
              })}
            </ul>
          </Card>
        )}

        {manual.length > 0 && (
          <Card
            title={`For the extension or you (${manual.length})`}
            description="Sites that only work from a real browser (Workday, Amazon, sign-ins), plus anything that stopped on a CAPTCHA or email code. The Chrome extension works through these every hour while Chrome is open; your tailored resume is ready for each one."
            padded={false}
          >
            <ul className="divide-y divide-line px-5">
              {manual.map((r) => {
                const browserOnly = /sign in|signed in|own browser|extension|security check/i.test(r.error || "");
                return (
                  <Row key={r.id} title={r.title} sub={`${r.company_name} · ${timeAgo(r.updated_at)}`} extra={r.error && <p className="mt-2 text-[13px] leading-relaxed text-amber-700 dark:text-amber-400">{r.error}</p>}>
                    {browserOnly && (
                      <Link href="/extension">
                        <Button size="sm" variant="secondary">
                          <Puzzle className="size-3.5" /> Use the extension
                        </Button>
                      </Link>
                    )}
                    {r.resume_pdf && (
                      <a href={`/api/files/${r.resume_pdf}?download`}>
                        <IconButton label="Download resume">
                          <Download className="size-4" />
                        </IconButton>
                      </a>
                    )}
                    <IconButton label="Try again" onClick={() => act(r.id, "retry", "Trying again…")}>
                      <RotateCcw className="size-4" />
                    </IconButton>
                    <a href={r.url} target="_blank" rel="noreferrer">
                      <Button size="sm" variant="secondary">
                        <ExternalLink className="size-3.5" /> Open
                      </Button>
                    </a>
                    <Button size="sm" onClick={() => act(r.id, "mark_applied", "Marked as applied")} loading={b(r.id, "mark_applied")}>
                      <Check className="size-3.5" /> Done
                    </Button>
                  </Row>
                );
              })}
            </ul>
          </Card>
        )}

        <Card
          title="Notifications"
          actions={
            unread > 0 && (
              <Button size="sm" variant="ghost" onClick={async () => (await send("/api/notifications", "POST"), reloadNotes())}>
                Mark all read
              </Button>
            )
          }
          padded={false}
        >
          {!notes?.length ? (
            <p className="px-5 pb-5 pt-3 text-sm text-muted">No notifications yet.</p>
          ) : (
            <ul className="max-h-96 divide-y divide-line overflow-y-auto px-5">
              {notes.map((n) => (
                <li key={n.id} className="flex gap-3 py-3">
                  <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read ? "bg-line-strong" : "bg-accent"}`} />
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{n.title}</div>
                    <div className="whitespace-pre-line text-[13px] leading-relaxed text-muted">{n.body}</div>
                    <div className="mt-0.5 text-xs text-faint">{timeAgo(n.created_at)}</div>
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
