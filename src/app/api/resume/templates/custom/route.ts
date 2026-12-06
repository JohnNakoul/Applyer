import { bad, dynamic, json } from "@/lib/api";
import { createCustomTemplate, deleteCustomTemplate, getCustomTemplate } from "@/lib/resume/customTemplate";
import { getSettings, saveSettings } from "@/lib/store";

export async function GET() {
  await dynamic();
  const t = getCustomTemplate();
  return json(t ? { sourceName: t.sourceName, createdAt: t.createdAt } : null);
}

/** Upload any resume whose look you like; it becomes your template. */
export async function POST(req: Request) {
  const form = await req.formData();
  const file = form.get("file");
  if (!file || typeof file === "string") return bad("Choose a file");
  try {
    const t = await createCustomTemplate(Buffer.from(await file.arrayBuffer()), file.name);
    const s = getSettings();
    s.resumeTemplate = { ...s.resumeTemplate, id: "custom" };
    saveSettings(s);
    return json({ sourceName: t.sourceName, createdAt: t.createdAt });
  } catch (e) {
    return bad(e instanceof Error ? e.message : String(e), 500);
  }
}

export async function DELETE() {
  deleteCustomTemplate();
  const s = getSettings();
  if (s.resumeTemplate.id === "custom") {
    s.resumeTemplate = { ...s.resumeTemplate, id: "jake" };
    saveSettings(s);
  }
  return json({ ok: true });
}
