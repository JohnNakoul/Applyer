const $ = (id) => document.getElementById(id);
const send = (msg) => chrome.runtime.sendMessage(msg);

async function show() {
  const { site, token } = await chrome.storage.local.get(["site", "token"]);
  if (!site || !token) {
    $("connect").hidden = false;
    $("main").hidden = true;
    return;
  }
  $("connect").hidden = true;
  $("main").hidden = false;
  const me = await send({ type: "me" });
  if (!me.ok) {
    $("countLabel").textContent = me.error;
    return;
  }
  $("who").textContent = me.data.email || "";
  $("practice").hidden = !me.data.dryRun;
  const q = await send({ type: "queue" });
  $("count").textContent = q.ok ? q.data.length : "–";
  $("countLabel").textContent = q.ok ? (q.data.length === 1 ? "application ready for your browser" : "applications ready for your browser") : q.error;
  await refresh();
}

async function refresh() {
  const s = await send({ type: "status" });
  $("start").disabled = s.running;
  $("start").textContent = s.running ? `Working… ${s.done}/${s.total}` : "Apply to my queue";
  $("stop").hidden = !s.running;
  $("log").innerHTML = "";
  for (const l of s.log) {
    const li = document.createElement("li");
    li.textContent = l.line;
    $("log").appendChild(li);
  }
}

$("save").onclick = async () => {
  const site = $("site").value.trim().replace(/\/$/, "");
  const token = $("token").value.trim();
  $("connectError").textContent = "";
  if (!/^https?:\/\//.test(site) || !token.startsWith("apx_")) {
    $("connectError").textContent = "Enter your Applyer website address and the token from its Extension page.";
    return;
  }
  // Connecting turns on hourly runs (Workday, Amazon and the other browser-only sites go through here); untick to stop.
  const { autoRun } = await chrome.storage.local.get(["autoRun"]);
  await chrome.storage.local.set({ site, token, ...(autoRun === undefined ? { autoRun: true, autoHours: 1 } : {}) });
  $("autoRun").checked = autoRun === undefined ? true : !!autoRun;
  const me = await send({ type: "me" });
  if (!me.ok) {
    await chrome.storage.local.remove(["token"]);
    $("connectError").textContent = me.error;
    return;
  }
  show();
};
$("fill").onclick = async () => {
  $("fill").disabled = true;
  $("fill").textContent = "Filling…";
  const r = await send({ type: "fillCurrent" });
  $("fill").disabled = false;
  $("fill").textContent = "Fill this page";
  if (r && r.reason) alert(r.reason);
  refresh();
};
$("start").onclick = async () => {
  await send({ type: "start" });
  refresh();
};
$("stop").onclick = async () => {
  await send({ type: "stop" });
  refresh();
};
$("linkedin").onclick = async () => {
  $("linkedin").disabled = true;
  $("linkedin").textContent = "Searching LinkedIn…";
  const r = await send({ type: "findLinkedIn" });
  $("linkedin").disabled = false;
  $("linkedin").textContent = r.ok ? `Found ${r.found} (${r.added} new)` : "Find LinkedIn jobs";
  if (!r.ok) alert(r.error);
  refresh();
};
$("open").onclick = async (e) => {
  e.preventDefault();
  const { site } = await chrome.storage.local.get(["site"]);
  chrome.tabs.create({ url: `${site}/actions` });
};
$("disconnect").onclick = async (e) => {
  e.preventDefault();
  await chrome.storage.local.remove(["token"]);
  show();
};

chrome.storage.local.get(["autoRun"]).then(({ autoRun }) => ($("autoRun").checked = !!autoRun));
$("autoRun").onchange = (e) => chrome.storage.local.set({ autoRun: e.target.checked, autoHours: 1 });

show();
setInterval(refresh, 2000);
