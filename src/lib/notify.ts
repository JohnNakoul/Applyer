import nodemailer from "nodemailer";
import { log, run } from "./db";
import { getSettings } from "./store";
import type { Settings } from "./types";

export type NotifyKind = "confirm" | "review" | "manual" | "applied" | "failed" | "info";

const APP_URL = process.env.APPLYER_URL || "http://localhost:3000";

type Attachment = { filename: string; path: string };

export async function notify(
  kind: NotifyKind,
  title: string,
  body: string,
  opts: { link?: string; applicationId?: number; attachments?: Attachment[] } = {},
) {
  run("INSERT INTO notifications(kind, title, body, link, application_id) VALUES(?,?,?,?,?)", kind, title, body, opts.link ?? null, opts.applicationId ?? null);

  const n = getSettings().notifications;
  const want = { confirm: n.onConfirm, review: n.onConfirm, manual: n.onManual, applied: n.onApplied, failed: n.onFailed, info: false }[kind];
  if (n.emailEnabled && want) {
    try {
      await sendEmail(n, `[Applyer] ${title}`, body, opts.link, opts.attachments);
    } catch (e) {
      log("warn", `Email notification failed: ${e}`);
    }
  }
}

export async function sendEmail(n: Settings["notifications"], subject: string, body: string, link?: string, attachments?: Attachment[]) {
  if (!n.gmailUser || !n.gmailAppPassword) throw new Error("Gmail address or app password missing.");
  const transport = nodemailer.createTransport({ service: "gmail", auth: { user: n.gmailUser, pass: n.gmailAppPassword } });
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  await transport.sendMail({
    from: `Applyer <${n.gmailUser}>`,
    to: n.to || n.gmailUser,
    subject,
    attachments,
    text: `${body}\n\n${link ? `Link: ${link}\n` : ""}Open Applyer: ${APP_URL}/actions`,
    html: `<div style="font-family:system-ui,sans-serif;font-size:14px;line-height:1.5">
      <p>${esc(body).replace(/\n/g, "<br>")}</p>
      ${link ? `<p><a href="${esc(link)}">${esc(link)}</a></p>` : ""}
      <p><a href="${APP_URL}/actions" style="display:inline-block;background:#4f46e5;color:#fff;padding:8px 14px;border-radius:6px;text-decoration:none">Open Applyer</a></p>
    </div>`,
  });
}
