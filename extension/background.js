// Applyer extension background: talks to your Applyer site and works through your queue,
// one job at a time, in a window of your own (signed-in) browser.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let state = { running: false, stop: false, done: 0, total: 0, log: [] };
const say = (line) => {
  state.log = [{ at: Date.now(), line }, ...state.log].slice(0, 60);
};

async function config() {
  return chrome.storage.local.get(["site", "token"]);
}

async function api(path, opts = {}) {
  const { site, token } = await config();
  if (!site || !token) return { ok: false, error: "Connect the extension to your Applyer account first." };
  try {
    const r = await fetch(site.replace(/\/$/, "") + path, {
      method: opts.method || "GET",
      headers: { authorization: `Bearer ${token}`, ...(opts.body ? { "content-type": "application/json" } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const isJson = (r.headers.get("content-type") || "").includes("json");
    const data = isJson ? await r.json() : await r.arrayBuffer();
    if (!r.ok) return { ok: false, error: (isJson && data.error) || `${r.status} ${r.statusText}` };
    const name = r.headers.get("x-filename");
    return { ok: true, data, filename: name ? decodeURIComponent(name) : null };
  } catch (e) {
    return { ok: false, error: `Can't reach Applyer: ${e}` };
  }
}

async function waitLoaded(tabId, timeout = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const t = await chrome.tabs.get(tabId).catch(() => null);
    if (!t) throw new Error("The tab was closed.");
    if (t.status === "complete") return;
    await sleep(400);
  }
}

async function inject(tabId) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ["lib/scan.js", "content.js"] });
}

/** Run the filler in a tab and follow the site through page loads (Apply → sign in → Next → …). */
async function driveTab(tabId, msg) {
  for (let pageLoad = 0; pageLoad < 10; pageLoad++) {
    await waitLoaded(tabId);
    await sleep(1500);
    await inject(tabId);
    try {
      const res = await chrome.tabs.sendMessage(tabId, msg);
      if (res) return res;
    } catch {
      // The page navigated mid-step (Apply / Next / sign in). Pick up again on the new page.
      await sleep(1500);
    }
  }
  return { status: "manual_required", reason: "The site kept reloading. The window is open for you." };
}

/** Open the job in its own window and apply. */
async function applyOne(app, dryRun) {
  const win = await chrome.windows.create({ url: app.url, focused: false, width: 1200, height: 900 });
  const tabId = win.tabs[0].id;
  let keepOpen = false;
  try {
    const res = await driveTab(tabId, { type: "run", appId: app.id, dryRun });
    keepOpen = res.status === "manual_required";
    return res;
  } catch (e) {
    return { status: "failed", reason: String(e).slice(0, 200) };
  } finally {
    // Leave the window open when you need to finish something there.
    if (!keepOpen) chrome.windows.remove(win.id).catch(() => {});
  }
}

/** "Fill this page": any job application you have open, even one Applyer didn't find. Never submits. */
async function fillCurrent() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab || !/^https?:/.test(tab.url || "")) return { status: "failed", reason: "Open a job application page first." };
  const me = await api("/api/extension/me");
  if (!me.ok) return { status: "failed", reason: me.error };
  say(`Filling ${new URL(tab.url).host}…`);
  // Forget the job read from the previous page this tab filled.
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => sessionStorage.removeItem("applyer-page") }).catch(() => {});
  const res = await driveTab(tab.id, { type: "run", appId: null, dryRun: true, current: true });
  say(res.reason || STATUS[res.status] || res.status);
  return res;
}

const STATUS = { filled: "Filled in", applied: "Applied", dry_run: "Practice run done", manual_required: "Needs you", failed: "Didn't work" };

async function runQueue() {
  if (state.running) return;
  state = { running: true, stop: false, done: 0, total: 0, log: state.log };
  try {
    const me = await api("/api/extension/me");
    if (!me.ok) return say(me.error);
    const q = await api("/api/extension/queue");
    if (!q.ok) return say(q.error);
    if (!q.data.length) return say("Nothing waiting. Applyer adds jobs here once it has tailored them.");
    let linkedinLeft = me.data.linkedin.maxPerDay - me.data.linkedin.usedToday;
    state.total = q.data.length;
    say(`${q.data.length} application${q.data.length === 1 ? "" : "s"} to go${me.data.dryRun ? " (practice mode: nothing gets submitted)" : ""}.`);
    for (const app of q.data) {
      if (state.stop) {
        say("Stopped.");
        break;
      }
      const isLinkedIn = /linkedin\.com/.test(app.url);
      if (isLinkedIn && linkedinLeft <= 0) {
        say(`Skipped ${app.title}: today's LinkedIn limit is reached.`);
        continue;
      }
      say(`Working on ${app.title} at ${app.company_name}…`);
      const res = await applyOne(app, me.data.dryRun);
      await api("/api/extension/result", { method: "POST", body: { applicationId: app.id, ...res } });
      say(`${STATUS[res.status] || res.status}: ${app.title}${res.reason ? `. ${res.reason}` : ""}`);
      if (isLinkedIn && (res.status === "applied" || res.status === "dry_run")) linkedinLeft--;
      state.done++;
      // Go at a human pace, slower on LinkedIn.
      await sleep(isLinkedIn ? 20000 + Math.random() * 25000 : 4000 + Math.random() * 4000);
    }
    say("All done for now.");
  } finally {
    state.running = false;
  }
}

/** Search LinkedIn (Easy Apply, last week) with your roles and send the results to Applyer. */
async function findLinkedIn() {
  const me = await api("/api/extension/me");
  if (!me.ok) return { ok: false, error: me.error };
  const levels = me.data.search.jobTypes.includes("any") ? "" : [me.data.search.jobTypes.includes("intern") ? "1" : "", me.data.search.jobTypes.includes("new_grad") ? "2" : ""].filter(Boolean).join(",");
  const places = [...(me.data.search.countries.includes("US") ? ["United States"] : []), ...(me.data.search.countries.includes("Canada") ? ["Canada"] : [])];
  const jobs = [];
  for (const kw of me.data.search.roleKeywords.slice(0, 2)) {
    for (const place of places.length ? places : ["United States"]) {
      const q = new URLSearchParams({ keywords: kw, location: place, f_TPR: "r604800", f_AL: "true" });
      if (levels) q.set("f_E", levels);
      say(`Searching LinkedIn: ${kw} in ${place}…`);
      const win = await chrome.windows.create({ url: `https://www.linkedin.com/jobs/search/?${q}`, focused: false, width: 1200, height: 900 });
      const tabId = win.tabs[0].id;
      try {
        await waitLoaded(tabId);
        await sleep(3500);
        const t = await chrome.tabs.get(tabId);
        if (/\/(login|authwall|checkpoint|signup)/.test(t.url || "")) return { ok: false, error: "Sign in to LinkedIn in this browser first." };
        await inject(tabId);
        jobs.push(...((await chrome.tabs.sendMessage(tabId, { type: "readLinkedIn" })) || []));
      } finally {
        chrome.windows.remove(win.id).catch(() => {});
      }
      await sleep(4000 + Math.random() * 4000);
    }
  }
  const unique = [...new Map(jobs.map((j) => [j.id, j])).values()];
  const r = await api("/api/extension/jobs", { method: "POST", body: { jobs: unique } });
  if (!r.ok) return r;
  say(`LinkedIn: ${unique.length} jobs read, ${r.data.added} new. Applyer is tailoring them now.`);
  return { ok: true, found: unique.length, added: r.data.added };
}

chrome.runtime.onMessage.addListener((msg, _sender, send) => {
  if (msg.type === "api") {
    api(msg.path, msg.opts).then(send);
    return true;
  }
  if (msg.type === "file") {
    api(`/api/extension/file?app=${msg.appId}&kind=${msg.kind}`).then((r) => {
      if (!r.ok) return send(r);
      const bytes = new Uint8Array(r.data);
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      send({ ok: true, base64: btoa(bin), filename: r.filename || "resume.pdf" });
    });
    return true;
  }
  if (msg.type === "start") {
    runQueue();
    send({ ok: true });
  }
  if (msg.type === "stop") {
    state.stop = true;
    send({ ok: true });
  }
  if (msg.type === "status") send(state);
  if (msg.type === "fillCurrent") {
    fillCurrent().then(send);
    return true;
  }
  if (msg.type === "findLinkedIn") {
    findLinkedIn().then(send);
    return true;
  }
  if (msg.type === "me") {
    api("/api/extension/me").then(send);
    return true;
  }
  if (msg.type === "queue") {
    api("/api/extension/queue").then(send);
    return true;
  }
  return false;
});

// ---------------------------------------------------------------- automatic runs
// "Keep applying while Chrome is open": work through the queue every few hours with no clicks.
const ALARM = "applyer-auto";
async function syncAlarm() {
  const { autoRun, autoHours } = await chrome.storage.local.get(["autoRun", "autoHours"]);
  await chrome.alarms.clear(ALARM);
  if (autoRun) chrome.alarms.create(ALARM, { delayInMinutes: 1, periodInMinutes: Math.max(1, Number(autoHours) || 1) * 60 });
}
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name !== ALARM) return;
  say("Automatic run started.");
  runQueue();
});
chrome.runtime.onStartup.addListener(syncAlarm);
chrome.runtime.onInstalled.addListener(syncAlarm);
chrome.storage.onChanged.addListener((changes) => {
  if (changes.autoRun || changes.autoHours) syncAlarm();
});
