import type { Frame, Locator, Page } from "playwright";
import { aiPick, bestOption, sameName, type Answer } from "./answers";
import { SCAN_JS, type Field } from "./scan";

type Ctx = Page | Frame;

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const jitter = () => pause(120 + Math.random() * 250);

/** Scan form fields, optionally only inside one element (e.g. a modal dialog). */
export async function scanFields(ctx: Ctx, root?: string): Promise<Field[]> {
  return (await ctx.evaluate(`(${SCAN_JS})(${JSON.stringify(root ?? null)})`)) as Field[];
}

const loc = (ctx: Ctx, key: string) => ctx.locator(`[data-applyer-key="${key}"]`);

/** The options of the dropdown that's open now: the list this input controls when it says which, else any visible one. */
async function openOptions(ctx: Ctx, input?: Locator, wait = 3500): Promise<{ texts: string[]; items: Locator } | null> {
  const controls = input ? await input.getAttribute("aria-controls").catch(() => null) : null;
  const scoped = controls ? ctx.locator(`[id="${cssEsc(controls)}"]`).locator('[role="option"]') : null;
  const any = ctx.locator('[role="option"]:visible, [data-automation-id="promptOption"]:visible, .select__option:visible');
  const start = Date.now();
  while (Date.now() - start < wait) {
    for (const items of scoped ? [scoped, any] : [any]) {
      const n = await items.count().catch(() => 0);
      if (n) {
        const texts = (await items.allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
        // Ignore "Loading…" / "No options" placeholders.
        if (texts.some((t) => t && !/^(loading|searching|no (results|options|matches))/i.test(t))) return { texts, items };
      }
    }
    await pause(250);
  }
  return null;
}

/** Choose from the open list: exact or close wording first, then the AI picks the option that means the same. */
async function pickFromOpenList(ctx: Ctx, desired: string, question: string, input?: Locator, wait?: number): Promise<boolean> {
  const open = await openOptions(ctx, input, wait);
  if (!open) return false;
  // Names of schools must really match; a different school sharing one word is worse than "Other".
  const isName = /school|university|college|institution/i.test(question);
  const choice = isName ? (sameName(desired, open.texts) ?? (await aiPick(question, desired, open.texts))) : (bestOption(desired, open.texts) ?? (await aiPick(question, desired, open.texts)));
  if (!choice) return false;
  await open.items.nth(open.texts.indexOf(choice)).click();
  return true;
}

/** What to type into a search dropdown, most specific first: "Polytechnique Montréal" → itself, "Polytechnique", "Montreal"… */
function queriesFor(desired: string): string[] {
  const plain = desired.normalize("NFD").replace(/[̀-ͯ]/g, "");
  const words = plain.split(/[\s,()/-]+/).filter((w) => w.length >= 4 && !/^(of|the|and|university|college|school|institute)$/i.test(w));
  const longest = [...words].sort((a, b) => b.length - a.length);
  return [...new Set([desired.slice(0, 60), desired.split(",")[0], plain, ...longest.slice(0, 2), words[0]].filter((q): q is string => !!q && q.trim().length > 1))].slice(0, 5);
}

/** Apply one answer to its field. Returns an error string if it couldn't be filled. */
export async function fillField(ctx: Ctx, f: Field, a: Answer): Promise<string | null> {
  const el = loc(ctx, f.key);
  const val = a.value;
  const str = Array.isArray(val) ? val.join(", ") : String(val);
  try {
    switch (f.kind) {
      case "file":
        await el.first().setInputFiles(str);
        await pause(1500); // upload / parse
        return null;
      case "select": {
        const choice = bestOption(str, f.options || []) ?? (await aiPick(f.label, str, f.options || []));
        if (!choice) return `no option matches "${str}"`;
        await el.first().selectOption({ label: choice }).catch(async () => {
          // Labels can include extra whitespace; fall back to matching by value of the option element.
          const v = await el.first().evaluate(`(s => Array.from(s.options).find(o => o.text.replace(/\\s+/g,' ').trim() === ${JSON.stringify(choice)})?.value)`);
          await el.first().selectOption(String(v));
        });
        return null;
      }
      case "radio":
      case "checkboxgroup": {
        const wanted = Array.isArray(val) ? val : [str];
        for (const w of wanted) {
          const choice = bestOption(String(w), f.options || []) ?? (await aiPick(f.label, String(w), f.options || []));
          if (!choice) return `no option matches "${w}"`;
          await clickChoice(el.and(ctx.locator(`[data-applyer-opt="${cssEsc(choice)}"]`)));
        }
        return null;
      }
      case "checkbox":
        if (val === true || /^(true|yes|y|1|checked)$/i.test(str)) await clickChoice(el.first(), true);
        return null;
      case "buttons": {
        const choice = bestOption(str, f.options || []) ?? (await aiPick(f.label, str, f.options || []));
        if (!choice) return `no option matches "${str}"`;
        await el.first().locator("button", { hasText: new RegExp(`^\\s*${escRe(choice)}\\s*$`, "i") }).first().click();
        return null;
      }
      case "combobox": {
        const input = el.first();
        // 1) Open it without typing: short lists (gender, degree, yes/no) show every option, and typing
        //    "Decline to self-identify" would hide "I don't wish to answer".
        await input.click();
        if (await pickFromOpenList(ctx, str, f.label, input, 1800)) return null;
        // 2) Search lists (schools, cities): type the answer, then shorter versions of it.
        for (const q of queriesFor(str)) {
          await input.fill("");
          await input.pressSequentially(q, { delay: 25 });
          if (await pickFromOpenList(ctx, str, f.label, input)) return null;
        }
        // 3) Last resort: "Other", when the list has it.
        await input.fill("");
        await input.pressSequentially("Other", { delay: 25 });
        const other = await openOptions(ctx, input, 2000);
        const o = other?.texts.findIndex((t) => /^other\b/i.test(t)) ?? -1;
        if (other && o >= 0) {
          await other.items.nth(o).click();
          return null;
        }
        await input.fill("").catch(() => {});
        await input.press("Escape").catch(() => {});
        return `no dropdown option matched "${str}"`;
      }
      case "listbox": {
        await el.first().click();
        if (await pickFromOpenList(ctx, str, f.label, el.first())) return null;
        await ctx.locator("body").press("Escape").catch(() => {});
        return `no dropdown option matched "${str}"`;
      }
      default: {
        const input = el.first();
        await input.click({ timeout: 5000 }).catch(() => {});
        await input.fill(str);
        // Autocomplete text inputs (e.g. Greenhouse location) show suggestions.
        if ((await input.getAttribute("aria-autocomplete")) || (await input.getAttribute("aria-controls"))) await pickFromOpenList(ctx, str, f.label, input, 2500);
        return null;
      }
    }
  } catch (e) {
    return String(e).split("\n")[0].slice(0, 200);
  } finally {
    await jitter();
  }
}

async function clickChoice(l: Locator, onlyIfUnchecked = false) {
  const first = l.first();
  if (onlyIfUnchecked && (await first.isChecked().catch(() => false))) return;
  try {
    await first.check({ timeout: 4000 });
  } catch {
    // Visually hidden inputs: click the label instead.
    const id = await first.getAttribute("id");
    if (id) await first.page().locator(`label[for="${cssEsc(id)}"]`).first().click({ timeout: 4000 });
    else await first.check({ force: true });
  }
}

const cssEsc = (s: string) => s.replace(/["\\]/g, "\\$&");
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Fields that are required and still empty after filling. */
export async function missingRequired(ctx: Ctx, root?: string): Promise<Field[]> {
  const fields = await scanFields(ctx, root);
  return fields.filter((f) => f.required && !f.value);
}
