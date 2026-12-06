import path from "node:path";
import { bad, json } from "@/lib/api";
import { withUser } from "@/lib/auth";
import { extractItems, extractText, structureResume } from "@/lib/resume/import";
import { getBank, getProfile, saveBank, saveProfile } from "@/lib/store";

/** mode=replace: import a full resume as the new bank. mode=append: add experiences/projects from a file or pasted text. */
export const maxDuration = 60;

export const POST = withUser(async (req) => {
  const form = await req.formData();
  const mode = String(form.get("mode") || "replace");
  const file = form.get("file");
  const pasted = String(form.get("text") || "");
  try {
    let text = pasted;
    let format = "text";
    let filename = "pasted.txt";
    if (file && typeof file !== "string") {
      const buf = Buffer.from(await file.arrayBuffer());
      filename = path.basename(file.name);
      ({ text, format } = await extractText(buf, filename));
    }
    if (!text.trim()) return bad("No text could be read from that file.");

    if (mode === "append") {
      const items = await extractItems(text);
      const bank = await getBank();
      bank.items.push(...items);
      await saveBank(bank);
      return json({ added: items.length, bank });
    }

    const bank = await structureResume(text, filename, format);
    const cur = await getBank();
    // Keep extra (non-main) items the user already added.
    bank.items.push(...cur.items.filter((i) => !i.onMainResume));
    await saveBank(bank);
    // Seed the profile's education if empty.
    const p = await getProfile();
    if (!p.education.length && bank.education.length) {
      p.education = bank.education;
      await saveProfile(p);
    }
    return json({ bank });
  } catch (e) {
    return bad(e instanceof Error ? e.message : String(e), 500);
  }
});
