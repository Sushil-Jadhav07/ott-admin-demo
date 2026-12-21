/**
 * The demo data store, kept inside the page (no server, no database).
 * Document-style: collections of JSON documents. The first visit seeds it; every change is saved to this browser's localStorage,
 * so the data survives reloads. "Reset demo data" (Settings) wipes it and seeds again. Each visitor has their own copy.
 * Replace this module with real API adapters later.
 */
import { clearUploads } from "./uploads.js";

const KEY = "imaxx-admin-demo-v1"; // bump when the seed data changes shape
const ls = () => { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } };

/** Map<collection, Map<id, JSON string>>. Strings keep read/modify/write copies independent, like a real database row. */
let docs = null;
let seeder;
let seeding = false;
let timer;

export function registerSeeder(fn) { seeder = fn; }

function load() {
  try {
    const raw = ls()?.getItem(KEY);
    if (!raw) return null;
    const out = new Map();
    for (const [coll, items] of Object.entries(JSON.parse(raw))) out.set(coll, new Map(Object.entries(items).map(([id, doc]) => [id, JSON.stringify(doc)])));
    return out;
  } catch { return null; }
}

function writeNow() {
  clearTimeout(timer); timer = undefined;
  const storage = ls();
  if (!storage || !docs) return;
  let out = "{"; let firstColl = true;
  for (const [coll, items] of docs) {
    out += `${firstColl ? "" : ","}${JSON.stringify(coll)}:{`; firstColl = false;
    let first = true;
    for (const [id, json] of items) { out += `${first ? "" : ","}${JSON.stringify(id)}:${json}`; first = false; }
    out += "}";
  }
  try { storage.setItem(KEY, out + "}"); } catch { /* storage full or blocked: the demo keeps working for this tab */ }
}
function save() { if (!timer && ls()) timer = setTimeout(writeNow, 150); }
if (typeof addEventListener === "function") {
  addEventListener("pagehide", writeNow);
  addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") writeNow(); });
}

function seedFresh() {
  docs = new Map();
  seeding = true;
  try { seeder?.(); } finally { seeding = false; }
  writeNow();
}

/** Opens the store, seeding it on first use. */
export function db() {
  if (!docs && !seeding) {
    docs = load();
    if (!docs) seedFresh();
  }
  return docs;
}
export const ensureStore = db;

/** Wipe all documents and reseed. Used by the demo reset tool. */
export function resetStore() {
  seedFresh();
  clearUploads();
}

const keyOf = (o) => {
  const k = o.id ?? o.code ?? o.token;
  if (!k) throw new Error("Document needs id, code or token");
  return k;
};
const coll = (name) => { const d = db(); let m = d.get(name); if (!m) { m = new Map(); d.set(name, m); } return m; };

export const store = {
  all(name) { return [...coll(name).values()].map((j) => JSON.parse(j)); },
  get(name, id) {
    if (!id) return undefined;
    const j = coll(name).get(id);
    return j === undefined ? undefined : JSON.parse(j);
  },
  put(name, item, key) { coll(name).set(key ?? keyOf(item), JSON.stringify(item)); save(); return item; },
  /** Insert only if the key is free. Returns false when it already existed (used for idempotency). */
  insertOnce(name, item, key) {
    const k = key ?? keyOf(item), m = coll(name);
    if (m.has(k)) return false;
    m.set(k, JSON.stringify(item)); save();
    return true;
  },
  del(name, id) { coll(name).delete(id); save(); },
  where(name, pred) { return this.all(name).filter(pred); },
  first(name, pred) { return this.all(name).find(pred); },
  update(name, id, fn) {
    const cur = this.get(name, id);
    if (!cur) return undefined;
    fn(cur);
    this.put(name, cur, id);
    return cur;
  },
  count(name) { return coll(name).size; },
  /** Runs fn; if it throws, every change made inside is undone. */
  tx(fn) {
    const d = db();
    const snapshot = new Map([...d].map(([n, m]) => [n, new Map(m)]));
    try { return fn(); } catch (e) { docs = snapshot; save(); throw e; }
  },
};
