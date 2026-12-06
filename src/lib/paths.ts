import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Scratch space for files while they're being made (PDFs, screenshots). The lasting copy of every
 * file lives in the database (see db.saveFile); paths stored in the database are relative to WORK_DIR,
 * e.g. "resumes/app-12-stripe.pdf".
 */
export const WORK_DIR = process.env.APPLYER_WORK_DIR || path.join(os.tmpdir(), "applyer");
export const RESUME_DIR = path.join(WORK_DIR, "resumes");
export const SCREENSHOT_DIR = path.join(WORK_DIR, "screenshots");
/** Saved browser sign-ins (only used when running the worker on your own computer). */
export const BROWSER_PROFILE_DIR = process.env.APPLYER_BROWSER_PROFILE || path.join(WORK_DIR, "browser-profile");

for (const d of [WORK_DIR, RESUME_DIR, SCREENSHOT_DIR]) fs.mkdirSync(d, { recursive: true });

/** Kept for older imports: relative file paths are relative to WORK_DIR. */
export const DATA_DIR = WORK_DIR;

export const relPath = (abs: string) => path.relative(WORK_DIR, abs).replace(/\\/g, "/");

const MIME: Record<string, string> = { ".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".tex": "application/x-tex; charset=utf-8" };
export const mimeOf = (p: string) => MIME[path.extname(p).toLowerCase()] || "application/octet-stream";
