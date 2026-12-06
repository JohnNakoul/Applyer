import fs from "node:fs";
import path from "node:path";
import { bad, dynamic } from "@/lib/api";
import { safeDataPath } from "@/lib/paths";

const TYPES: Record<string, string> = { ".pdf": "application/pdf", ".png": "image/png", ".tex": "application/x-tex; charset=utf-8" };

/** Serve generated resumes / screenshots from the local data folder. */
export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  await dynamic();
  const rel = (await params).path.map(decodeURIComponent).join("/");
  const full = safeDataPath(rel);
  if (!full || !/^(resumes|screenshots)\//.test(rel) || !fs.existsSync(full)) return bad("Not found", 404);
  const download = new URL(req.url).searchParams.has("download");
  return new Response(fs.readFileSync(full), {
    headers: {
      "content-type": TYPES[path.extname(full)] || "application/octet-stream",
      "content-disposition": `${download ? "attachment" : "inline"}; filename="${path.basename(full)}"`,
    },
  });
}
