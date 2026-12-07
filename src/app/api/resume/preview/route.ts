import path from "node:path";
import { bad, body, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { uid } from "@/lib/db";
import { relPath, RESUME_DIR } from "@/lib/paths";
import { scoreCoverLetter } from "@/lib/coverletter";
import { buildResume, writeCoverLetter } from "@/lib/pipeline";
import { getProfile, getSettings } from "@/lib/store";
import type { Settings } from "@/lib/types";

/** Try tailoring against a pasted job description without applying. */
export const maxDuration = 300;

export const POST = withUser(async (req) => {
  const b = await body<{ title: string; company: string; description: string; tailoring?: Partial<Settings["tailoring"]>; coverLetter?: boolean }>(req);
  if (!b.description?.trim()) return bad("Paste a job description first.");
  const s = await getSettings();
  const profile = await getProfile();
  if (b.tailoring) s.tailoring = { ...s.tailoring, ...b.tailoring };
  try {
    const base = path.join(RESUME_DIR, `u${uid()}-preview-${Date.now()}`);
    const r = await buildResume({ title: b.title || "Software Engineer", company: b.company || "Company", description: b.description }, s, profile, base);
    let cover: { text: string; score: number | null; matched: string[]; missing: string[] } | null = null;
    if (b.coverLetter) {
      const text = await writeCoverLetter({ title: b.title || "Software Engineer", company_name: b.company || "the company", description: b.description }, r.resume, profile, r.keywords);
      cover = { text, ...scoreCoverLetter(text, (r.keywords?.hard ?? []).slice(0, 15)) };
    }
    return json({ pdf: relPath(r.pdf), tex: relPath(r.tex), report: r.report, resume: r.resume, keywords: r.keywords, cover });
  } catch (e) {
    return bad(e instanceof Error ? e.message : String(e), 500);
  }
});
