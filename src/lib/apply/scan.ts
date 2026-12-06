/**
 * In-page scripts. Kept as plain JS strings: TS transpilers (tsx/esbuild) can inject helpers
 * like __name into functions, which don't exist inside the browser page.
 */

export type FieldKind =
  | "text" | "textarea" | "email" | "tel" | "url" | "number" | "date"
  | "select" | "radio" | "checkbox" | "checkboxgroup" | "file" | "combobox" | "listbox" | "buttons";

export type Field = {
  key: string;
  kind: FieldKind;
  label: string;
  required: boolean;
  options?: string[];
  value?: string;
};

export const SCAN_JS = String.raw`((rootSel) => {
  const scope = (rootSel && document.querySelector(rootSel)) || document;
  let n = Number(document.body.dataset.applyerN || 0);
  const out = [];
  const clean = (t) => (t || '').replace(/\s+/g, ' ').trim();
  const textOf = (el) => (el ? clean(el.innerText || el.textContent) : '');
  const visible = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  const keyOf = (el) => { if (!el.dataset.applyerKey) el.dataset.applyerKey = 'f' + (++n); return el.dataset.applyerKey; };
  const byIds = (ids) => clean((ids || '').split(/\s+/).map((id) => textOf(document.getElementById(id))).join(' '));
  const questionText = (el) => {
    // A container may hold its own heading (e.g. <fieldset><label>Question</label><div>options…</div>).
    const own = el.querySelector && el.querySelector(':scope > legend, :scope > label, :scope > h3, :scope > h4');
    if (own && !own.querySelector('input,select,textarea') && textOf(own)) return textOf(own);
    const fs = el.closest('fieldset');
    if (fs) { const lg = fs.querySelector('legend'); if (lg && textOf(lg)) return textOf(lg); }
    const rg = el.closest('[role=radiogroup],[role=group]');
    if (rg) {
      const t = byIds(rg.getAttribute('aria-labelledby')) || rg.getAttribute('aria-label');
      if (t) return t;
    }
    let cur = el;
    for (let i = 0; i < 6 && cur; i++) {
      let sib = cur.previousElementSibling;
      while (sib) {
        const t = textOf(sib);
        if (t && t.length < 500 && !sib.querySelector('input,select,textarea,button')) return t;
        if (sib.querySelector('input,select,textarea')) break;
        sib = sib.previousElementSibling;
      }
      cur = cur.parentElement;
    }
    return '';
  };
  const labelFor = (el) => {
    let t = '';
    if (el.labels && el.labels.length) t = textOf(el.labels[0]);
    if (!t) t = byIds(el.getAttribute('aria-labelledby'));
    if (!t) t = el.getAttribute('aria-label') || '';
    if (!t) { const l = el.closest('label'); if (l) t = textOf(l); }
    if (!t) t = questionText(el);
    if (!t) t = el.getAttribute('placeholder') || el.getAttribute('name') || '';
    return clean(t).slice(0, 400);
  };
  const isReq = (el, label) => !!el.required || el.getAttribute('aria-required') === 'true' || /\*|✱|\(required\)/i.test(label);
  const stripReq = (l) => clean(l.replace(/[*✱]/g, '').replace(/\(required\)/i, ''));

  const groups = new Map();
  const els = Array.from(scope.querySelectorAll('input, textarea, select, button[aria-haspopup="listbox"]'));
  for (const el of els) {
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute('type') || (tag === 'input' ? 'text' : tag)).toLowerCase();
    if (tag === 'input' && ['hidden', 'submit', 'button', 'reset', 'image'].includes(type)) continue;
    if (el.disabled) continue;
    if (type === 'file') {
      // The <label> of a file input is often just the "Attach" button; the field name sits above it.
      const own = labelFor(el);
      const q = questionText(el);
      const ctx = clean((q && q !== own ? q + ' ' : '') + (/^(attach|upload|browse|choose file)/i.test(own) ? '' : own)) || own;
      out.push({ key: keyOf(el), kind: 'file', label: stripReq(ctx).slice(0, 200), required: isReq(el, ctx), value: el.files && el.files.length ? el.files[0].name : '' });
      continue;
    }
    // Hidden mirror inputs that dropdown widgets (e.g. react-select) use for validation.
    if (el.getAttribute('aria-hidden') === 'true') continue;
    if (el.tabIndex === -1 && Number(getComputedStyle(el).opacity) < 0.1) continue;
    if (type === 'radio' || type === 'checkbox') {
      const lab = el.labels && el.labels[0];
      if (!visible(el) && !visible(lab) && !visible(el.parentElement)) continue;
      const gk = type + ':' + (el.name || '__' + keyOf(el));
      if (!groups.has(gk)) groups.set(gk, { type, els: [] });
      groups.get(gk).els.push(el);
      continue;
    }
    if (!visible(el)) continue;
    const label = labelFor(el);
    const base = { key: keyOf(el), label: stripReq(label), required: isReq(el, label) };
    if (tag === 'select') {
      const options = Array.from(el.options).map((o) => clean(o.text)).filter((t) => t && !/^(select|choose|--|please select)/i.test(t));
      out.push({ ...base, kind: 'select', options, value: el.selectedIndex > 0 ? clean(el.options[el.selectedIndex].text) : '' });
    } else if (tag === 'button') {
      const v = textOf(el);
      out.push({ ...base, kind: 'listbox', value: /^select( one)?$/i.test(v) ? '' : v });
    } else if (el.getAttribute('role') === 'combobox' || el.getAttribute('aria-autocomplete') === 'list') {
      let shown = '';
      let c = el.parentElement;
      for (let i = 0; i < 4 && c && !shown; i++) {
        const sv = c.querySelector('[class*="single-value"],[class*="singleValue"],[class*="multi-value"]');
        if (sv) shown = textOf(sv);
        c = c.parentElement;
      }
      out.push({ ...base, kind: 'combobox', value: el.value || shown });
    } else {
      if (el.readOnly) continue;
      const kind = tag === 'textarea' ? 'textarea' : (['email', 'tel', 'url', 'number', 'date'].includes(type) ? type : 'text');
      out.push({ ...base, kind, value: el.value || '' });
    }
  }

  // Checkboxes with distinct names that sit under one question (e.g. Ashby "How did you hear about us?")
  // are merged into a single checkbox group keyed by that question.
  const singles = [];
  for (const [gk, g] of groups) if (g.type === 'checkbox' && g.els.length === 1) singles.push([gk, g.els[0]]);
  // Smallest ancestor (within a few levels) holding 2+ controls, all of them checkboxes: the option list.
  const cbContainer = (el) => {
    let c = el.parentElement;
    for (let i = 0; i < 6 && c; i++) {
      const ins = Array.from(c.querySelectorAll('input:not([type=hidden]), select, textarea'));
      if (!ins.every((x) => x.type === 'checkbox')) return null;
      if (ins.length >= 2) return c;
      c = c.parentElement;
    }
    return null;
  };
  const byContainer = new Map();
  for (const [gk, el] of singles) {
    const c = cbContainer(el);
    if (!c) {
      const own = el.labels && el.labels[0] ? textOf(el.labels[0]) : '';
      const q = questionText(el);
      if (q && q !== own && own.length < 40) el.dataset.applyerQuestion = q; // short labels like "Yes" / "I agree" need the question
      continue;
    }
    if (!byContainer.has(c)) byContainer.set(c, []);
    byContainer.get(c).push([gk, el]);
  }
  for (const [c, members] of byContainer) {
    if (members.length < 2) continue;
    for (const [gk] of members) groups.delete(gk);
    groups.set('cbc:' + keyOf(members[0][1]), { type: 'checkbox', els: members.map((m) => m[1]), question: questionText(c) });
  }

  for (const g of groups.values()) {
    const first = g.els[0];
    if (g.type === 'radio' || g.els.length > 1) {
      const key = keyOf(first);
      const options = g.els.map((e) => {
        e.dataset.applyerKey = key;
        const o = clean((e.labels && e.labels[0] ? textOf(e.labels[0]) : '') || e.getAttribute('aria-label') || e.value);
        e.dataset.applyerOpt = o;
        return o;
      });
      const q = g.question || questionText(first);
      out.push({
        key, kind: g.type === 'radio' ? 'radio' : 'checkboxgroup', label: stripReq(q), options,
        required: g.els.some((e) => e.required) || /\*|✱/.test(q),
        value: g.els.filter((e) => e.checked).map((e) => e.dataset.applyerOpt).join(', '),
      });
    } else {
      const own = labelFor(first) || questionText(first);
      const label = first.dataset.applyerQuestion ? first.dataset.applyerQuestion + ' — ' + own : own;
      out.push({ key: keyOf(first), kind: 'checkbox', label: stripReq(label), required: isReq(first, label), value: first.checked ? 'true' : '' });
    }
  }

  // Yes/No answered with buttons (e.g. Ashby)
  const btnParents = new Map();
  for (const b of scope.querySelectorAll('button')) {
    if (!/^(yes|no)$/i.test(textOf(b)) || !visible(b)) continue;
    const p = b.parentElement;
    if (!btnParents.has(p)) btnParents.set(p, []);
    btnParents.get(p).push(b);
  }
  for (const [p, bs] of btnParents) {
    if (bs.length < 2) continue;
    const key = keyOf(p);
    const q = questionText(p);
    const sel = bs.find((b) => b.getAttribute('aria-pressed') === 'true' || /active|selected|checked/i.test(b.className));
    out.push({ key, kind: 'buttons', label: stripReq(q), required: /\*|✱/.test(q), options: bs.map(textOf), value: sel ? textOf(sel) : '' });
  }

  document.body.dataset.applyerN = String(n);
  return out;
})`;

export const CAPTCHA_JS = String.raw`(() => {
  const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 30 && r.height > 30 && getComputedStyle(el).visibility !== 'hidden'; };
  const frames = Array.from(document.querySelectorAll('iframe'));
  const challenge = frames.some((f) => /recaptcha\/.*bframe|hcaptcha\.com.*(challenge|hcaptcha)|challenges\.cloudflare\.com/i.test(f.src || '') && vis(f));
  const checkbox = frames.some((f) => /recaptcha\/.*anchor|hcaptcha\.com/i.test(f.src || '') && vis(f) && !/size=invisible/i.test(f.src || ''));
  const text = /verify you are (a )?human|are you a robot|complete the captcha|press (and|&) hold/i.test(document.body.innerText || '');
  return challenge || checkbox || text;
})()`;

export const PAGE_TEXT_JS = `(document.body.innerText || '').slice(0, 20000)`;
