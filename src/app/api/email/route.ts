import { bad, json } from "@/lib/api";
import { sendEmail } from "@/lib/notify";
import { getSettings } from "@/lib/store";

export async function POST() {
  try {
    await sendEmail(getSettings().notifications, "[Applyer] Test notification", "Email notifications are working. You'll get messages here when Applyer needs you.");
    return json({ ok: true });
  } catch (e) {
    return bad(e instanceof Error ? e.message : String(e), 500);
  }
}
