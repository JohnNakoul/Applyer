import path from "node:path";
import { getBank, getProfile } from "../store";

/**
 * The file name employers see. Every tailored resume keeps the name of the resume you uploaded
 * (e.g. "John_Nakoul_CV.pdf"), never an internal one like "u18-app-53-robinhood-….pdf".
 * Without an upload (built in Applyer): "First_Last_Resume.pdf". Cover letters: "First_Last_Cover_Letter.pdf".
 */
export async function documentName(kind: "resume" | "cover" | "latex"): Promise<string> {
  const [bank, p] = await Promise.all([getBank(), getProfile()]);
  const clean = (s: string) => s.replace(/[^\p{L}\p{N}_ .-]+/gu, "_").replace(/^[_ .]+|[_ .]+$/g, "").slice(0, 80);
  const person = clean([p.firstName, p.lastName].filter(Boolean).join("_")) || "Resume";
  const uploaded = bank.source?.filename ? clean(path.parse(bank.source.filename).name) : "";
  const base = uploaded && !/^(resume|cv|my[ _-]?resume)$/i.test(uploaded) ? uploaded : `${person}_Resume`;
  if (kind === "cover") return `${person}_Cover_Letter.pdf`;
  return `${base}.${kind === "latex" ? "tex" : "pdf"}`;
}

/** The name to show for a stored file: resumes and cover letters get your name, anything else keeps its own. */
export async function displayName(rel: string): Promise<string> {
  if (!rel.startsWith("resumes/")) return path.basename(rel);
  if (rel.endsWith("-cover-letter.pdf")) return documentName("cover");
  if (rel.endsWith(".tex")) return documentName("latex");
  if (rel.endsWith(".pdf")) return documentName("resume");
  return path.basename(rel);
}
