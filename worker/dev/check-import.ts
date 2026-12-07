/** Reads a resume file the same way the site does and prints the text (and timing). Usage: npx tsx worker/dev/check-import.ts <file> */
import fs from "node:fs";
import { extractText } from "../../src/lib/resume/import";
const t0 = Date.now();
extractText(fs.readFileSync(process.argv[2]), process.argv[2]).then((r) => {
  console.log(Date.now() - t0, "ms", r.text.length, "chars");
  console.log(r.text);
});
