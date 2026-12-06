import type { Frame, Locator, Page } from "playwright";
import { bestOption, type Answer } from "./answers";
import { SCAN_JS, type Field } from "./scan";

type Ctx = Page | Frame;

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const jitter = () => pause(120 + Math.random() * 250);

/** Scan form fields, optionally only inside one element (e.g. a modal dialog). */
export async function scanFields(ctx: Ctx, root?: string): Promise<Field[]> {
  return (await ctx.evaluate(`(${SCAN_JS})(${JSON.stringify(root ?? null)})`)) as Field[];
}

const loc = (ctx: Ctx, key: string) => ctx.locator(`[data-applyer-key="${key}"]`);

async function pickFromOpenList(ctx: Ctx, desired: string): Promise<boolean> {
  const opts = ctx.locator('[role="option"]:visible, [data-automation-id="promptOption"]:visible');
  try {
    await opts.first().waitFor({ timeout: 3500 });
  } catch {
    return false;
  }
  const texts = (await opts.allInnerTexts()).map((t) => t.trim());
  const choice = bestOption(desired, texts);
  if (!choice) return false;
  await opts.nth(texts.indexOf(choice)).click();
  return true;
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
        const choice = bestOption(str, f.options || []);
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
          const choice = bestOption(String(w), f.options || []);
          if (!choice) return `no option matches "${w}"`;
          await clickChoice(el.and(ctx.locator(`[data-applyer-opt="${cssEsc(choice)}"]`)));
        }
        return null;
      }
      case "checkbox":
        if (val === true || /^(true|yes|y|1|checked)$/i.test(str)) await clickChoice(el.first(), true);
        return null;
      case "buttons": {
        const choice = bestOption(str, f.options || []);
        if (!choice) return `no option matches "${str}"`;
        await el.first().locator("button", { hasText: new RegExp(`^\\s*${escRe(choice)}\\s*$`, "i") }).first().click();
        return null;
      }
      case "combobox": {
        const input = el.first();
        await input.click();
        await input.fill("");
        await input.pressSequentially(str.slice(0, 60), { delay: 25 });
        if (await pickFromOpenList(ctx, str)) return null;
        // Some comboboxes need a shorter query (e.g. city only).
        const short = str.split(",")[0];
        if (short !== str) {
          await input.fill("");
          await input.pressSequentially(short, { delay: 25 });
          if (await pickFromOpenList(ctx, str)) return null;
        }
        await input.press("Escape").catch(() => {});
        return `no dropdown option matched "${str}"`;
      }
      case "listbox": {
        await el.first().click();
        if (await pickFromOpenList(ctx, str)) return null;
        await ctx.locator("body").press("Escape").catch(() => {});
        return `no dropdown option matched "${str}"`;
      }
      default: {
        const input = el.first();
        await input.click({ timeout: 5000 }).catch(() => {});
        await input.fill(str);
        // Autocomplete text inputs (e.g. Greenhouse location) show suggestions.
        if ((await input.getAttribute("aria-autocomplete")) || (await input.getAttribute("aria-controls"))) await pickFromOpenList(ctx, str);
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
