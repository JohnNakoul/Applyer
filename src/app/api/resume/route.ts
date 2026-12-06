import { body, dynamic, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { getBank, saveBank } from "@/lib/store";
import type { ResumeBank } from "@/lib/types";

export const GET = withUser(async () => {
  await dynamic();
  return json(await getBank());
});

export const PUT = withUser(async (req) => {
  await saveBank(await body<ResumeBank>(req));
  return json({ ok: true });
});
