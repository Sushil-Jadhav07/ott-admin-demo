/**
 * Files uploaded in the dashboard (artwork, videos). The demo has no server, so the bytes live in this browser (IndexedDB).
 * Where IndexedDB does not exist (the Node test runner) they live in memory.
 */
const DB = "imaxx-admin-demo-files", STORE = "uploads";
const memory = new Map();
let opening;

function idb() {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  opening ??= new Promise((resolve) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null); // private mode etc.: fall back to memory
  });
  return opening;
}
const wrap = (req) => new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });

export async function putUpload(name, blob) {
  memory.set(name, blob);
  const db = await idb();
  if (db) { try { await wrap(db.transaction(STORE, "readwrite").objectStore(STORE).put(blob, name)); } catch { /* kept in memory for this session */ } }
}

export async function getUpload(name) {
  if (memory.has(name)) return memory.get(name);
  const db = await idb();
  if (!db) return undefined;
  try {
    const blob = await wrap(db.transaction(STORE).objectStore(STORE).get(name));
    if (blob) memory.set(name, blob);
    return blob;
  } catch { return undefined; }
}

export async function clearUploads() {
  memory.clear();
  const db = await idb();
  if (db) { try { await wrap(db.transaction(STORE, "readwrite").objectStore(STORE).clear()); } catch { /* ignore */ } }
}
