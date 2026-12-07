import { bad, dynamic } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { readFile } from "@/lib/db";
import { displayName } from "@/lib/resume/filename";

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
      "content-disposition": `${download ? "attachment" : "inline"}; filename="${encodeURIComponent(await displayName(rel)).replace(/%20/g, " ")}"`,
      "cache-control": "private, max-age=300",
    },
  });
});
