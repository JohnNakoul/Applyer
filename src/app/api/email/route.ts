import { bad, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { get, uid } from "@/lib/db";
import { sendEmail } from "@/lib/notify";
import { getSettings } from "@/lib/store";

/** Send a test email. Uses the address typed in the form if given (so it works before saving), else your saved one. */
export const POST = withUser(async (req) => {
  try {
    const typed = String(((await req.json().catch(() => ({}))) as { to?: string }).to || "").trim();
    if (typed && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(typed)) return bad("That email address doesn't look right.");
    const to = typed || (await getSettings()).notifications.to || (await get<{ email: string }>("SELECT email FROM users WHERE id = ?", uid()))?.email;
    if (!to) return bad("No email address to send to.");
    await sendEmail(to, "[Applyer] Test email", "Email notifications are working. You'll hear from Applyer here when it needs you.\n\nTip: add this address to your contacts so these emails never land in spam.");
    return json({ ok: true, to });
  } catch (e) {
    return bad(e instanceof Error ? e.message : String(e), 500);
  }
});
