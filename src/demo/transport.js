/**
 * The "network" of this demo. The dashboard has no server: requests to /api/demo/* are answered by the demo backend in this folder,
 * running inside the page. Swap `demoFetch` for the real `fetch` (and a base URL) in src/lib/client.js to talk to a real API.
 *
 * Two layers:
 *   dispatch(request)  answers a Web Request with a Web Response (no browser APIs; the Node test runner uses it directly)
 *   demoFetch(url, init)  the browser entry: cookie jar, artwork and uploaded files turned into URLs an <img> or <video> can load
 */
import { handleAdmin } from "./admin-routes.js";
import "./seed.js"; // registers the demo data that fills an empty store
import { renderArt } from "./art.js";
import { getUpload } from "./uploads.js";

export const API_PREFIX = "/api/demo/";

export function dispatch(req) {
  const url = new URL(req.url);
  const segs = url.pathname.startsWith(API_PREFIX) ? url.pathname.slice(API_PREFIX.length).split("/").filter(Boolean) : [];
  return handleAdmin(req, segs);
}

/* ───────────── cookies (stand-in for the browser's own cookie handling) ───────────── */
const JAR_KEY = "imaxx-admin-demo-cookies";
const storage = () => { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } };

function makeJar() {
  let jar = {}; // name -> { value, exp }
  try { jar = JSON.parse(storage()?.getItem(JAR_KEY) ?? "{}"); } catch { jar = {}; }
  const save = () => { try { storage()?.setItem(JAR_KEY, JSON.stringify(jar)); } catch { /* ignore */ } };
  return {
    header() {
      const now = Date.now();
      return Object.entries(jar).filter(([, c]) => !c.exp || c.exp > now).map(([k, c]) => `${k}=${c.value}`).join("; ");
    },
    apply(raw) {
      if (!raw) return;
      for (const line of JSON.parse(raw)) {
        const [pair, ...attrs] = line.split(";").map((s) => s.trim());
        const i = pair.indexOf("="), name = pair.slice(0, i), value = pair.slice(i + 1);
        const age = attrs.map((a) => /^max-age=(-?\d+)$/i.exec(a)?.[1]).find(Boolean);
        if (value === "" || (age !== undefined && Number(age) <= 0)) delete jar[name];
        else jar[name] = { value, exp: age !== undefined ? Date.now() + Number(age) * 1000 : 0 };
      }
      save();
    },
  };
}
const jar = makeJar();

/* ───────────── artwork and uploaded files <-> URLs the page can load ───────────── */
const ART = "/art/", UPLOADS = "/demo-assets/uploads/";
const toPage = new Map(); // stored path -> blob: URL
const toStore = new Map(); // blob: URL -> stored path

function remember(path, blobUrl) { toPage.set(path, blobUrl); toStore.set(blobUrl, path); return blobUrl; }

/** /art/poster.svg?t=Title&h=200&s=rain  ->  generated SVG as a blob: URL. */
function artBlob(path) {
  const u = new URL(path, "http://demo.local");
  const kind = decodeURIComponent(u.pathname.slice(ART.length)).replace(/\.svg$/, "");
  const k = ["poster", "backdrop", "hero", "tile", "avatar"].includes(kind) ? kind : "poster";
  const svg = renderArt({ kind: k, title: u.searchParams.get("t") ?? "IMAXX", hue: Number(u.searchParams.get("h") ?? 210) || 210, style: u.searchParams.get("s") ?? "abstract" });
  return remember(path, URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })));
}

const isArt = (s) => typeof s === "string" && s.startsWith(ART) && s.length > ART.length;
const isUpload = (s) => typeof s === "string" && s.startsWith(UPLOADS);

function collectUploads(v, out) {
  if (typeof v === "string") { if (isUpload(v) && !toPage.has(v)) out.add(v); }
  else if (Array.isArray(v)) v.forEach((x) => collectUploads(x, out));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => collectUploads(x, out));
}
function mapOut(v) {
  if (typeof v === "string") return isArt(v) ? (toPage.get(v) ?? artBlob(v)) : isUpload(v) ? (toPage.get(v) ?? v) : v;
  if (Array.isArray(v)) return v.map(mapOut);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mapOut(x)]));
  return v;
}
function mapIn(v) {
  if (typeof v === "string") return toStore.get(v) ?? v;
  if (Array.isArray(v)) return v.map(mapIn);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mapIn(x)]));
  return v;
}

async function toPageResponse(res) {
  if (!(res.headers.get("content-type") ?? "").includes("json")) return res;
  const data = await res.json();
  const missing = new Set(); collectUploads(data, missing);
  await Promise.all([...missing].map(async (path) => {
    const blob = await getUpload(path.slice(UPLOADS.length));
    if (blob) remember(path, URL.createObjectURL(blob));
  }));
  const headers = new Headers(res.headers); headers.delete("content-length");
  return new Response(JSON.stringify(mapOut(data)), { status: res.status, statusText: res.statusText, headers });
}

/** Browser entry: same signature as fetch(). */
export async function demoFetch(input, init = {}) {
  const url = new URL(typeof input === "string" ? input : input.url, typeof location === "undefined" ? "http://demo.local" : location.origin);
  const headers = new Headers(init.headers);
  const cookie = jar.header(); if (cookie) headers.set("x-demo-cookie", cookie);
  let body = init.body;
  if (typeof body === "string" && (headers.get("content-type") ?? "").includes("json")) { try { body = JSON.stringify(mapIn(JSON.parse(body))); } catch { /* send as is */ } }
  const res = await dispatch(new Request(url, { method: init.method ?? "GET", headers, body }));
  jar.apply(res.headers.get("x-demo-cookies"));
  return toPageResponse(res);
}

/**
 * Links to /api/demo/* that download a file (CSV reports, invoice PDFs) would hit a static host and 404.
 * Answer them from the demo backend instead and save the result, the way the browser would have.
 */
export function installDownloads() {
  document.addEventListener("click", async (e) => {
    const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
    const href = a?.getAttribute("href");
    if (!a || !href?.startsWith(API_PREFIX) || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    const res = await demoFetch(href);
    if (!res.ok) { const b = await res.json().catch(() => ({})); window.alert(b.error?.message ?? `Download failed (${res.status})`); return; }
    const name = /filename="?([^";]+)"?/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "download";
    const link = document.createElement("a");
    link.href = URL.createObjectURL(await res.blob()); link.download = name;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  });
}
