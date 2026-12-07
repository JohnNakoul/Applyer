import { after } from "next/server";
import { bad, dynamic } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { runAs, uid } from "@/lib/db";
import { thumbnail, warmThumbnails } from "@/lib/resume/thumbs";
import type { TemplateId } from "@/lib/resume/templates";

/** Preview image of a template, using your own resume when you have one. */
export const maxDuration = 60;

export const GET = withUser<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  await dynamic();
  const raw = (await params).id;
  // "yours" = your uploaded template ("/custom" is the upload endpoint).
  const id = (raw === "yours" ? "custom" : raw) as TemplateId | "custom";
  try {
    const image = await thumbnail(id, new URL(req.url).searchParams.get("accent"));
    // While we're here, draw the other templates too, so the rest of the picker is instant next time.
    const user = uid();
    after(() => runAs(user, () => warmThumbnails()));
    return new Response(new Uint8Array(image), { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=3600" } });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return bad(msg === "Unknown template" ? msg : `Couldn't draw the preview: ${msg.slice(0, 150)}`, msg === "Unknown template" ? 404 : 500);
  }
});
