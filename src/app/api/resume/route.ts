import { body, dynamic, json } from "@/lib/api";
import { after } from "next/server";
import { withUser } from "@/lib/auth";
import { runAs, uid } from "@/lib/db";
import { warmThumbnails } from "@/lib/resume/thumbs";
import { getBank, saveBank } from "@/lib/store";
import type { ResumeBank } from "@/lib/types";

export const GET = withUser(async () => {
  await dynamic();
  return json(await getBank());
});

export const maxDuration = 60;

export const PUT = withUser(async (req) => {
  await saveBank(await body<ResumeBank>(req));
  // Your resume changed: redraw the template previews in the background so the picker is instant.
  const user = uid();
  after(() => runAs(user, () => warmThumbnails()));
  return json({ ok: true });
});
