// Sender push til sjefen når nokon melder eit nytt avvik i appen (sjå .github/workflows/avvik-varsel.yml).
// Kven som får varsel, står i data/varsel-sjef.json: {"ids":["pad787b"]}
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import webpush from "web-push";

const APP_URL = "https://kristoffertungesvik-stack.github.io/krambua-oppgaver/";
const DATA = "data";
const readJSON = f => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } };

const after = process.env.AFTER || "HEAD";
let before = process.env.BEFORE || "";
if (!before || /^0+$/.test(before)) before = `${after}~1`;
let added = [];
try { added = execSync(`git diff --name-only --diff-filter=A ${before} ${after} -- ${DATA}/avvik`, { encoding: "utf8" }).split("\n").filter(f => f.endsWith(".json")); }
catch (e) { console.log("Fann ikkje endringane:", e.message); }
const avvik = added.map(readJSON).filter(a => a && a.status !== "lukka");
if (!avvik.length) { console.log("Ingen nye avvik."); process.exit(0); }

const ids = new Set(((readJSON(path.join(DATA, "varsel-sjef.json")) || {}).ids) || ["pad787b"]);
const subsDir = path.join(DATA, "push");
const subs = fs.existsSync(subsDir) ? fs.readdirSync(subsDir).filter(f => f.endsWith(".json")).map(f => readJSON(path.join(subsDir, f))).filter(s => s && s.sub && ids.has(s.id)) : [];
if (!subs.length) { console.log("Ingen av mottakarane har slått på varsel."); process.exit(0); }

webpush.setVapidDetails("mailto:krissi0507@icloud.com", process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
const cut = (s, n) => (s = String(s || "")).length > n ? s.slice(0, n - 1) + "…" : s;
for (const a of avvik) {
  const payload = { title: `⚠️ Avvik: ${a.kategori}`, body: cut(`${a.namn ? a.namn + ": " : ""}${a.kva}`, 160), url: APP_URL };
  await Promise.all(subs.map(async s => {
    try { await webpush.sendNotification(s.sub, JSON.stringify(payload), { TTL: 86400, urgency: "high", timeout: 15000 }); console.log("Sendt til", s.id); }
    catch (e) { console.log("Feil for", s.id, e.statusCode || e.message); }
  }));
}
