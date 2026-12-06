import path from "node:path";
import { bad, dynamic } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { get, readFile, uid } from "@/lib/db";

/** The tailored resume (or cover letter) PDF for one application, for the extension to upload. */
export const GET = withUser(async (req) => {
  await dynamic();
  const u = new URL(req.url);
  const id = Number(u.searchParams.get("app"));
  const kind = u.searchParams.get("kind") === "cover" ? "cover" : "resume";
  const app = await get<{ resume_pdf: string | null }>("SELECT resume_pdf FROM applications WHERE id = ? AND user_id = ?", id, uid());
  if (!app?.resume_pdf) return bad("Not found", 404);
  const rel = kind === "cover" ? app.resume_pdf.replace(/\.pdf$/, "-cover-letter.pdf") : app.resume_pdf;
  const f = await readFile(rel);
  if (!f) return bad("Not found", 404);
  return new Response(new Uint8Array(f.data), { headers: { "content-type": "application/pdf", "x-filename": path.basename(rel) } });
});
