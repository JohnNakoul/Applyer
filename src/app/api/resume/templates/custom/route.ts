import { bad, dynamic, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { createCustomTemplate, deleteCustomTemplate, getCustomTemplate } from "@/lib/resume/customTemplate";
import { getSettings, saveSettings } from "@/lib/store";

export const maxDuration = 300;

export const GET = withUser(async () => {
  await dynamic();
  const t = await getCustomTemplate();
  return json(t ? { sourceName: t.sourceName, createdAt: t.createdAt } : null);
});

/** Upload any resume whose look you like; it becomes your template. */
export const POST = withUser(async (req) => {
  const form = await req.formData();
  const file = form.get("file");
  if (!file || typeof file === "string") return bad("Choose a file");
  try {
    const t = await createCustomTemplate(Buffer.from(await file.arrayBuffer()), file.name);
    const s = await getSettings();
    s.resumeTemplate = { ...s.resumeTemplate, id: "custom" };
    await saveSettings(s);
    return json({ sourceName: t.sourceName, createdAt: t.createdAt });
  } catch (e) {
    return bad(e instanceof Error ? e.message : String(e), 500);
  }
});

export const DELETE = withUser(async () => {
  await deleteCustomTemplate();
  const s = await getSettings();
  if (s.resumeTemplate.id === "custom") {
    s.resumeTemplate = { ...s.resumeTemplate, id: "jake" };
    await saveSettings(s);
  }
  return json({ ok: true });
});
