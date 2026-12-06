// Applyer content script: fills one job application on the current page, step by step.
// Needs lib/scan.js (window.__applyerScan / __applyerCaptcha), injected right before this file.
(() => {
  if (window.__applyerLoaded) return;
  window.__applyerLoaded = true;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const api = (path, opts) => chrome.runtime.sendMessage({ type: "api", path, opts });
  const text = (el) => ((el && (el.innerText || el.textContent)) || "").replace(/\s+/g, " ").trim();
  const visible = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
  };

  const CONFIRM_RE = /thank(s| you) for (applying|your (application|interest))|application (has been |was )?(submitted|received|sent)|we('|’)ve received your application|successfully (submitted|applied)|your application (is complete|is in|was sent)/i;
  const VERIFY_RE = /(verification|security) code|enter the code (we )?sent/i;
  const APPLY_RE = /^(apply( now| for this job| to this job| online)?|start (your )?application|i'?m interested)$/i;
  const NEXT_RE = /^(next|continue|save (and|&) continue|save and next|review( application| your application)?|proceed|next step|continue to next step)$/i;
  const SUBMIT_RE = /^(submit( (my |your )?application)?|send application|finish|complete application)$/i;

  const label = (b) => (b.getAttribute("aria-label") || text(b) || b.value || "").trim();
  const buttons = (root, re) => [...root.querySelectorAll('button, [role="button"], a, input[type="submit"]')].filter((b) => visible(b) && re.test(label(b)));

  // Same matching rules as the server (src/lib/apply/answers.ts).
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const DECLINE = /decline|prefer not|don'?t wish|do not wish|not to (answer|say|disclose)|choose not|not wish to/i;
  function bestOption(desired, options) {
    const d = norm(desired);
    if (!d || !options || !options.length) return null;
    if (DECLINE.test(desired)) {
      const o = options.find((x) => DECLINE.test(x));
      if (o) return o;
    }
    const exact = options.find((o) => norm(o) === d);
    if (exact) return exact;
    if (/^yes\b/.test(d)) return options.find((o) => /^yes\b/i.test(o.trim())) || null;
    if (/^no\b/.test(d)) return options.find((o) => /^no\b/i.test(o.trim())) || null;
    const starts = options.find((o) => norm(o).startsWith(d) || d.startsWith(norm(o)));
    if (starts && norm(starts).length >= 2) return starts;
    const inc = options.find((o) => norm(o).length >= 3 && (norm(o).includes(d) || d.includes(norm(o))));
    if (inc) return inc;
    const dt = new Set(d.split(" "));
    let best = null;
    let bestScore = 0;
    for (const o of options) {
      const ot = new Set(norm(o).split(" "));
      const inter = [...dt].filter((t) => ot.has(t)).length;
      const score = inter / Math.max(1, Math.min(dt.size, ot.size));
      if (score > bestScore) {
        bestScore = score;
        best = o;
      }
    }
    return bestScore >= 0.5 ? best : null;
  }

  // React/Vue-controlled inputs ignore plain `el.value = …`; use the native setter and fire events.
  function setValue(el, v) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  async function pickOpenOption(desired) {
    for (let i = 0; i < 14; i++) {
      const opts = [...document.querySelectorAll('[role="option"], [data-automation-id="promptOption"]')].filter(visible);
      if (opts.length) {
        const texts = opts.map(text);
        const c = bestOption(desired, texts);
        if (!c) return false;
        opts[texts.indexOf(c)].click();
        return true;
      }
      await sleep(250);
    }
    return false;
  }

  async function fileFor(kind, appId) {
    const r = await chrome.runtime.sendMessage({ type: "file", appId, kind });
    if (!r || !r.ok) return null;
    const bytes = Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0));
    return new File([bytes], r.filename, { type: "application/pdf" });
  }

  async function fill(f, a, appId, scope) {
    const els = [...scope.querySelectorAll(`[data-applyer-key="${f.key}"]`)];
    const el = els[0];
    if (!el) return "field disappeared";
    const val = a.value;
    const str = Array.isArray(val) ? val.join(", ") : String(val);
    switch (f.kind) {
      case "file": {
        const file = await fileFor(str === "__COVER__" ? "cover" : "resume", appId);
        if (!file) return "file not available";
        const dt = new DataTransfer();
        dt.items.add(file);
        el.files = dt.files;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        await sleep(1800);
        return null;
      }
      case "select": {
        const c = bestOption(str, f.options || []);
        const o = c && [...el.options].find((x) => text(x) === c);
        if (!o) return `no option matches "${str}"`;
        setValue(el, o.value);
        return null;
      }
      case "radio":
      case "checkboxgroup": {
        for (const w of Array.isArray(val) ? val : [str]) {
          const c = bestOption(String(w), f.options || []);
          const input = c && els.find((e) => e.dataset.applyerOpt === c);
          if (!input) return `no option matches "${w}"`;
          if (!input.checked) ((input.labels && input.labels[0]) || input).click();
        }
        return null;
      }
      case "checkbox":
        if ((val === true || /^(true|yes|y|1|checked)$/i.test(str)) && !el.checked) ((el.labels && el.labels[0]) || el).click();
        return null;
      case "buttons": {
        const c = bestOption(str, f.options || []);
        const b = c && [...el.querySelectorAll("button")].find((x) => text(x).toLowerCase() === c.toLowerCase());
        if (!b) return `no option matches "${str}"`;
        b.click();
        return null;
      }
      case "combobox": {
        el.focus();
        el.click();
        setValue(el, str.slice(0, 60));
        if (await pickOpenOption(str)) return null;
        const short = str.split(",")[0];
        if (short !== str) {
          setValue(el, short);
          if (await pickOpenOption(str)) return null;
        }
        el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        return `no dropdown option matched "${str}"`;
      }
      case "listbox":
        el.click();
        return (await pickOpenOption(str)) ? null : `no dropdown option matched "${str}"`;
      default:
        el.focus();
        setValue(el, str);
        el.dispatchEvent(new Event("blur", { bubbles: true }));
        return null;
    }
  }

  async function discardLinkedIn() {
    const dismiss = document.querySelector('button[aria-label="Dismiss"]');
    if (dismiss) dismiss.click();
    await sleep(700);
    const discard = buttons(document, /^discard$/i)[0];
    if (discard) discard.click();
  }

  async function run({ appId, dryRun }) {
    const used = [];
    const done = (status, reason) => ({ status, reason, answers: used.map((a) => ({ label: a.label, value: a.value, source: a.source, reusable: a.reusable })) });
    const linkedin = /linkedin\.com\/jobs/.test(location.href) || /linkedin\.com/.test(location.host);
    if (linkedin && /\/(login|authwall|checkpoint|signup)/.test(location.href)) return done("manual_required", "Sign in to LinkedIn in this browser, then try again.");

    let lastSig = "";
    for (let step = 0; step < 16; step++) {
      await sleep(1200);
      const pageText = document.body.innerText || "";
      if (CONFIRM_RE.test(pageText)) return done("applied");
      if (window.__applyerCaptcha && window.__applyerCaptcha()) return done("manual_required", "The site showed a CAPTCHA. The tab is open for you to finish.");
      if (VERIFY_RE.test(pageText)) return done("manual_required", "The site sent you a verification code. Enter it in the open tab to finish.");

      let root = null;
      if (linkedin) {
        const dlg = document.querySelector('[role="dialog"]');
        if (!dlg || !visible(dlg)) {
          const easy = [...document.querySelectorAll("button")].find((b) => visible(b) && /easy apply/i.test(label(b)));
          if (!easy) {
            if (/\bapplied\b/i.test(text(document.querySelector("main")))) return done("applied", "LinkedIn shows you already applied.");
            return done("manual_required", "This LinkedIn job applies on the company's own site.");
          }
          easy.click();
          await sleep(2000);
          continue;
        }
        root = '[role="dialog"]';
        if (/application (was )?sent/i.test(text(dlg))) {
          const doneBtn = buttons(dlg, /^(done|dismiss)$/i)[0];
          if (doneBtn) doneBtn.click();
          return done("applied");
        }
      } else if (window.__applyerScan(null).filter((f) => f.kind !== "checkbox").length < 2) {
        const apply = buttons(document, APPLY_RE)[0];
        if (apply) {
          apply.click();
          await sleep(3500);
          continue;
        }
        if (document.querySelector('input[type="password"]')) return done("manual_required", "Sign in to this site in your browser, then try again.");
      }

      const scope = (root && document.querySelector(root)) || document;
      const fields = window.__applyerScan(root);
      const todo = fields.filter((f) => !f.value || f.kind === "file");
      if (todo.length) {
        const res = await api("/api/extension/answers", { method: "POST", body: { applicationId: appId, fields: todo } });
        if (!res || !res.ok) return done("failed", (res && res.error) || "Couldn't get answers from Applyer.");
        for (const a of res.data.answers) {
          const f = todo.find((x) => x.key === a.key);
          if (!f) continue;
          const err = await fill(f, a, appId, scope);
          if (!err) used.push(a);
          await sleep(150 + Math.random() * 300);
        }
      }
      await sleep(700);

      const missing = window.__applyerScan(root).filter((f) => f.required && !f.value);
      if (missing.length) return done("manual_required", `Couldn't fill ${missing.slice(0, 4).map((m) => `"${m.label.slice(0, 50)}"`).join(", ")}. The tab is open for you.`);

      const submit = buttons(scope, SUBMIT_RE)[0];
      if (submit) {
        if (dryRun) {
          if (linkedin) await discardLinkedIn();
          return done("dry_run", "Practice mode: filled everything and stopped before submitting.");
        }
        // Don't follow every company you apply to on LinkedIn.
        const follow = scope.querySelector('input[type="checkbox"][id*="follow"]');
        if (follow && follow.checked) ((follow.labels && follow.labels[0]) || follow).click();
        submit.click();
        await sleep(4000);
        continue; // the next pass looks for the confirmation
      }

      const next = buttons(scope, NEXT_RE)[0];
      if (!next) return done("manual_required", "Couldn't find a Next or Submit button. The tab is open for you.");
      const sig = location.href + "|" + fields.map((f) => f.label).join("|");
      if (sig === lastSig) return done("manual_required", "The form didn't move forward after Next (a field may be invalid). The tab is open for you.");
      lastSig = sig;
      next.click();
      await sleep(2400);
    }
    return done("manual_required", "The application had more steps than expected.");
  }

  /** LinkedIn search results → job cards. */
  async function readLinkedInResults() {
    for (let i = 0; i < 6; i++) {
      const list = document.querySelector(".jobs-search-results-list, .scaffold-layout__list, main");
      if (list) list.scrollBy(0, 1600);
      window.scrollBy(0, 1600);
      await sleep(900 + Math.random() * 600);
    }
    return [...document.querySelectorAll('a[href*="/jobs/view/"]')]
      .map((a) => {
        const m = (a.getAttribute("href") || "").match(/\/jobs\/view\/(\d+)/);
        const card = a.closest("li") || a.parentElement;
        const lines = ((card && card.innerText) || a.innerText).split("\n").map((x) => x.trim()).filter(Boolean);
        const title = (a.getAttribute("aria-label") || lines[0] || "").replace(/ with verification$/i, "").trim();
        const rest = lines.filter((l) => l !== title && !/^(promoted|easy apply|viewed|actively reviewing|be an early applicant)/i.test(l));
        return { id: m ? m[1] : "", title, company: rest[0] || "", location: rest[1] || "" };
      })
      .filter((x) => x.id && x.title);
  }

  chrome.runtime.onMessage.addListener((msg, _sender, send) => {
    if (msg.type === "run") {
      run(msg).then(send);
      return true;
    }
    if (msg.type === "readLinkedIn") {
      readLinkedInResults().then(send);
      return true;
    }
    return false;
  });
})();
