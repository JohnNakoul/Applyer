import { dynamic, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { all, uid } from "@/lib/db";

/** Applications waiting for a signed-in browser: tailored and ready for the extension to submit. */
export const GET = withUser(async () => {
  await dynamic();
  const rows = await all<{ id: number; title: string; company_name: string; url: string; resume_pdf: string | null; cover_letter: string | null }>(
    `SELECT id, title, company_name, url, resume_pdf, cover_letter FROM applications
     WHERE user_id = ? AND status IN ('manual_required','ready_manual') AND resume_pdf IS NOT NULL
     ORDER BY updated_at`,
    uid(),
  );
  return json(rows.map((r) => ({ ...r, hasCover: !!r.cover_letter, cover_letter: undefined })));
});
