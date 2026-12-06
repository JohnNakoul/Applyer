import { bad, dynamic, json } from "@/lib/api";
import { getCoverBase, saveCoverBase } from "@/lib/coverletter";
import { extractText } from "@/lib/resume/import";

export async function GET() {
  await dynamic();
  return json({ base: getCoverBase() });
}

/** Save your base cover letter from text (JSON) or an uploaded file (PDF, DOCX, TXT…). */
export async function PUT(req: Request) {
  try {
    if ((req.headers.get("content-type") || "").includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!file || typeof file === "string") return bad("No file");
      const { text } = await extractText(Buffer.from(await file.arrayBuffer()), file.name);
      saveCoverBase(text.trim());
      return json({ base: text.trim() });
    }
    const { base } = (await req.json()) as { base: string };
    saveCoverBase(base || "");
    return json({ base });
  } catch (e) {
    return bad(e instanceof Error ? e.message : String(e), 500);
  }
}
