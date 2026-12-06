import path from "node:path";
import { bad, body, json } from "@/lib/api";
import { DATA_DIR, RESUME_DIR } from "@/lib/paths";
import { buildResume } from "@/lib/pipeline";
import { getProfile, getSettings } from "@/lib/store";
import type { Settings } from "@/lib/types";

/** Try tailoring against a pasted job description without applying. */
export async function POST(req: Request) {
  const b = await body<{ title: string; company: string; description: string; tailoring?: Partial<Settings["tailoring"]> }>(req);
  if (!b.description?.trim()) return bad("Paste a job description first.");
  const s = getSettings();
  if (b.tailoring) s.tailoring = { ...s.tailoring, ...b.tailoring };
  try {
    const base = path.join(RESUME_DIR, `preview-${Date.now()}`);
    const r = await buildResume({ title: b.title || "Software Engineer", company: b.company || "Company", description: b.description }, s, getProfile(), base);
    const rel = (p: string) => path.relative(DATA_DIR, p).replace(/\\/g, "/");
    return json({ pdf: rel(r.pdf), tex: rel(r.tex), report: r.report, resume: r.resume, keywords: r.keywords });
  } catch (e) {
    return bad(e instanceof Error ? e.message : String(e), 500);
  }
}
