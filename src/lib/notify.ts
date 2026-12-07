import nodemailer from "nodemailer";
import { get, log, run, uid } from "./db";
import { getSettings } from "./store";

export type NotifyKind = "confirm" | "review" | "manual" | "applied" | "failed" | "info" | "summary";
type Attachment = { filename: string; path: string };

const APP_URL = process.env.APPLYER_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

/**
 * In-app notification, plus an email when the user wants one.
 * Emails are sent from the site's Gmail account (GMAIL_USER + GMAIL_APP_PASSWORD secrets)
 * to the address on the user's account (or the one they set in Settings).
 */
export async function notify(kind: NotifyKind, title: string, body: string, opts: { link?: string; applicationId?: number; attachments?: Attachment[] } = {}) {
  await run("INSERT INTO notifications(user_id, kind, title, body, link, application_id) VALUES(?,?,?,?,?,?)", uid(), kind, title, body, opts.link ?? null, opts.applicationId ?? null);

  const n = (await getSettings()).notifications;
  const want = { confirm: n.onConfirm, review: n.onConfirm, manual: n.onManual, applied: n.onApplied, failed: n.onFailed, info: false, summary: n.weeklySummary !== false }[kind];
  if (!n.emailEnabled || !want || !emailConfigured()) return;
  try {
    const to = n.to || (await get<{ email: string }>("SELECT email FROM users WHERE id = ?", uid()))?.email;
    if (to) await sendEmail(to, `[Applyer] ${title}`, body, opts.link, opts.attachments);
  } catch (e) {
    await log("warn", `Email notification failed: ${e}`);
  }
}

export const emailConfigured = () => !!(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);

export async function sendEmail(to: string, subject: string, body: string, link?: string, attachments?: Attachment[]) {
  if (!emailConfigured()) throw new Error("Email isn't set up on this site yet (GMAIL_USER / GMAIL_APP_PASSWORD).");
  const transport = nodemailer.createTransport({ service: "gmail", auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } });
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  await transport.sendMail({
    from: `Applyer <${process.env.GMAIL_USER}>`,
    to,
    subject,
    attachments,
    text: `${body}\n\n${link ? `Link: ${link}\n` : ""}Open Applyer: ${APP_URL}/actions`,
    html: `<div style="font-family:system-ui,-apple-system,sans-serif;font-size:15px;line-height:1.55;color:#191918;max-width:520px">
      <p>${esc(body).replace(/\n/g, "<br>")}</p>
      ${link ? `<p><a href="${esc(link)}" style="color:#2f6bf2">${esc(link)}</a></p>` : ""}
      <p><a href="${APP_URL}/actions" style="display:inline-block;background:#191918;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none">Open Applyer</a></p>
    </div>`,
  });
}
