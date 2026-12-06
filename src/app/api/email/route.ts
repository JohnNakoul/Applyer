import { bad, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { get, uid } from "@/lib/db";
import { sendEmail } from "@/lib/notify";
import { getSettings } from "@/lib/store";

export const POST = withUser(async () => {
  try {
    const to = (await getSettings()).notifications.to || (await get<{ email: string }>("SELECT email FROM users WHERE id = ?", uid()))?.email;
    if (!to) return bad("No email address to send to.");
    await sendEmail(to, "[Applyer] Test email", "Email notifications are working. You'll hear from Applyer here when it needs you.");
    return json({ ok: true });
  } catch (e) {
    return bad(e instanceof Error ? e.message : String(e), 500);
  }
});
