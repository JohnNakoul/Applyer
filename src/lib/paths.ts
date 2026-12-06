import path from "node:path";
import fs from "node:fs";

export const DATA_DIR = process.env.APPLYER_DATA_DIR || path.join(process.cwd(), "data");
export const RESUME_DIR = path.join(DATA_DIR, "resumes");
export const SCREENSHOT_DIR = path.join(DATA_DIR, "screenshots");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
export const BROWSER_PROFILE_DIR = path.join(DATA_DIR, "browser-profile");
export const DB_PATH = path.join(DATA_DIR, "applyer.db");

for (const d of [DATA_DIR, RESUME_DIR, SCREENSHOT_DIR, UPLOAD_DIR, BROWSER_PROFILE_DIR]) {
  fs.mkdirSync(d, { recursive: true });
}

/** Resolve a path relative to DATA_DIR, refusing anything that escapes it. */
export function safeDataPath(rel: string): string | null {
  const full = path.resolve(/*turbopackIgnore: true*/ DATA_DIR, rel);
  if (!full.startsWith(path.resolve(/*turbopackIgnore: true*/ DATA_DIR) + path.sep)) return null;
  return full;
}
