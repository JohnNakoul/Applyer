"use client";

import { ExternalLink, KeyRound } from "lucide-react";
import { useState } from "react";
import { send, toast } from "@/components/hooks";
import { Button, Card, PageHeader } from "@/components/ui";
import { ACCOUNTS } from "@/lib/accounts";

/** Sign in once to sites that need your account (LinkedIn, Google, Amazon…). */
export default function Accounts() {
  const [busy, setBusy] = useState<string | null>(null);
  const open = async (site: string) => {
    setBusy(site);
    try {
      await send("/api/accounts", "POST", { site });
      toast(`Opening ${site}. Sign in, then close that window.`);
    } catch (e) {
      toast(String(e), "error");
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      <PageHeader title="Accounts" description="Some sites only let you apply when you're signed in. Sign in once here and Applyer remembers it." />
      <Card padded={false}>
        <ul className="divide-y divide-line">
          {ACCOUNTS.map((a) => (
            <li key={a.site} className="flex items-center gap-4 px-5 py-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-subtle text-muted">
                <KeyRound className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">{a.site}</div>
                <div className="text-[13px] text-muted">{a.why}</div>
              </div>
              <Button size="sm" variant="secondary" onClick={() => open(a.site)} loading={busy === a.site}>
                <ExternalLink className="size-3.5" /> Sign in
              </Button>
            </li>
          ))}
        </ul>
      </Card>
      <p className="mt-4 text-[13px] leading-relaxed text-muted">
        Applyer never sees or stores these passwords. You sign in on the site itself, and the session is kept in Applyer&apos;s browser profile.
      </p>
    </>
  );
}
