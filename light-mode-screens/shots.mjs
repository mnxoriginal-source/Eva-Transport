// Headless Chrome screenshots of every page, via the DevTools protocol (no extra packages).
// Needs the web app on :8090 (proxy to the API on the DEMO database).
// node shots.mjs <outDir> <theme light|dark> <lang en|ar> [width height]
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const [outDir, theme = "light", lang = "en", W = "1366", H = "860"] = process.argv.slice(2);
const BASE = "http://localhost:8090";
const PW = { admin: "Demo#Admin2026", user: "Demo#User2026" }; // demo-database logins from SETUP_GUIDE.md §14
const accounts = {
  admin: ["admin@eva-demo.test", PW.admin],
  bus: ["hassan.mahmoud@horizon-ceramics.test", PW.user],
  truck: ["karim.saeed@horizon-ceramics.test", PW.user],
  worker: ["nour.ashraf@horizon-ceramics.test", PW.user],
};
const plan = [
  [null, ["/", "landing"], ["/intro/worker", "intro-worker"], ["/login", "login"], ["/feature/worker/live-tracking", "feature"], ["/no-such-page", "404"]],
  ["worker", ["/worker", "worker-dashboard"], ["/worker?tab=map", "worker-map"], ["/worker?tab=messages", "worker-messages"], ["/worker?tab=notifications", "worker-notifications"], ["/worker?tab=report", "worker-report"], ["/profile", "profile"]],
  ["bus", ["/bus-driver", "bus-dashboard"], ["/bus-driver?tab=map", "bus-map"], ["/bus-driver?tab=workers", "bus-workers"], ["/bus-driver?tab=status", "bus-status"], ["/bus-driver?tab=reports", "bus-reports"], ["/bus-driver?tab=messages", "bus-messages"]],
  ["truck", ["/truck-driver", "truck-dashboard"], ["/truck-driver?tab=deliveries", "truck-deliveries"], ["/truck-driver?tab=map", "truck-map"], ["/truck-driver?tab=reports", "truck-reports"]],
  ["admin", ...["dashboard", "map", "users", "companies", "employees", "fleet", "drivers", "trips", "reports", "maintenance", "analytics", "messages", "notifications", "settings"]
    .map((t) => [t === "dashboard" ? "/admin" : `/admin?tab=${t}`, `admin-${t}`])],
];

const port = 9300 + Math.floor(Math.random() * 500);
const profile = path.join(os.tmpdir(), `eva-shots-${port}`);
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", [
  "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", `--window-size=${W},${H}`,
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ws, id = 0; const pending = new Map();
async function connect() {
  for (let i = 0; i < 50; i++) { try { const v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); ws = new WebSocket(v.webSocketDebuggerUrl); break; } catch { await sleep(200); } }
  await new Promise((r) => ws.addEventListener("open", r));
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
}
let sid;
const send = (method, params = {}, s = sid) => new Promise((res, rej) => { const i = ++id; pending.set(i, (m) => (m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result))); ws.send(JSON.stringify({ id: i, method, params, sessionId: s })); });
const evaluate = async (expr) => (await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result.value;

async function main() {
  mkdirSync(outDir, { recursive: true });
  await connect();
  const { targetId } = await send("Target.createTarget", { url: "about:blank" }, undefined);
  ({ sessionId: sid } = await send("Target.attachToTarget", { targetId, flatten: true }, undefined));
  await send("Page.enable"); await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: +W, height: +H, deviceScaleFactor: 1, mobile: +W < 768 });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  // The app always opens dark (ThemeProvider); switch the root class like the toggle does.
  const go = async (url) => {
    await send("Page.navigate", { url: BASE + url }); await sleep(3500);
    await evaluate(`document.documentElement.classList.remove("dark","light"); document.documentElement.classList.add("${theme}"); true`);
    // wait (max 25 s) until every OpenStreetMap tile on the page has loaded
    await evaluate(`(async () => { for (let i = 0; i < 50; i++) { const t = [...document.querySelectorAll(".leaflet-tile")]; if (t.every((x) => x.complete && x.naturalWidth > 0)) return true; await new Promise((r) => setTimeout(r, 500)); } return false; })()`);
    await sleep(800);
  };
  const only = process.env.SHOTS_ONLY ? new RegExp(process.env.SHOTS_ONLY) : null; // e.g. SHOTS_ONLY=map|dashboard
  for (const [who, ...all] of plan) {
    const pages = only ? all.filter(([, n]) => only.test(n)) : all;
    if (!pages.length) continue;
    await send("Network.clearBrowserCookies");
    await go("/");
    await evaluate(`localStorage.setItem("eva-lang","${lang}"); true`);
    if (who) {
      const [email, pw] = accounts[who];
      const status = await evaluate(`fetch("/api/auth/login",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:${JSON.stringify(email)},password:${JSON.stringify(pw)}})}).then(r=>r.status)`);
      if (status !== 200) { console.error(`login ${who} → ${status}`); continue; }
    }
    for (const [url, name] of pages) {
      await go(url);
      const { data } = await send("Page.captureScreenshot", { format: "png" });
      writeFileSync(path.join(outDir, `${name}.png`), Buffer.from(data, "base64"));
      process.stdout.write(`${name} `);
    }
  }
  console.log("\ndone");
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => { chrome.kill(); setTimeout(() => { try { rmSync(profile, { recursive: true, force: true }); } catch {} }, 1500); });
