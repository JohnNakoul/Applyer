import path from "node:path";
import { bad, dynamic } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { readFile } from "@/lib/db";

type Ctx = { params: Promise<{ path: string[] }> };

/** Your generated resumes, cover letters and screenshots (stored in the database, private to you). */
export const GET = withUser<Ctx>(async (req, { params }) => {
  await dynamic();
  const rel = (await params).path.map(decodeURIComponent).join("/");
  if (!/^(resumes|screenshots)\//.test(rel) || rel.includes("..")) return bad("Not found", 404);
  const f = await readFile(rel);
  if (!f) return bad("Not found", 404);
  const download = new URL(req.url).searchParams.has("download");
  return new Response(new Uint8Array(f.data), {
    headers: {
      "content-type": f.mime,
      "content-disposition": `${download ? "attachment" : "inline"}; filename="${path.basename(rel)}"`,
      "cache-control": "private, max-age=300",
    },
  });
});
