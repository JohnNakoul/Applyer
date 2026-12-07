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
  // Prefix matches: "Next: Experience", "Continue to step 2", "Apply for this position"…
  const APPLY_RE = /^(apply( now| for this job| to this job| for this position| online)?|start (your )?application|i'?m interested|easy apply)\b/i;
  const APPLY_MANUAL_RE = /^apply manually\b/i;
  const NEXT_RE = /^(?!continue with)(next|continue|save (and|&) (continue|next)|review( (my |your )?application)?|proceed|go to next)\b/i;
  const SUBMIT_RE = /^(submit( (my |your )?application)?|send( my)? application|finish|complete application)\b/i;
  const SIGNIN_RE = /^(sign in|log ?in|continue|next|create account|sign up|register)\b/i;

  const label = (b) => (b.getAttribute("aria-label") || text(b) || b.value || "").trim();
  const buttons = (root, re) => [...root.querySelectorAll('button, [role="button"], a, input[type="submit"]')].filter((b) => visible(b) && re.test(label(b)));

  // Same matching rules as the server (src/lib/apply/answers.ts): accents, apostrophes and degree spellings don't matter,
  // and "I am NOT a veteran" never picks "I am a veteran".
  const norm = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const DECLINE = /decline|prefer not|don'?t wish|do not wish|don'?t want|do not want|not to (answer|say|disclose)|choose not|not wish to|rather not/i;
  const STOP = new Set(["of", "the", "a", "an", "in", "and", "to", "i", "am", "my", "or", "for", "at", "de", "degree"]);
  const SYNONYMS = [
    [/\b(masters?|meng|m eng|msc|m sc|mse|mas|mba|ma|ms|m s)\b/g, "master"],
    [/\b(bachelors?|beng|b eng|bsc|b sc|bse|bas|ba|bs|b s|baccalaureate|undergraduate)\b/g, "bachelor"],
    [/\b(phd|ph d|doctorate|doctoral|doctor)\b/g, "doctor"],
    [/\b(i am not a (protected )?veteran|not a (protected )?veteran|i have never served( in the military)?|never served( in the military)?|no military (service|experience))\b/g, "civilian"],
    [/\b(associates?)\b/g, "associate"],
    [/\b(engineering|engineer)\b/g, "engineering"],
    [/\b(usa|u s|us|united states of america)\b/g, "united states"],
  ];
  const canon = (s) => SYNONYMS.reduce((t, [re, to]) => t.replace(re, to), norm(s));
  const tokens = (s) => new Set(canon(s).split(" ").filter((w) => w && !STOP.has(w)).map((w) => (w.length > 4 ? w.replace(/s$/, "") : w)));
  const negated = (s) => /\b(not|no|never|dont|non|none|neither)\b/.test(norm(s));
  function bestOption(desired, options) {
    const d = norm(desired);
    if (!d || !options || !options.length) return null;
    if (DECLINE.test(desired)) {
      const o = options.find((x) => DECLINE.test(x));
      if (o) return o;
    }
    const exact = options.find((o) => norm(o) === d) || options.find((o) => canon(o) === canon(desired));
    if (exact) return exact;
    if (/^yes\b/.test(d)) return options.find((o) => /^yes\b/i.test(o.trim())) || null;
    if (/^no\b/.test(d)) return options.find((o) => /^no\b/i.test(o.trim())) || null;
    const same = options.filter((o) => negated(o) === negated(desired));
    const starts = same.find((o) => norm(o).startsWith(d) || d.startsWith(norm(o)));
    if (starts && norm(starts).length >= 2) return starts;
    const inc = same.find((o) => norm(o).length >= 3 && (norm(o).includes(d) || d.includes(norm(o))));
    if (inc) return inc;
    const dt = tokens(desired);
    let best = null;
    let bestScore = 0;
    for (const o of same) {
      const ot = tokens(o);
      const inter = [...dt].filter((t) => ot.has(t)).length;
      const score = inter / Math.max(1, Math.min(dt.size, ot.size)) + inter / Math.max(1, Math.max(dt.size, ot.size)) / 10;
      if (score > bestScore) {
        bestScore = score;
        best = o;
      }
    }
    return bestScore >= 0.5 ? best : null;
  }
  // Schools must really match: "Polytechnique Montréal" never becomes "Ecole Polytechnique".
  function sameName(desired, options) {
    const plain = (x) => new Set(norm(x).split(" ").filter((w) => w.length > 2 && !/^(ecole|universite|university|college|school|institute|of|the|de|du|des|and)$/.test(w)));
    const d = plain(desired);
    if (!d.size) return null;
    return options.find((o) => [...d].every((w) => plain(o).has(w))) || null;
  }
  // Nothing matches the wording: ask Applyer's AI which option means the same thing.
  async function aiPick(question, desired, options) {
    const r = await api("/api/extension/answers", { method: "POST", body: { pick: { question, desired, options } } });
    return (r && r.ok && r.data.choice) || null;
  }

  // React/Vue-controlled inputs ignore plain `el.value = …`; use the native setter and fire events.
  function setValue(el, v) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  /** Options of the dropdown that's open now: the list this input controls when it says which, else any visible one. */
  async function openOptions(input, tries = 14) {
    for (let i = 0; i < tries; i++) {
      const id = input && input.getAttribute("aria-controls");
      const scoped = id && document.getElementById(id);
      const opts = [...(scoped || document).querySelectorAll('[role="option"], [data-automation-id="promptOption"], .select__option')].filter(visible);
      const texts = opts.map(text);
      if (texts.some((t) => t && !/^(loading|searching|no (results|options|matches))/i.test(t))) return { opts, texts };
      await sleep(250);
    }
    return null;
  }
  async function pickOpenOption(desired, question, input, tries) {
    const open = await openOptions(input, tries);
    if (!open) return false;
    const isName = /school|university|college|institution/i.test(question || "");
    const c = (isName ? sameName(desired, open.texts) : bestOption(desired, open.texts)) || (await aiPick(question || "", desired, open.texts.slice(0, 120)));
    const i = c ? open.texts.indexOf(c) : -1;
    if (i < 0) return false;
    open.opts[i].click();
    return true;
  }
  /** What to type into a search dropdown, most specific first. */
  function queriesFor(desired) {
    const plain = desired.normalize("NFD").replace(/[̀-ͯ]/g, "");
    const words = plain.split(/[\s,()/-]+/).filter((w) => w.length >= 4 && !/^(of|the|and|university|college|school|institute)$/i.test(w));
    const longest = [...words].sort((a, b) => b.length - a.length);
    return [...new Set([desired.slice(0, 60), desired.split(",")[0], plain, ...longest.slice(0, 2), words[0]].filter((q) => q && q.trim().length > 1))].slice(0, 5);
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
        const c = bestOption(str, f.options || []) || (await aiPick(f.label, str, f.options || []));
        const o = c && [...el.options].find((x) => text(x) === c);
        if (!o) return `no option matches "${str}"`;
        setValue(el, o.value);
        return null;
      }
      case "radio":
      case "checkboxgroup": {
        for (const w of Array.isArray(val) ? val : [str]) {
          const c = bestOption(String(w), f.options || []) || (await aiPick(f.label, String(w), f.options || []));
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
        const c = bestOption(str, f.options || []) || (await aiPick(f.label, str, f.options || []));
        const b = c && [...el.querySelectorAll("button")].find((x) => text(x).toLowerCase() === c.toLowerCase());
        if (!b) return `no option matches "${str}"`;
        b.click();
        return null;
      }
      case "combobox": {
        // Open it first without typing: short lists show every option, and typing the answer could hide its synonym.
        el.focus();
        el.click();
        if (await pickOpenOption(str, f.label, el, 7)) return null;
        // Search lists (schools, cities): type the answer, then shorter versions of it.
        for (const q of queriesFor(str)) {
          setValue(el, q);
          if (await pickOpenOption(str, f.label, el)) return null;
        }
        // Last resort: "Other", when the list has it.
        setValue(el, "Other");
        const other = await openOptions(el, 8);
        const oi = other ? other.texts.findIndex((t) => /^other\b/i.test(t)) : -1;
        if (oi >= 0) {
          other.opts[oi].click();
          return null;
        }
        setValue(el, "");
        el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        return `no dropdown option matched "${str}"`;
      }
      case "listbox":
        el.click();
        return (await pickOpenOption(str, f.label, el)) ? null : `no dropdown option matched "${str}"`;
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

  const passwordField = () => [...document.querySelectorAll('input[type="password"]')].find(visible);
  const auto = (id) => [...document.querySelectorAll(`[data-automation-id="${id}"]`)].find(visible);
  const clickWorkday = (label, fallbackId) => {
    // Workday covers its buttons with a click-filter div.
    const filter = document.querySelector(`[data-automation-id="click_filter"][aria-label="${label}"]`);
    const b = filter || auto(fallbackId);
    if (b) b.click();
    return !!b;
  };

  /**
   * Sign in (or create the account) with the sign-in saved in Applyer for this site, else your email and default
   * job-site password. Tries each site at most twice per tab, so a wrong password never loops.
   */
  async function signIn() {
    const key = `applyer-signin-${location.host}`;
    const tries = Number(sessionStorage.getItem(key) || 0);
    if (tries >= 2) return "Couldn't sign in with your saved job-site password. Sign in here once (or fix the password in Applyer → Profile → Job-site sign-ins), then try again.";
    const r = await api(`/api/extension/login?host=${encodeURIComponent(location.host)}`);
    const login = r && r.ok ? r.data : null;
    if (!login || !login.password) return "This site needs an account. Save a job-site password in Applyer (Profile → Job-site sign-ins) and the extension signs in for you, or sign in here once.";
    sessionStorage.setItem(key, String(tries + 1));
    const pw = passwordField();
    const email = auto("email") || [...document.querySelectorAll('input[type="email"], input[name*="email" i], input[id*="email" i], input[name*="user" i], input[autocomplete="username"]')].find(visible);
    if (email) setValue(email, login.email);
    setValue(pw, login.password);
    const verify = auto("verifyPassword") || [...document.querySelectorAll('input[type="password"]')].filter(visible)[1];
    if (verify) setValue(verify, login.password);
    const agree = auto("createAccountCheckbox");
    if (agree && !agree.checked) agree.click();
    await sleep(400);
    if (auto("createAccountSubmitButton")) clickWorkday("Create Account", "createAccountSubmitButton");
    else if (auto("signInSubmitButton")) clickWorkday("Sign In", "signInSubmitButton");
    else {
      const form = pw.closest("form") || document;
      const btn = buttons(form, SIGNIN_RE)[0] || form.querySelector('button[type="submit"], input[type="submit"]');
      if (btn) btn.click();
      else pw.form && pw.form.requestSubmit && pw.form.requestSubmit();
    }
    await sleep(4000);
    // Workday: no account at this company yet → create one with the same email and password.
    if (passwordField() && auto("signInSubmitButton")) {
      const create = auto("createAccountLink") || buttons(document, /^create account$/i)[0];
      if (create) {
        create.click();
        await sleep(1500);
      }
    }
    return null;
  }

  async function run({ appId, dryRun, current }) {
    const used = [];
    const done = (status, reason) => ({ status, reason, answers: used.map((a) => ({ label: a.label, value: a.value, source: a.source, reusable: a.reusable })) });
    const linkedin = /linkedin\.com\/jobs/.test(location.href) || /linkedin\.com/.test(location.host);
    if (linkedin && /\/(login|authwall|checkpoint|signup)/.test(location.href)) return done("manual_required", "Sign in to LinkedIn in this browser, then try again.");
    // "Fill this page": describe the job from the page itself (the first time; later pages keep it).
    const pageInfo = current
      ? JSON.parse(sessionStorage.getItem("applyer-page") || "null") || {
          title: (document.querySelector("h1") && text(document.querySelector("h1"))) || document.title,
          company: (document.querySelector('meta[property="og:site_name"]') || {}).content || location.host.replace(/^(www|jobs|careers)\./, ""),
          url: location.href,
          description: (document.body.innerText || "").slice(0, 8000),
        }
      : null;
    if (pageInfo) sessionStorage.setItem("applyer-page", JSON.stringify(pageInfo));

    let lastSig = "";
    for (let step = 0; step < 16; step++) {
      await sleep(1200);
      const pageText = document.body.innerText || "";
      if (CONFIRM_RE.test(pageText)) return done("applied");
      if (window.__applyerCaptcha && window.__applyerCaptcha()) return done("manual_required", "The site showed a CAPTCHA. The tab is open for you to finish.");
      if (VERIFY_RE.test(pageText)) return done("manual_required", "The site sent you a verification code. Enter it in the open tab to finish.");
      if (/verify (your )?(email|account)|verification (email|link)/i.test(pageText) && passwordField() == null && /account/i.test(pageText))
        return done("manual_required", "The site created your account and sent a verification email. Click the link in it, then try again.");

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
      } else if (passwordField()) {
        const problem = await signIn();
        if (problem) return done("manual_required", problem);
        continue;
      } else if (window.__applyerScan(null).filter((f) => f.kind !== "checkbox").length < 2) {
        // Workday: "Apply" opens a choice; "Apply Manually" is the plain form.
        const apply = buttons(document, APPLY_MANUAL_RE)[0] || auto("applyManually") || auto("adventureButton") || buttons(document, APPLY_RE)[0];
        if (apply) {
          apply.click();
          await sleep(3500);
          continue;
        }
      }

      const scope = (root && document.querySelector(root)) || document;
      const fields = window.__applyerScan(root);
      const todo = fields.filter((f) => !f.value || f.kind === "file");
      if (todo.length) {
        const res = await api("/api/extension/answers", { method: "POST", body: { applicationId: appId || null, fields: todo, page: pageInfo || undefined } });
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

      const submit = buttons(scope, SUBMIT_RE)[0] || (/review/i.test(text(document.querySelector("h2"))) && auto("pageFooterNextButton"));
      if (submit) {
        if (current) return done("filled", "Everything is filled in. Check it over and press Submit yourself.");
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

      const next =
        buttons(scope, NEXT_RE)[0] ||
        auto("pageFooterNextButton") ||
        auto("bottom-navigation-next-button") ||
        // A form with one plain submit-type button that isn't labelled Submit is a "next page" button.
        (() => {
          const b = [...scope.querySelectorAll('form button[type="submit"], form input[type="submit"]')].filter(visible);
          return b.length === 1 && !SUBMIT_RE.test(label(b[0])) ? b[0] : null;
        })();
      if (!next) return done(current ? "filled" : "manual_required", current ? "Filled what's on this page. Continue yourself from here." : "Couldn't find a Next or Submit button. The tab is open for you.");
      const sig = location.href + "|" + fields.map((f) => f.label).join("|");
      if (sig === lastSig) {
        const err = [...document.querySelectorAll('[role="alert"], [data-automation-id="errorMessage"], .error, [class*="error" i]')].filter(visible).map(text).filter(Boolean)[0];
        return done("manual_required", `The form didn't move forward after Next${err ? `: "${err.slice(0, 120)}"` : " (a field may be invalid)"}. The tab is open for you.`);
      }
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
