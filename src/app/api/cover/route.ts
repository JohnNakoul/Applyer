import { bad, dynamic, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { getCoverBase, saveCoverBase } from "@/lib/coverletter";
import { extractText } from "@/lib/resume/import";

export const GET = withUser(async () => {
  await dynamic();
  return json({ base: await getCoverBase() });
});

/** Save your base cover letter from text (JSON) or an uploaded file (PDF, DOCX, TXT…). */
export const PUT = withUser(async (req) => {
  try {
    if ((req.headers.get("content-type") || "").includes("multipart/form-data")) {
      const file = (await req.formData()).get("file");
      if (!file || typeof file === "string") return bad("No file");
      const { text } = await extractText(Buffer.from(await file.arrayBuffer()), file.name);
      await saveCoverBase(text.trim());
      return json({ base: text.trim() });
    }
    const { base } = (await req.json()) as { base: string };
    await saveCoverBase(base || "");
    return json({ base });
  } catch (e) {
    return bad(e instanceof Error ? e.message : String(e), 500);
  }
});
