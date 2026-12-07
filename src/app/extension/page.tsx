"use client";

import { Check, Copy, Download, KeyRound, Puzzle } from "lucide-react";
import { useState } from "react";
import { send, toast } from "@/components/hooks";
import { Button, Card, PageHeader } from "@/components/ui";

const STEPS = [
  <>Download the extension and unzip it.</>,
  <>
    In Chrome, open <code className="rounded bg-subtle px-1.5 py-0.5 text-[13px]">chrome://extensions</code> and turn on <b>Developer mode</b> (top right).
  </>,
  <>
    Click <b>Load unpacked</b> and choose the <b>applyer-extension</b> folder.
  </>,
  <>Pin Applyer from the puzzle-piece menu, open it, and paste this website&apos;s address and the token below.</>,
  <>Sign in to LinkedIn, Amazon, Microsoft and similar sites in Chrome as usual: Chrome remembers those sign-ins, and so does the extension. For Workday and other sites that need an account per company, save a password under Profile → Job-site sign-ins and the extension signs in (or creates the account) for you.</>,
  <>
    Already updated? Re-download, unzip over the old folder, and click the reload arrow on the Applyer card in <code className="rounded bg-subtle px-1.5 py-0.5 text-[13px]">chrome://extensions</code>.
  </>,
];

export default function ExtensionPage() {
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const site = typeof window !== "undefined" ? window.location.origin : "";

  const create = async () => {
    setBusy("create");
    try {
      setToken((await send<{ token: string }>("/api/extension/token", "POST")).token);
    } catch (e) {
      toast(String(e), "error");
    } finally {
      setBusy(null);
    }
  };
  const revoke = async () => {
    setBusy("revoke");
    try {
      await send("/api/extension/token", "DELETE");
      setToken(null);
      toast("Every connected extension was signed out");
    } finally {
      setBusy(null);
    }
  };
  const copy = (v: string) => navigator.clipboard.writeText(v).then(() => toast("Copied"));

  return (
    <>
      <PageHeader
        title="Chrome extension"
        description="Some sites only work from a real browser: Workday (security check), LinkedIn Easy Apply, Amazon, Microsoft and other sign-in sites. The extension applies to those from your own browser with the resume Applyer tailored. It also has a Fill this page button for any application you have open, even jobs Applyer didn't find."
      />
      <div className="space-y-5">
        <Card title="Install it" description="Works in Chrome, Edge, Brave and Arc on a computer.">
          <ol className="space-y-3">
            {STEPS.map((s, i) => (
              <li key={i} className="flex gap-3 text-sm leading-relaxed">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-subtle text-xs font-semibold text-muted">{i + 1}</span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
          <a href="/applyer-extension.zip" download className="mt-5 inline-block">
            <Button>
              <Download className="size-4" /> Download the extension
            </Button>
          </a>
        </Card>

        <Card title="Connect it to your account" description="The token lets the extension see your queue and report back. It's shown only once.">
          <div className="space-y-4">
            <div>
              <div className="mb-1.5 text-[13px] font-medium">Website address</div>
              <div className="flex gap-2">
                <code className="flex h-10 flex-1 items-center truncate rounded-xl border border-line bg-subtle px-3.5 text-sm">{site}</code>
                <Button variant="secondary" onClick={() => copy(site)} aria-label="Copy address">
                  <Copy className="size-4" />
                </Button>
              </div>
            </div>
            {token ? (
              <div>
                <div className="mb-1.5 text-[13px] font-medium">Your token</div>
                <div className="flex gap-2">
                  <code className="flex h-10 flex-1 items-center truncate rounded-xl border border-accent bg-accent-soft px-3.5 text-sm">{token}</code>
                  <Button onClick={() => copy(token)}>
                    <Copy className="size-4" /> Copy
                  </Button>
                </div>
                <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
                  <Check className="size-3.5 text-emerald-500" /> Paste it into the extension now. You won&apos;t see it again.
                </p>
              </div>
            ) : (
              <Button onClick={create} loading={busy === "create"}>
                <KeyRound className="size-4" /> Create a token
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={revoke} loading={busy === "revoke"}>
              Disconnect all extensions
            </Button>
          </div>
        </Card>

        <Card title="How it works">
          <ul className="space-y-2.5 text-sm leading-relaxed text-muted">
            <li className="flex gap-2.5">
              <Puzzle className="mt-0.5 size-4 shrink-0" /> Applyer finds and tailors these jobs as usual, then puts them in the extension&apos;s queue.
            </li>
            <li className="flex gap-2.5">
              <Puzzle className="mt-0.5 size-4 shrink-0" /> Click <b className="text-ink">Apply to my queue</b> in the extension. It opens each job in its own window, fills the form and uploads your resume.
            </li>
            <li className="flex gap-2.5">
              <Puzzle className="mt-0.5 size-4 shrink-0" /> Practice mode and your LinkedIn daily limit apply here too. If a site shows a CAPTCHA, the window stays open for you.
            </li>
            <li className="flex gap-2.5">
              <Puzzle className="mt-0.5 size-4 shrink-0" /> <b className="text-ink">Find LinkedIn jobs</b> searches LinkedIn with your roles and sends the results to Applyer.
            </li>
          </ul>
        </Card>
      </div>
    </>
  );
}
