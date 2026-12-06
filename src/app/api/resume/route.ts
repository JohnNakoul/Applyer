import { body, dynamic, json } from "@/lib/api";
import { getBank, saveBank } from "@/lib/store";
import type { ResumeBank } from "@/lib/types";

export async function GET() {
  await dynamic();
  return json(getBank());
}

export async function PUT(req: Request) {
  saveBank(await body<ResumeBank>(req));
  return json({ ok: true });
}
