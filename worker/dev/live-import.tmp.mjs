import fs from "node:fs";
const BASE = "https://applyer-omega.vercel.app";
const email = `applyer-test-${Date.now()}@example.com`;
console.log("test account:", email);
let r = await fetch(BASE + "/api/auth/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "test-password-123" }) });
const cookie = r.headers.get("set-cookie").split(";")[0];
const H = { cookie };
r = await fetch(BASE + "/api/settings", { headers: H }); const s = await r.json(); console.log("llm:", JSON.stringify(s.llm));
r = await fetch(BASE + "/api/llm", { method: "POST", headers: { ...H, "content-type": "application/json" }, body: JSON.stringify({ action: "test" }) });
console.log("llm test:", r.status, (await r.text()).slice(0, 300));
const fd = new FormData(); fd.set("mode", "replace"); fd.set("file", new Blob([fs.readFileSync(process.argv[2])], { type: "application/pdf" }), "CV.pdf");
const t0 = Date.now();
r = await fetch(BASE + "/api/resume/import", { method: "POST", headers: H, body: fd });
console.log("import:", r.status, (Date.now() - t0) / 1000, "s", (await r.text()).slice(0, 600));
r = await fetch(BASE + "/api/status", { headers: H }); const st = await r.json(); console.log("logs:", JSON.stringify(st.logs?.slice(0, 5)));
for (const id of ["jake"]) { const t = Date.now(); r = await fetch(BASE + `/api/resume/templates/${id}`, { headers: H }); console.log("thumb", id, r.status, r.headers.get("content-type"), (Date.now() - t) / 1000, "s", r.ok ? "" : (await r.text()).slice(0, 300)); }
r = await fetch(BASE + "/api/account", { method: "POST", headers: { ...H, "content-type": "application/json" }, body: JSON.stringify({ action: "delete" }) });
console.log("deleted:", r.status);
