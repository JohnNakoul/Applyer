/** Read-only: opens a real application form and lists the open-ended questions Applyer would answer before approval. */
import { previewQuestions } from "../../src/lib/apply/engine";
import { closeBrowsers } from "../../src/lib/browser";
import { DEFAULT_SETTINGS } from "../../src/lib/store";

async function main() {
  let url = process.argv[2];
  if (!url) {
    const r = await fetch("https://boards-api.greenhouse.io/v1/boards/discord/jobs");
    url = ((await r.json()) as { jobs: { absolute_url: string }[] }).jobs[0].absolute_url;
  }
  console.log("form:", url);
  const qs = await previewQuestions(url, { ...DEFAULT_SETTINGS, apply: { ...DEFAULT_SETTINGS.apply, headless: true } }, { greenhouseBoard: "discord" });
  console.log(qs.length ? qs.map((q) => `- [${q.kind}${q.required ? ", required" : ""}] ${q.label}`).join("\n") : "(no open-ended questions)");
  await closeBrowsers();
}
void main();
