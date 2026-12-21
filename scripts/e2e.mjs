// API checks for the Admin's demo backend (src/demo), run in-process: no server is needed.
// Usage: npm run test:api
// Everything here uses only the Admin's own demo store. Flows that need the Viewer app are listed in docs/integration-tests.md.
import "./local-api.mjs"; // answers fetch() calls to the URL below from the demo backend
const A = "http://admin.local";
class Actor {
  constructor(base) { this.base = base; this.jar = new Map(); }
  async call(method, path, body) {
    const res = await fetch(`${this.base}/api/demo/${path}`, { method, headers: { "content-type": "application/json", cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join("; ") }, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const c of res.headers.getSetCookie?.() ?? []) { const [kv] = c.split(";"); const i = kv.indexOf("="); const k = kv.slice(0, i), v = kv.slice(i + 1); if (c.includes("Max-Age=0") || v === "") this.jar.delete(k); else this.jar.set(k, v); }
    const t = await res.text(); let json; try { json = JSON.parse(t); } catch { json = t; }
    return { status: res.status, json, code: json?.error?.code, msg: json?.error?.message };
  }
  get = (p) => this.call("GET", p); post = (p, b = {}) => this.call("POST", p, b);
}
const results = []; let section = "";
const ok = (name, cond, extra = "") => { results.push({ section, name, pass: !!cond, extra }); console.log(`${cond ? "PASS" : "FAIL"}  ${section}: ${name}${cond ? "" : "  -> " + extra}`); };
const sec = (s) => { section = s; };
async function staff(email) { const a = new Actor(A); const r = await a.post("auth/login", { email, password: "admin1234" }); if (r.status !== 200) throw new Error("staff login failed " + email); return a; }

let admin = await staff("admin@imaxx.demo");
await admin.post("demo/reset");
admin = await staff("admin@imaxx.demo"); // a reset also clears sessions

/* 1. Title lifecycle: create, validate, publish, unpublish */
sec("Title lifecycle");
{
  const t = await admin.post("titles", { type: "movie", name: "E2E Test Film", tagline: "t", synopsis: "A film created by the end to end test.", year: 2026, runtimeMin: 1, ageRating: 13, genres: ["Drama"], language: "English", access: "subscription" });
  ok("create title (draft)", t.status === 200 && t.json.status === "draft", JSON.stringify(t.json).slice(0, 200));
  const id = t.json.id;
  const bad = await admin.post(`titles/${id}/publish`);
  ok("publish without media is blocked with a reason", bad.status >= 400, JSON.stringify(bad.json).slice(0, 200));
  const up = await admin.call("PATCH", `titles/${id}`, { mediaId: "media-a", audioLanguages: ["English"], subtitleLanguages: [] });
  ok("attach media", up.status === 200, JSON.stringify(up.json).slice(0, 200));
  const edit = await admin.call("PATCH", `titles/${id}`, { tagline: "Edited tagline" });
  ok("edit a field", edit.status === 200 && edit.json.tagline === "Edited tagline", JSON.stringify(edit.json).slice(0, 200));
  const pub = await admin.post(`titles/${id}/publish`);
  ok("publish succeeds", pub.status === 200 && pub.json.status === "published", JSON.stringify(pub.json).slice(0, 200));
  const listed = await admin.get("titles?status=published&q=E2E");
  ok("the catalogue lists the published title", listed.json.items?.some((x) => x.id === id), JSON.stringify(listed.json).slice(0, 200));
  const un = await admin.post(`titles/${id}/unpublish`, { reason: "E2E check" });
  ok("unpublish", un.status === 200, JSON.stringify(un.json).slice(0, 200));
  const noReason = await admin.post(`titles/${id}/unpublish`, { reason: "" });
  ok("a second unpublish without a reason is rejected", noReason.status >= 400, String(noReason.status));
  const del = await admin.call("DELETE", `titles/${id}`); ok("delete a draft or unpublished title", del.status === 200, JSON.stringify(del.json).slice(0, 160));
}

/* 5. Moderation and support work on seeded queue items */
sec("Moderation and support");
{
  const mod = await staff("moderator@imaxx.demo"); const q = (await mod.get("moderation")).json;
  const r0 = q.reports.find((r) => r.status === "open"); ok("seeded open report is in the moderation queue", !!r0, JSON.stringify(q.reports).slice(0, 200));
  const noReason = await mod.post(`moderation/report/${r0.id}`, { action: "dismiss", reason: "" }); ok("moderation decision requires a reason", noReason.status >= 400, String(noReason.status));
  const done = await mod.post(`moderation/report/${r0.id}`, { action: "dismiss", reason: "E2E: reviewed" }); ok("moderation decision saved", done.status === 200, JSON.stringify(done.json));
  const sup = await staff("support@imaxx.demo"); const tks = (await sup.get("tickets")).json.items; const tk = tks.find((t) => t.status === "open") ?? tks[0]; ok("support sees seeded tickets", !!tk, JSON.stringify(tks).slice(0, 120));
  const rp = await sup.post(`tickets/${tk.id}/reply`, { body: "Please try a lower quality.", status: "pending" }); ok("staff reply", rp.status === 200, JSON.stringify(rp.json).slice(0, 200));
}

/* 6. Rewards configuration */
sec("Rewards");
{ const cfg = (await admin.get("rewards-config")).json; ok("rewards and referral rules are readable", !!cfg.referral && typeof cfg.referral.qualifyOn === "string", JSON.stringify(cfg).slice(0, 160)); }

/* 8. Roles and scoping */
sec("Admin permissions");
{
  const mod = await staff("moderator@imaxx.demo"); const pr = await mod.get("pricing"); ok("moderator is denied pricing at the route layer", pr.status === 403, String(pr.status));
  const fin = await staff("finance@imaxx.demo"); const ct = await fin.post("titles", { type: "movie", name: "Nope", synopsis: "Finance cannot create titles", year: 2026, runtimeMin: 90, ageRating: 13, genres: ["Drama"], language: "English", access: "free" }); ok("finance cannot create titles", ct.status === 403, String(ct.status));
  const c1 = await staff("creator@imaxx.demo"); const c2 = await staff("creator2@imaxx.demo");
  const l1 = (await c1.get("titles")).json.items, l2 = (await c2.get("titles")).json.items;
  ok("creators only see their own titles", l1.length > 0 && l1.every((t) => t.creatorId === "creator-1") && l2.every((t) => t.creatorId === "creator-2"), `${l1.length}/${l2.length}`);
  const cross = await c1.call("PATCH", `titles/${l2[0]?.id}`, { name: "Hijack" }); ok("creator cannot edit another creator's title", cross.status === 403 || cross.status === 404, String(cross.status));
  const cs = await c1.get("staff"); ok("creator cannot read staff/roles", cs.status === 403, String(cs.status));
  const live = await c1.get("live"); ok("creator can manage live (own streams)", live.status === 200 && live.json.items.every((x) => x.creatorId === "creator-1"), String(live.status));
  const anon = await new Actor(A).get("analytics"); ok("admin routes reject a request with no staff session (401)", anon.status === 401, String(anon.status));
  const roles = await admin.get("audit"); ok("audit history records actions", roles.json.items.length > 5, String(roles.json.items?.length));
}

/* 10. Admin modules */
sec("Admin modules");
{
  // Home builder
  const hc = (await admin.get("home-config")).json; const hero = hc.banners.find((b) => b.kind === "hero");
  const edited = hc.banners.map((b) => (b.id === hero.id ? { ...b, headline: "E2E Headline" } : b));
  const sv = await admin.call("PUT", "home-config", { config: hc.config, banners: edited }); ok("home builder saves", sv.status === 200, JSON.stringify(sv.json).slice(0, 160));
  const back = (await admin.get("home-config")).json; ok("home builder reads back the edited headline", back.banners.some((b) => b.headline === "E2E Headline"), JSON.stringify(back.banners.map((b) => b.headline)));
  // AI subtitle draft -> approval gate
  const t = await admin.post("titles", { type: "movie", name: "Subtitle Gate Film", synopsis: "Checks subtitle approval gating.", year: 2026, runtimeMin: 1, ageRating: 13, genres: ["Drama"], language: "English", access: "free", mediaId: "media-b", audioLanguages: ["English"], subtitleLanguages: ["Tamil"] });
  const draft = await admin.post("subtitles/generate", { mediaId: "media-b", lang: "Tamil" }); ok("AI subtitle draft is created as a draft", draft.json.status === "draft" && draft.json.ai === true, JSON.stringify(draft.json).slice(0, 120));
  const blocked = await admin.post(`titles/${t.json.id}/publish`); ok("publishing is blocked while a subtitle is an unapproved AI draft", blocked.status >= 400, JSON.stringify(blocked.json).slice(0, 220));
  const edit = await admin.call("PATCH", `subtitles/${draft.json.id}`, { cues: draft.json.cues.map((c) => ({ ...c, text: "Edited line" })) }); ok("subtitle draft can be edited", edit.status === 200 && edit.json.cues[0].text === "Edited line", String(edit.status));
  await admin.post(`subtitles/${draft.json.id}/approve`); const okpub = await admin.post(`titles/${t.json.id}/publish`); ok("after approval the title publishes", okpub.status === 200, JSON.stringify(okpub.json).slice(0, 200));
  // Upload validation
  const fs = await import("node:fs");
  const bad = new FormData(); bad.set("kind", "video"); bad.set("file", new File([new Uint8Array(2000)], "broken.mp4", { type: "video/mp4" }));
  const upBad = await fetch(`${A}/api/demo/media/upload`, { method: "POST", body: bad, headers: { cookie: [...admin.jar].map(([k, v]) => `${k}=${v}`).join("; ") } }); ok("uploading a non-video file named .mp4 is rejected", upBad.status === 422, String(upBad.status));
  const good = new FormData(); good.set("kind", "video"); good.set("width", "1280"); good.set("height", "720"); good.set("durationSec", "24");
  good.set("file", new File([fs.readFileSync("scripts/fixtures/sample-upload.mp4")], "my-upload.mp4", { type: "video/mp4" }));
  const upOk = await fetch(`${A}/api/demo/media/upload`, { method: "POST", body: good, headers: { cookie: [...admin.jar].map(([k, v]) => `${k}=${v}`).join("; ") } }).then((r) => r.json()); ok("a real MP4 upload is validated and gets only its real rendition (720p)", upOk.validation?.status === "valid" && upOk.renditions.length === 1 && upOk.renditions[0].label === "720p", JSON.stringify(upOk).slice(0, 220));
  // Creator live: scoped
  const cr = await staff("creator@imaxx.demo");
  const lv = await cr.post("live", { title: "E2E Live", description: "d", creatorId: "creator-1", scheduledAt: new Date(Date.now() + 36e5).toISOString(), mediaId: "media-a", ageRating: 0 }); ok("creator schedules a live stream", lv.status === 200, JSON.stringify(lv.json).slice(0, 160));
  const other = await cr.post("live", { title: "Hijack", description: "d", creatorId: "creator-2", scheduledAt: new Date(Date.now() + 36e5).toISOString() }); ok("creator cannot schedule for another creator", other.status === 403, String(other.status));
  const st = await cr.post(`live/${lv.json.id}/start`); ok("creator starts the stream", st.status === 200 && st.json.status === "live", JSON.stringify(st.json).slice(0, 160));
  const sp = await cr.post(`live/${lv.json.id}/stop`); ok("creator stops the stream", sp.status === 200 && sp.json.status === "ended", JSON.stringify(sp.json).slice(0, 160));
  // Creator management
  const cl = (await admin.get("creators")).json; ok("Creator Management lists creators with stats", cl.items?.length >= 3 && cl.items.every((c) => c.stats), JSON.stringify(cl).slice(0, 160));
  const pend = cl.items.find((c) => c.status === "pending"); const noWhy = pend && await admin.call("PATCH", `creators/${pend.id}`, { status: "approved", reason: "" }); ok("approving a creator needs a reason", !!noWhy && noWhy.status >= 400, String(noWhy?.status)); const ap = pend && await admin.call("PATCH", `creators/${pend.id}`, { status: "approved", reason: "E2E: portfolio checked" }); ok("a pending creator can be approved", !!ap && ap.status === 200, JSON.stringify(ap?.json).slice(0, 160));
  // Refund
  const txs = (await admin.get("transactions?status=succeeded")).json.items; const t0 = txs.find((x) => x.kind !== "refund");
  const refund = await admin.post(`transactions/${t0.id}/refund`, { reason: "E2E refund" }); ok("admin refunds a transaction with a reason", refund.status === 200, JSON.stringify(refund.json).slice(0, 160));
  const again = await admin.post(`transactions/${t0.id}/refund`, { reason: "E2E refund again" }); ok("second refund of the same transaction is rejected", again.status >= 400, String(again.status));
  // CSV
  const csv = await fetch(`${A}/api/demo/analytics/export?report=revenue`, { headers: { cookie: [...admin.jar].map(([k, v]) => `${k}=${v}`).join("; ") } }); const body = await csv.text(); ok("CSV export returns text/csv with a header row", (csv.headers.get("content-type") ?? "").includes("text/csv") && body.startsWith('"date"'), body.slice(0, 60));
}

/* 9. Optional features default off */
sec("Optional add-ons");
{ const cfg = (await admin.get("settings")).json; ok("all optional add-ons are off by default", Object.values(cfg.optional).every((x) => x === false), JSON.stringify(cfg.optional)); const tm = await admin.get("tmdb/search?q=monsoon"); ok(cfg.tmdbEnabled ? "TMDB search is live with a token" : "TMDB search falls back to fixtures without a token", tm.status === 200 && tm.json.source === (cfg.tmdbEnabled ? "tmdb" : "fixture"), JSON.stringify(tm.json).slice(0, 120)); }
const fails = results.filter((r) => !r.pass);
console.log(`\n${results.length - fails.length}/${results.length} checks passed`);
if (fails.length) { console.log("FAILED:"); fails.forEach((f) => console.log(` - ${f.section}: ${f.name} :: ${f.extra}`)); process.exit(1); }
