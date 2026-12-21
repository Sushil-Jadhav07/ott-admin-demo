/**
 * Admin demo API. Runs inside the page (see transport.js); the UI reaches it as /api/demo/*. LOCAL demo contracts, not the future IMAXX API.
 * Permissions are enforced HERE (route layer) as well as in the admin navigation.
 */
import {
  LoginStaffInput, TitleInput, ageLabel } from "../contracts/index.js";
import { PERMISSIONS } from "../contracts/index.js";
import { z } from "zod";
import { artUrl } from "./art.js";
import { invoicePdf } from "./billing.js";
import { enabledFeatures, OPTIONAL_FEATURES } from "./flags.js";
import { createRouter } from "./http.js";
import { notify } from "./notify.js";
import { resetStore, store } from "./store.js";
import { putUpload } from "./uploads.js";

const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".mp4": "video/mp4", ".m4v": "video/mp4", ".webm": "video/webm" };
import { tmdbSearch, tmdbEnabled } from "./tmdb.js";
import { ApiError, badRequest, dayKey, forbidden, hash, newId, notFound, nowIso, nowMs, unauthorized } from "./util.js";
import { scrubPin } from "./auth.js";

export const ADMIN_COOKIE = "imaxx_admin_session";

function staffAuth(c, perm) {
  const tok = c.cookies[ADMIN_COOKIE];
  const sess = tok ? store.get("staffSessions", tok) : undefined;
  const staff = sess ? store.get("staff", sess.staffId) : undefined;
  if (!staff || staff.status !== "active") throw unauthorized("Sign in to the admin dashboard.");
  const role = store.get("roles", staff.roleId);
  if (!role) throw forbidden("Your role no longer exists.");
  const perms = new Set(role.permissions);
  if (perm && !perms.has(perm)) throw forbidden(`Your role (${role.name}) does not include the "${perm}" permission.`);
  return { staff, role, perms, creatorId: role.scoped ? staff.creatorId : undefined };
}

function audit(s, action, entity, entityId, detail) {
  store.put("audit", { id: newId("aud"), at: nowIso(), staffId: s.staff.id, staffName: s.staff.name, action, entity, entityId, detail } );
}

const r = (method, pattern, perm, h) => [method, pattern, (c) => h(c, staffAuth(c, perm ?? undefined))];
const body = async ( c, s) => s.parse(await c.json());

const inRange = (iso, from, to) => (!from || iso.slice(0, 10) >= from) && (!to || iso.slice(0, 10) <= to);
const csv = (rows) => rows.map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");

/* ───────────── guards ───────────── */
function ownTitle(s, t) { if (s.creatorId && t.creatorId !== s.creatorId) throw forbidden("Creators can only access their own titles."); return t; }
function getTitle(s, id) { const t = store.get("titles", id); if (!t) throw notFound("Title"); return ownTitle(s, t); }

function publishProblems(t) {
  const p = [];
  if (t.synopsis.trim().length < 10) p.push("Add a synopsis.");
  if (!t.comingSoon) {
    const mediaIds = t.type === "series" ? store.where("episodes", (e) => e.titleId === t.id && e.status === "published").map((e) => e.mediaId) : [t.mediaId];
    if (t.type === "series" && !mediaIds.length) p.push("Add at least one published episode with video.");
    for (const id of mediaIds) {
      const m = id ? store.get("media", id) : undefined;
      if (!m) { p.push(t.type === "series" ? "An episode has no video attached." : "Attach a video source."); continue; }
      if (m.validation.status !== "valid") p.push(`Video "${m.name}" is not valid: ${m.validation.messages.join("; ") || "validation pending"}.`);
      if (m.transcoding.status === "simulated_queue" || m.transcoding.status === "simulated_processing") p.push(`Video "${m.name}" is still processing (simulated transcode).`);
      for (const sub of store.where("subtitles", (x) => x.mediaId === m.id && x.status === "draft")) p.push(`${sub.ai ? "AI subtitle draft" : "Subtitle draft"} (${sub.lang}) needs review and approval first.`);
    }
  } else if (!t.releaseDate) p.push("Set a release date for a Coming soon title.");
  if (t.access === "rent_buy" && !(t.rentPrice || t.buyPrice)) p.push("Set a rent or buy price.");
  return p;
}

function withArt(t, prev) {
  const name = t.name ?? prev?.name ?? "Title", hue = t.artHue ?? prev?.artHue ?? 210, style = t.artStyle ?? prev?.artStyle ?? "abstract";
  const generated = (u) => !u || u.startsWith("/art/");
  if (generated(t.poster ?? prev?.poster)) t.poster = artUrl("poster", name, hue, style);
  if (generated(t.backdrop ?? prev?.backdrop)) t.backdrop = artUrl("backdrop", name, hue, style);
  return t;
}

function creatorStats(cr) {
  const titles = store.where("titles", (t) => t.creatorId === cr.id);
  const ids = new Set(titles.map((t) => t.id));
  const stats = store.where("watchStats", (w) => ids.has(w.titleId));
  const lives = store.where("live", (l) => l.creatorId === cr.id);
  return {
    titles: titles.length, published: titles.filter((t) => t.status === "published").length, submitted: titles.filter((t) => t.status === "submitted").length,
    watchHours: Math.round(stats.reduce((a, w) => a + w.seconds, 0) / 36) / 100, views: stats.reduce((a, w) => a + w.views, 0), liveStreams: lives.length, peakViewers: Math.max(0, ...lives.map((l) => l.peakViewers)),
  };
}

function allFlags() {
  return store.where("settings", (x) => x.id.startsWith("flag-")).flatMap((d) => (d.flags ?? []).map((f) => ({ doc: d.id, flag: f })));
}

function parseVtt(text) {
  const cues = [];
  const ts = (x) => { const p = x.trim().replace(",", ".").split(":").map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]; };
  for (const block of text.replace(/\r/g, "").split(/\n\n+/)) {
    const lines = block.split("\n").filter(Boolean);
    const i = lines.findIndex((l) => l.includes("-->"));
    if (i < 0) continue;
    const [a, b] = lines[i].split("-->");
    cues.push({ start: ts(a), end: ts(b.split(" ")[0]), text: lines.slice(i + 1).join("\n") });
  }
  return cues;
}

const routes = [
  /* auth */
  ["POST", "auth/login", async (c) => {
    const b = await body(c, LoginStaffInput);
    const st = store.first("staff", (x) => x.email === b.email.toLowerCase());
    const pw = st && store.get("settings", `pw:${st.id}`);
    if (!st || !pw || pw.hash !== hash(b.password)) throw new ApiError(401, "invalid_credentials", "Email or password is incorrect.");
    if (st.status !== "active") throw forbidden("This staff account is disabled.");
    const tok = newId("as") + newId("x");
    store.put("staffSessions", { token: tok, staffId: st.id, createdAt: nowIso() } );
    c.setCookie(ADMIN_COOKIE, tok, { maxAgeSec: 60 * 60 * 12 });
    audit({ staff: st, role: store.get("roles", st.roleId), perms: new Set() }, "login", "staff", st.id, "Signed in");
    return { ok: true };
  }],
  ["POST", "auth/logout", (c) => { const t = c.cookies[ADMIN_COOKIE]; if (t) store.del("staffSessions", t); c.clearCookie(ADMIN_COOKIE); return { ok: true }; }],
  ["GET", "me", (c) => {
    try { const s = staffAuth(c); return { signedIn: true, staff: s.staff, role: s.role, permissions: [...s.perms], creator: s.creatorId ? store.get("creators", s.creatorId) : undefined }; }
    catch { return { signedIn: false }; }
  }],

  /* analytics */
  r("GET", "analytics", "analytics.read", (c) => {
    const from = c.query.get("from") ?? undefined, to = c.query.get("to") ?? undefined;
    const tx = store.where("transactions", (t) => t.status === "succeeded" && t.kind !== "refund" && inRange(t.createdAt, from, to));
    const refunds = store.where("transactions", (t) => t.kind === "refund" && inRange(t.createdAt, from, to));
    const revenue = tx.reduce((a, t) => a + t.amount, 0) + refunds.reduce((a, t) => a + t.amount, 0);
    const subs = store.all("subscriptions");
    const cancels = subs.filter((x) => x.cancelledAt && inRange(x.cancelledAt, from, to)).length;
    const stats = store.where("watchStats", (w) => inRange(w.date, from, to));
    const byDay = new Map();
    tx.forEach((t) => { const d = t.createdAt.slice(0, 10); const o = byDay.get(d) ?? { revenue: 0, watchHours: 0 }; o.revenue += t.amount; byDay.set(d, o); });
    stats.forEach((w) => { const o = byDay.get(w.date) ?? { revenue: 0, watchHours: 0 }; o.watchHours += w.seconds / 3600; byDay.set(w.date, o); });
    const top = new Map();
    stats.forEach((w) => { const o = top.get(w.titleId) ?? { seconds: 0, views: 0 }; o.seconds += w.seconds; o.views += w.views; top.set(w.titleId, o); });
    const refs = store.where("referrals", (x) => inRange(x.createdAt, from, to));
    const planMix = new Map();
    subs.filter((x) => x.status === "active" || x.status === "trialing").forEach((x) => planMix.set(x.planId, (planMix.get(x.planId) ?? 0) + 1));
    return {
      range: { from, to },
      kpis: { revenue, transactions: tx.length, activeSubscribers: subs.filter((x) => x.status === "active" || x.status === "trialing").length, newSubscribers: subs.filter((x) => inRange(x.startedAt, from, to)).length, cancellations: cancels,
        watchHours: Math.round(stats.reduce((a, w) => a + w.seconds, 0) / 36) / 100, referrals: refs.length, qualifiedReferrals: refs.filter((x) => x.status === "qualified").length, refunds: Math.abs(refunds.reduce((a, t) => a + t.amount, 0)) },
      series: [...byDay].sort((a, b) => a[0].localeCompare(b[0])).map(([date, v]) => ({ date, revenue: v.revenue, watchHours: Math.round(v.watchHours * 10) / 10 })),
      topTitles: [...top].sort((a, b) => b[1].seconds - a[1].seconds).slice(0, 8).map(([id, v]) => ({ id, name: store.get("titles", id)?.name ?? id, type: store.get("titles", id)?.type ?? "movie", poster: store.get("titles", id)?.poster ?? "", hours: Math.round(v.seconds / 36) / 100, views: v.views })),
      planMix: [...planMix].map(([planId, count]) => ({ planId, name: (store.get("plans", planId)?.name ?? planId) + " " + (store.get("plans", planId)?.period ?? ""), count })),
      referralFunnel: { invited: refs.length, verified: refs.filter((x) => x.status !== "signed_up").length, qualified: refs.filter((x) => x.status === "qualified").length },
    };
  }),
  r("GET", "analytics/export", "analytics.read", (c) => {
    const from = c.query.get("from") ?? undefined, to = c.query.get("to") ?? undefined, report = c.query.get("report") ?? "revenue";
    let rows = [];
    if (report === "revenue") rows = [["date", "invoice", "kind", "item", "amount_inr", "status"], ...store.where("transactions", (t) => inRange(t.createdAt, from, to)).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((t) => [t.createdAt.slice(0, 10), t.invoiceNo, t.kind, t.targetName, t.amount, t.status])];
    else if (report === "titles") {
      const agg = new Map();
      store.where("watchStats", (w) => inRange(w.date, from, to)).forEach((w) => { const o = agg.get(w.titleId) ?? { s: 0, v: 0 }; o.s += w.seconds; o.v += w.views; agg.set(w.titleId, o); });
      rows = [["title_id", "title", "watch_hours", "views"], ...[...agg].sort((a, b) => b[1].s - a[1].s).map(([id, v]) => [id, store.get("titles", id)?.name ?? id, (v.s / 3600).toFixed(2), v.v])];
    } else if (report === "subscriptions") rows = [["user", "plan", "status", "started", "renews", "cancelled"], ...store.all("subscriptions").map((x) => [store.get("users", x.userId)?.email ?? x.userId, x.planId, x.status, x.startedAt.slice(0, 10), x.renewsAt.slice(0, 10), x.cancelledAt?.slice(0, 10) ?? ""])];
    else if (report === "referrals") rows = [["invitee", "referrer", "status", "created", "qualified"], ...store.where("referrals", (x) => inRange(x.createdAt, from, to)).map((x) => [x.inviteeName, store.get("users", x.referrerId)?.email ?? x.referrerId, x.status, x.createdAt.slice(0, 10), x.qualifiedAt?.slice(0, 10) ?? ""])];
    else throw badRequest("Unknown report");
    return new Response(csv(rows), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="imaxx-${report}-${dayKey()}.csv"` } });
  }),

  /* titles */
  r("GET", "titles", "content.read", (c, s) => {
    const type = c.query.get("type"), status = c.query.get("status"), q = (c.query.get("q") ?? "").toLowerCase();
    const items = store.all("titles").filter((t) => (!s.creatorId || t.creatorId === s.creatorId) && (!type || t.type === type) && (!status || t.status === status) && (!q || t.name.toLowerCase().includes(q)))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    return { items: items.map((t) => ({ ...t, creatorName: store.get("creators", t.creatorId ?? "")?.name, episodeCount: t.type === "series" ? store.where("episodes", (e) => e.titleId === t.id).length : 0 })), total: items.length };
  }),
  r("GET", "titles/:id", "content.read", (c, s) => {
    const t = getTitle(s, c.params.id);
    const episodes = store.where("episodes", (e) => e.titleId === t.id).sort((a, b) => a.season - b.season || a.number - b.number);
    return { title: t, episodes, problems: publishProblems(t), subtitles: store.where("subtitles", (x) => x.mediaId === t.mediaId) };
  }),
  r("POST", "titles", "content.write", async (c, s) => {
    const input = await body(c, TitleInput);
    const now = nowIso();
    const t = withArt({
      ...input, id: `${input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${newId("").slice(1, 5)}`, status: "draft", creatorId: s.creatorId, tagline: input.tagline, audioLanguages: input.audioLanguages.length ? input.audioLanguages : [input.language],
      comingSoon: input.comingSoon, tags: [], popularity: 10, createdAt: now, updatedAt: now,
    } );
    store.put("titles", t);
    audit(s, "create", "title", t.id, `Created ${t.type} "${t.name}"`);
    return t;
  }),
  r("PATCH", "titles/:id", "content.write", async (c, s) => {
    const t = getTitle(s, c.params.id);
    const patch = await c.json();
    const merged = TitleInput.parse({ ...t, ...patch });
    const keys = Object.keys(patch).filter((k) => k in merged);
    const next = { ...t };
    for (const k of keys) next[k] = merged[k];
    if (s.creatorId) next.creatorId = s.creatorId;
    if (patch.top10Rank !== undefined) next.top10Rank = patch.top10Rank || undefined;
    if (patch.featured !== undefined) next.featured = !!patch.featured;
    if (patch.poster === "") next.poster = "/art/"; if (patch.backdrop === "") next.backdrop = "/art/";
    withArt(next, t);
    next.updatedAt = nowIso();
    if (t.status === "published" && s.creatorId) { next.status = "submitted"; }
    store.put("titles", next);
    audit(s, "update", "title", t.id, `Edited ${keys.join(", ")}`);
    return next;
  }),
  r("POST", "titles/:id/publish", "content.write", (c, s) => {
    const t = getTitle(s, c.params.id);
    const problems = publishProblems(t);
    if (problems.length) throw new ApiError(422, "publish_blocked", problems[0], { problems });
    if (!s.perms.has("content.publish")) {
      store.update("titles", t.id, (x) => { x.status = "submitted"; x.updatedAt = nowIso(); });
      audit(s, "submit", "title", t.id, "Submitted for moderation");
      return { status: "submitted", message: "Submitted for review. A moderator or content manager will publish it." };
    }
    store.update("titles", t.id, (x) => { x.status = "published"; x.publishAt = undefined; x.updatedAt = nowIso(); x.moderation = undefined; });
    audit(s, "publish", "title", t.id, `Published "${t.name}"`);
    return { status: "published", message: "Published." };
  }),
  r("POST", "titles/:id/schedule", "content.publish", async (c, s) => {
    const t = getTitle(s, c.params.id);
    const b = await body(c, z.object({ publishAt: z.string().refine((v) => Date.parse(v) > nowMs(), "Pick a time in the future") }));
    const problems = publishProblems(t);
    if (problems.length) throw new ApiError(422, "publish_blocked", problems[0], { problems });
    store.update("titles", t.id, (x) => { x.status = "scheduled"; x.publishAt = new Date(b.publishAt).toISOString(); x.updatedAt = nowIso(); });
    audit(s, "schedule", "title", t.id, `Scheduled for ${b.publishAt}`);
    return { status: "scheduled" };
  }),
  r("POST", "titles/:id/unpublish", "content.publish", async (c, s) => {
    const t = getTitle(s, c.params.id);
    const b = await body(c, z.object({ reason: z.string().trim().min(3, "Add a short reason") }));
    store.update("titles", t.id, (x) => { x.status = "unpublished"; x.updatedAt = nowIso(); x.moderation = { by: s.staff.name, reason: b.reason, at: nowIso() }; });
    audit(s, "unpublish", "title", t.id, b.reason);
    return { status: "unpublished" };
  }),
  r("DELETE", "titles/:id", "content.write", (c, s) => {
    const t = getTitle(s, c.params.id);
    if (t.status === "published" || t.status === "scheduled") throw new ApiError(409, "still_live", "Unpublish this title before deleting it.");
    store.del("titles", t.id);
    for (const e of store.where("episodes", (x) => x.titleId === t.id)) store.del("episodes", e.id);
    audit(s, "delete", "title", t.id, `Deleted "${t.name}"`);
    return { ok: true };
  }),
  r("POST", "titles/:id/episodes", "content.write", async (c, s) => {
    const t = getTitle(s, c.params.id);
    if (t.type !== "series") throw badRequest("Only series have episodes.");
    const b = await body(c, z.object({ season: z.number().int().min(1), number: z.number().int().min(1), name: z.string().min(1, "Name the episode"), synopsis: z.string().default(""), durationMin: z.number().int().min(1).default(30), mediaId: z.string().optional(), introStartSec: z.number().optional(), introEndSec: z.number().optional() }));
    if (store.first("episodes", (e) => e.titleId === t.id && e.season === b.season && e.number === b.number)) throw new ApiError(409, "episode_exists", `S${b.season}:E${b.number} already exists.`);
    const ep = { id: `${t.id}-s${b.season}e${b.number}`, titleId: t.id, status: "published", ...b };
    store.put("episodes", ep); audit(s, "create", "episode", ep.id, `Added S${b.season}:E${b.number} ${b.name}`);
    return ep;
  }),
  r("PATCH", "episodes/:id", "content.write", async (c, s) => {
    const e = store.get("episodes", c.params.id); if (!e) throw notFound("Episode");
    getTitle(s, e.titleId);
    const b = await body(c, z.object({ name: z.string().optional(), synopsis: z.string().optional(), durationMin: z.number().optional(), mediaId: z.string().optional(), introStartSec: z.number().optional(), introEndSec: z.number().optional(), status: z.enum(["draft", "published"]).optional() }));
    const next = { ...e, ...Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined)) } ;
    store.put("episodes", next); audit(s, "update", "episode", e.id, "Edited episode");
    return next;
  }),
  r("DELETE", "episodes/:id", "content.write", (c, s) => {
    const e = store.get("episodes", c.params.id); if (!e) throw notFound("Episode");
    getTitle(s, e.titleId); store.del("episodes", e.id); audit(s, "delete", "episode", e.id, "Deleted episode"); return { ok: true };
  }),
  r("GET", "tmdb/search", "content.write", async (c) => ({ ...(await tmdbSearch(c.query.get("q") ?? "")) })),

  /* media library */
  r("GET", "media", "content.read", (_c, s) => {
    const items = store.all("media").filter((m) => !s.creatorId || m.uploadedBy === s.staff.id || m.source === "sample").map((m) => {
      if ((m.transcoding.status === "simulated_queue" || m.transcoding.status === "simulated_processing") && nowMs() - Date.parse(m.createdAt) > 8000) {
        m.transcoding = { status: "ready", note: "Simulated transcode finished. Only the uploaded rendition exists; no other qualities were generated." };
        store.put("media", m);
      }
      const used = store.all("titles").filter((t) => t.mediaId === m.id).length + store.all("episodes").filter((e) => e.mediaId === m.id).length;
      return { ...m, usedBy: used, subtitles: store.where("subtitles", (x) => x.mediaId === m.id) };
    });
    return { items };
  }),
  r("POST", "media/upload", "media.write", async (c, s) => {
    const form = await c.form();
    const file = form.get("file");
    const kind = String(form.get("kind") ?? "video");
    if (!(file instanceof File)) throw badRequest("Choose a file to upload.");
    const ext = (/\.[^.\\/]+$/.exec(file.name)?.[0] ?? "").toLowerCase();
    const buf = new Uint8Array(await file.arrayBuffer());
    if (kind === "image") {
      if (![".png", ".jpg", ".jpeg", ".webp"].includes(ext)) throw badRequest("Artwork must be PNG, JPG or WebP.");
      if (buf.length > 3 * 1024 * 1024) throw badRequest("Artwork must be under 3 MB.");
      const name = `${newId("img")}${ext}`;
      await putUpload(name, new Blob([buf], { type: file.type || MIME[ext] }));
      audit(s, "upload", "artwork", name, file.name);
      return { url: `/demo-assets/uploads/${name}` };
    }
    if (![".mp4", ".webm", ".m4v"].includes(ext)) throw badRequest("Video must be MP4 or WebM (H.264/AAC or VP9/Opus).");
    if (buf.length > 60 * 1024 * 1024) throw badRequest("Demo uploads are limited to 60 MB.");
    const isMp4 = String.fromCharCode(...buf.subarray(4, 8)) === "ftyp", isWebm = [0x1a, 0x45, 0xdf, 0xa3].every((b, i) => buf[i] === b);
    if (!isMp4 && !isWebm) throw new ApiError(422, "invalid_media", "This file is not a valid MP4 or WebM container. Check the export settings and try again.");
    const height = Number(form.get("height") ?? 0), duration = Number(form.get("durationSec") ?? 0), width = Number(form.get("width") ?? 0);
    const label = height >= 1080 ? "1080p" : height >= 720 ? "720p" : height >= 480 ? "480p" : "360p";
    const name = `${newId("vid")}${ext}`;
    await putUpload(name, new Blob([buf], { type: file.type || MIME[ext] }));
    const aspect = width && height ? `${(width / height).toFixed(2)}:1` : "unknown";
    const msgs = [`${isMp4 ? "MP4" : "WebM"} container OK`, `${(buf.length / 1048576).toFixed(1)} MB`, height ? `${width}x${height} read by the browser` : "Resolution could not be read; assumed 360p"];
    const m = {
      id: newId("media"), name: String(form.get("name") || file.name), kind: "video", source: "upload", uploadedBy: s.staff.id, createdAt: nowIso(), durationSec: duration || 0, aspectRatio: aspect,
      renditions: [{ label: label , height: height || 360, url: `/demo-assets/uploads/${name}`, bytes: buf.length }], audioTracks: [{ id: "und", label: "Original audio", lang: "und" }],
      validation: { status: duration > 0 ? "valid" : "invalid", messages: duration > 0 ? msgs : [...msgs, "Duration could not be read. The file may be corrupt."] },
      transcoding: { status: "simulated_processing", note: "SIMULATED: cloud transcoding is not connected. Only the uploaded quality is playable." },
    };
    store.put("media", m); audit(s, "upload", "media", m.id, m.name);
    return m;
  }),
  r("POST", "media/validate-url", "media.write", async (c, s) => {
    const b = await body(c, z.object({ url: z.string().url("Enter a full URL"), name: z.string().optional() }));
    const u = new URL(b.url);
    const messages = []; let ok = true;
    if (!/^https?:$/.test(u.protocol)) { ok = false; messages.push("Only http(s) sources are supported."); }
    if (!/\.(mp4|webm|m3u8)$/i.test(u.pathname)) { ok = false; messages.push("URL should point to an .mp4, .webm or .m3u8 file."); }
    if (ok) {
      try {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 4000);
        const res = await fetch(b.url, { method: "HEAD", signal: ctl.signal }); clearTimeout(t);
        if (!res.ok) { ok = false; messages.push(`Source answered ${res.status}.`); } else messages.push(`Reachable (${res.headers.get("content-type") ?? "unknown type"})`);
      } catch { ok = false; messages.push("Could not reach the source. Its server may refuse requests made from a browser."); }
    }
    const m = { id: newId("media"), name: b.name || u.pathname.split("/").pop() || "Linked video", kind: "video", source: "url", uploadedBy: s.staff.id, createdAt: nowIso(), durationSec: 0, aspectRatio: "unknown",
      renditions: ok ? [{ label: "720p", height: 720, url: b.url, bytes: 0 }] : [], audioTracks: [{ id: "und", label: "Original audio", lang: "und" }], validation: { status: ok ? "valid" : "invalid", messages }, transcoding: { status: "none", note: "External source, played as-is." } };
    store.put("media", m); audit(s, "link", "media", m.id, b.url);
    return m;
  }),
  r("DELETE", "media/:id", "media.write", (c, s) => {
    const m = store.get("media", c.params.id); if (!m) throw notFound("Media");
    if (m.source === "sample") throw new ApiError(409, "protected", "Bundled sample media cannot be deleted.");
    if (store.all("titles").some((t) => t.mediaId === m.id)) throw new ApiError(409, "in_use", "This video is attached to a title. Detach it first.");
    store.del("media", m.id); audit(s, "delete", "media", m.id, m.name); return { ok: true };
  }),
  r("POST", "subtitles/generate", "media.write", async (c, s) => {
    const b = await body(c, z.object({ mediaId: z.string(), lang: z.string().min(2) }));
    const m = store.get("media", b.mediaId); if (!m) throw notFound("Media");
    const dur = m.durationSec || 24; const n = Math.max(3, Math.min(8, Math.round(dur / 6)));
    const cues = Array.from({ length: n }, (_, i) => ({ start: Math.round((i * dur) / n * 10) / 10 + 0.5, end: Math.round(((i + 1) * dur) / n * 10) / 10, text: `[AI DRAFT ${b.lang}] Sample line ${i + 1}. Replace with reviewed text.` }));
    const tr = { id: `${m.id}-${b.lang.toLowerCase().slice(0, 3)}-ai-${newId("").slice(1, 4)}`, mediaId: m.id, lang: b.lang, label: `${b.lang} (AI draft)`, cues, status: "draft", ai: true, generatedAt: nowIso() };
    store.put("subtitles", tr); audit(s, "generate", "subtitle", tr.id, `AI draft sample for ${b.lang} (simulated, no AI provider)`);
    return tr;
  }),
  r("POST", "subtitles/import", "media.write", async (c, s) => {
    const b = await body(c, z.object({ mediaId: z.string(), lang: z.string().min(2), vtt: z.string().min(10, "Paste or load a WebVTT file") }));
    const cues = parseVtt(b.vtt); if (!cues.length) throw badRequest("No cues found. Check the WebVTT format.");
    const tr = { id: `${b.mediaId}-${b.lang.toLowerCase().slice(0, 3)}-${newId("").slice(1, 4)}`, mediaId: b.mediaId, lang: b.lang, label: b.lang, cues, status: "draft", ai: false };
    store.put("subtitles", tr); audit(s, "import", "subtitle", tr.id, `Imported ${cues.length} cues`); return tr;
  }),
  r("PATCH", "subtitles/:id", "media.write", async (c, s) => {
    const tr = store.get("subtitles", c.params.id); if (!tr) throw notFound("Subtitle");
    const b = await body(c, z.object({ cues: z.array(z.object({ start: z.number().min(0), end: z.number().min(0), text: z.string() })) }));
    if (b.cues.some((q) => q.end <= q.start)) throw badRequest("Each cue must end after it starts.");
    tr.cues = b.cues; tr.status = "draft"; store.put("subtitles", tr); audit(s, "edit", "subtitle", tr.id, "Edited cues (back to draft)"); return tr;
  }),
  r("POST", "subtitles/:id/approve", "media.write", (c, s) => {
    const tr = store.get("subtitles", c.params.id); if (!tr) throw notFound("Subtitle");
    tr.status = "approved"; tr.approvedBy = s.staff.name; store.put("subtitles", tr); audit(s, "approve", "subtitle", tr.id, "Approved for publishing"); return tr;
  }),
  r("DELETE", "subtitles/:id", "media.write", (c, s) => { store.del("subtitles", c.params.id); audit(s, "delete", "subtitle", c.params.id, "Deleted subtitle"); return { ok: true }; }),

  /* home builder */
  r("GET", "home-config", "content.read", () => ({ config: store.get("settings", "homeConfig"), banners: store.all("banners").sort((a, b) => a.order - b.order),
    titles: store.all("titles").filter((t) => t.status === "published").map((t) => ({ id: t.id, name: t.name })), genres: [...new Set(store.all("titles").flatMap((t) => t.genres))].sort() })),
  r("PUT", "home-config", "home.write", async (c, s) => {
    const b = await body(c, z.object({ config: z.any(), banners: z.array(z.any()) }));
    const cfg = b.config ;
    if (!store.get("titles", cfg.discover.featureTitleId)) throw badRequest("The Discover feature tile needs a valid title.");
    store.put("settings", { id: "homeConfig", ...cfg });
    const keep = new Set(b.banners.map((x) => x.id));
    for (const old of store.all("banners")) if (!keep.has(old.id)) store.del("banners", old.id);
    b.banners.forEach((bn, i) => {
      const t = bn.titleId ? store.get("titles", bn.titleId) : undefined;
      const generated = !bn.image || bn.image.startsWith("/art/");
      store.put("banners", { ...bn, order: i + 1, image: generated ? artUrl("hero", bn.headline, bn.artHue ?? t?.artHue ?? 210, bn.artStyle ?? t?.artStyle ?? "abstract") : bn.image });
    });
    audit(s, "update", "home", "homeConfig", `Saved ${cfg.rows.length} rows and ${b.banners.length} banners`);
    return { ok: true };
  }),

  /* moderation */
  r("GET", "moderation", "moderation.write", () => ({
    titles: store.where("titles", (t) => t.status === "submitted").map((t) => ({ ...t, creatorName: store.get("creators", t.creatorId ?? "")?.name, problems: publishProblems(t) })),
    reviews: store.where("reviews", (x) => x.status === "pending").map((x) => ({ ...x, titleName: store.get("titles", x.titleId)?.name })),
    reports: store.all("reports").sort((a, b) => (a.status === "open" ? -1 : 1) - (b.status === "open" ? -1 : 1) || Date.parse(b.createdAt) - Date.parse(a.createdAt)).map((x) => ({
      ...x, targetName: x.targetKind === "title" ? store.get("titles", x.targetId)?.name : store.get("reviews", x.targetId)?.body?.slice(0, 120), reporter: store.get("users", x.userId)?.name })),
  })),
  r("POST", "moderation/title/:id", "moderation.write", async (c, s) => {
    const b = await body(c, z.object({ action: z.enum(["approve", "reject"]), reason: z.string().trim().min(3, "A reason is required") }));
    const t = store.get("titles", c.params.id); if (!t) throw notFound("Title");
    if (b.action === "approve") { const p = publishProblems(t); if (p.length) throw new ApiError(422, "publish_blocked", p[0], { problems: p }); }
    store.update("titles", t.id, (x) => { x.status = b.action === "approve" ? "published" : "rejected"; x.moderation = { by: s.staff.name, reason: b.reason, at: nowIso() }; x.updatedAt = nowIso(); });
    audit(s, `moderation.${b.action}`, "title", t.id, b.reason); return { ok: true };
  }),
  r("POST", "moderation/review/:id", "moderation.write", async (c, s) => {
    const b = await body(c, z.object({ action: z.enum(["approve", "hide"]), reason: z.string().trim().min(3, "A reason is required") }));
    const rv = store.update("reviews", c.params.id, (x) => { x.status = b.action === "approve" ? "visible" : "hidden"; x.moderation = { by: s.staff.name, reason: b.reason, at: nowIso() }; });
    if (!rv) throw notFound("Review"); audit(s, `moderation.${b.action}`, "review", rv.id, b.reason); return { ok: true };
  }),
  r("POST", "moderation/report/:id", "moderation.write", async (c, s) => {
    const b = await body(c, z.object({ action: z.enum(["action", "dismiss"]), reason: z.string().trim().min(3, "A reason is required") }));
    const rep = store.get("reports", c.params.id); if (!rep) throw notFound("Report");
    if (b.action === "action") {
      if (rep.targetKind === "review") store.update("reviews", rep.targetId, (x) => { x.status = "hidden"; x.moderation = { by: s.staff.name, reason: b.reason, at: nowIso() }; });
      else store.update("titles", rep.targetId, (x) => { x.moderation = { by: s.staff.name, reason: `Report actioned: ${b.reason}`, at: nowIso() }; });
    }
    store.update("reports", rep.id, (x) => { x.status = b.action === "action" ? "actioned" : "dismissed"; x.handledBy = s.staff.name; x.handleReason = b.reason; x.handledAt = nowIso(); });
    audit(s, `report.${b.action}`, "report", rep.id, b.reason); return { ok: true };
  }),

  /* creators & live */
  r("GET", "creators", "content.read", (_c, s) => ({ items: store.all("creators").filter((x) => !s.creatorId || x.id === s.creatorId).map((x) => ({ ...x, stats: creatorStats(x) })) })),
  r("PATCH", "creators/:id", "creators.write", async (c, s) => {
    const b = await body(c, z.object({ status: z.enum(["pending", "approved", "suspended"]), reason: z.string().trim().min(3, "A reason is required") }));
    const cr = store.update("creators", c.params.id, (x) => { x.status = b.status; }); if (!cr) throw notFound("Creator");
    if (cr.staffId) store.update("staff", cr.staffId, (x) => { x.status = b.status === "suspended" ? "disabled" : "active"; });
    audit(s, "creator.status", "creator", cr.id, `${b.status}: ${b.reason}`); return cr;
  }),
  r("GET", "live", "content.read", (_c, s) => ({ items: store.all("live").filter((l) => !s.creatorId || l.creatorId === s.creatorId).map((l) => ({ ...l, creatorName: store.get("creators", l.creatorId)?.name })).sort((a, b) => Date.parse(b.scheduledAt) - Date.parse(a.scheduledAt)),
    creators: store.all("creators").filter((x) => x.status === "approved" && (!s.creatorId || x.id === s.creatorId)), media: store.all("media").map((m) => ({ id: m.id, name: m.name })) })),
  r("POST", "live", "live.write", async (c, s) => {
    const b = await body(c, z.object({ title: z.string().trim().min(3, "Add a title"), description: z.string().default(""), creatorId: z.string(), scheduledAt: z.string(), mediaId: z.string().default("media-a"), ageRating: z.number().default(0) }));
    if (s.creatorId && b.creatorId !== s.creatorId) throw forbidden("Creators can only schedule their own streams.");
    const cr = store.get("creators", b.creatorId); if (!cr || cr.status !== "approved") throw badRequest("Pick an approved creator.");
    const l = { id: newId("live"), title: b.title, description: b.description, creatorId: b.creatorId, status: "scheduled", scheduledAt: new Date(b.scheduledAt).toISOString(), mediaId: b.mediaId, ageRating: b.ageRating, peakViewers: 0, poster: artUrl("backdrop", b.title, 200, "noir") };
    store.put("live", l); audit(s, "create", "live", l.id, b.title); return l;
  }),
  r("POST", "live/:id/:action", "live.write", async (c, s) => {
    const l = store.get("live", c.params.id); if (!l) throw notFound("Live stream");
    if (s.creatorId && l.creatorId !== s.creatorId) throw forbidden("Creators can only control their own streams.");
    const a = c.params.action;
    if (a === "start") { if (l.status === "live") throw new ApiError(409, "already_live", "This stream is already live."); l.status = "live"; l.startedAt = nowIso(); l.endedAt = undefined; l.peakViewers = Math.max(l.peakViewers, 1 + Math.floor(Math.random() * 40)); }
    else if (a === "stop") { if (l.status !== "live") throw new ApiError(409, "not_live", "This stream is not live."); l.status = "ended"; l.endedAt = nowIso(); }
    else if (a === "offline") { l.status = "offline"; }
    else if (a === "moderate") { l.status = "offline"; }
    else throw notFound("Action");
    store.put("live", l); audit(s, `live.${a}`, "live", l.id, l.title); return l;
  }),
  r("DELETE", "live/:id", "live.write", (c, s) => {
    const l = store.get("live", c.params.id); if (!l) throw notFound("Live stream");
    if (s.creatorId && l.creatorId !== s.creatorId) throw forbidden("Creators can only delete their own streams.");
    if (l.status === "live") throw new ApiError(409, "still_live", "Stop the stream first.");
    store.del("live", l.id); audit(s, "delete", "live", l.id, l.title); return { ok: true };
  }),

  /* users, staff, roles */
  r("GET", "users", "users.read", (c) => {
    const q = (c.query.get("q") ?? "").toLowerCase();
    return { items: store.all("users").filter((u) => u.status !== "deleted" && (!q || u.name.toLowerCase().includes(q) || u.email.includes(q))).map((u) => {
      const sub = store.get("subscriptions", u.id);
      return { ...u, plan: sub ? store.get("plans", sub.planId)?.name + " " + store.get("plans", sub.planId)?.period : undefined, subStatus: sub?.status, profiles: store.where("profiles", (p) => p.userId === u.id).length };
    }).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)) };
  }),
  r("GET", "users/:id", "users.read", (c) => {
    const u = store.get("users", c.params.id); if (!u) throw notFound("User");
    return { user: u, profiles: store.where("profiles", (p) => p.userId === u.id).map(scrubPin), devices: store.where("devices", (d) => d.userId === u.id), subscription: store.get("subscriptions", u.id),
      plan: store.get("plans", store.get("subscriptions", u.id)?.planId ?? ""), transactions: store.where("transactions", (t) => t.userId === u.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), tickets: store.where("tickets", (t) => t.userId === u.id).length,
      entitlements: store.where("entitlements", (e) => e.userId === u.id), coins: store.where("ledger", (l) => l.userId === u.id).reduce((a, l) => a + l.coins, 0) };
  }),
  r("PATCH", "users/:id", "users.write", async (c, s) => {
    const b = await body(c, z.object({ status: z.enum(["active", "suspended"]), reason: z.string().trim().min(3, "A reason is required") }));
    const u = store.update("users", c.params.id, (x) => { x.status = b.status; }); if (!u) throw notFound("User");
    if (b.status === "suspended") for (const ss of store.all("sessions").filter((x) => x.userId === u.id)) store.del("sessions", ss.token);
    audit(s, "user.status", "user", u.id, `${b.status}: ${b.reason}`); return u;
  }),
  r("GET", "staff", "roles.write", () => ({ items: store.all("staff").map((x) => ({ ...x, roleName: store.get("roles", x.roleId)?.name })), roles: store.all("roles"), permissions: PERMISSIONS, creators: store.all("creators") })),
  r("POST", "staff", "roles.write", async (c, s) => {
    const b = await body(c, z.object({ email: z.string().email(), name: z.string().min(2), roleId: z.string(), creatorId: z.string().optional(), password: z.string().min(8, "Use at least 8 characters") }));
    if (store.first("staff", (x) => x.email === b.email.toLowerCase())) throw new ApiError(409, "exists", "A staff member with this email exists.");
    const role = store.get("roles", b.roleId); if (!role) throw notFound("Role");
    if (role.scoped && !b.creatorId) throw badRequest("A scoped creator role needs a creator profile.");
    const st = { id: newId("staff"), email: b.email.toLowerCase(), name: b.name, roleId: b.roleId, creatorId: b.creatorId, status: "active", createdAt: nowIso() };
    store.put("staff", st); store.put("settings", { id: `pw:${st.id}`, hash: hash(b.password) }); audit(s, "create", "staff", st.id, `${st.name} as ${role.name}`); return st;
  }),
  r("PATCH", "staff/:id", "roles.write", async (c, s) => {
    const b = await body(c, z.object({ roleId: z.string().optional(), status: z.enum(["active", "disabled"]).optional() }));
    if (c.params.id === s.staff.id && (b.status === "disabled" || (b.roleId && b.roleId !== s.staff.roleId))) throw badRequest("You cannot change your own role or disable yourself.");
    const st = store.update("staff", c.params.id, (x) => { if (b.roleId) x.roleId = b.roleId; if (b.status) x.status = b.status; }); if (!st) throw notFound("Staff");
    audit(s, "update", "staff", st.id, JSON.stringify(b)); return st;
  }),
  r("PUT", "roles/:id", "roles.write", async (c, s) => {
    const b = await body(c, z.object({ permissions: z.array(z.enum(PERMISSIONS)) }));
    const role = store.get("roles", c.params.id); if (!role) throw notFound("Role");
    if (role.id === "role-super" && !(b.permissions.includes("roles.write") && b.permissions.length === PERMISSIONS.length)) throw badRequest("The Super admin role always keeps every permission.");
    role.permissions = b.permissions; store.put("roles", role); audit(s, "update", "role", role.id, `${b.permissions.length} permissions`); return role;
  }),
  r("GET", "audit", "roles.write", () => ({ items: store.all("audit").sort((a, b) => b.at.localeCompare(a.at)).slice(0, 100) })),

  /* pricing & billing */
  r("GET", "pricing", "pricing.write", () => ({ plans: store.all("plans").sort((a, b) => a.tier - b.tier || a.price - b.price), coupons: store.all("coupons"),
    titles: store.all("titles").filter((t) => t.access === "rent_buy" || t.rentPrice || t.buyPrice).map((t) => ({ id: t.id, name: t.name, access: t.access, rentPrice: t.rentPrice, buyPrice: t.buyPrice, rentHours: t.rentHours })) })),
  r("PUT", "plans/:id", "pricing.write", async (c, s) => {
    const b = await body(c, z.object({ price: z.number().min(0), introPrice: z.number().min(0).optional(), introCycles: z.number().int().min(0), trialDays: z.number().int().min(0), screens: z.number().int().min(1), devices: z.number().int().min(1), active: z.boolean() }));
    const p = store.update("plans", c.params.id, (x) => Object.assign(x, b)); if (!p) throw notFound("Plan"); audit(s, "update", "plan", p.id, `Price ${p.price}`); return p;
  }),
  r("POST", "coupons", "pricing.write", async (c, s) => {
    const b = await body(c, z.object({ code: z.string().trim().toUpperCase().min(4, "At least 4 characters").regex(/^[A-Z0-9-]+$/, "Letters, numbers and dashes"), kind: z.enum(["percent", "flat"]), value: z.number().min(1), appliesTo: z.enum(["plan", "rent", "buy", "all"]), maxUses: z.number().int().min(1), expiresAt: z.string().optional(), description: z.string().default("") }));
    if (b.kind === "percent" && b.value > 100) throw badRequest("A percentage cannot exceed 100.");
    if (store.get("coupons", b.code)) throw new ApiError(409, "exists", "That coupon code exists."); const cp = { ...b, uses: 0, active: true, usedBy: [], expiresAt: b.expiresAt ? new Date(b.expiresAt).toISOString() : undefined };
    store.put("coupons", cp); audit(s, "create", "coupon", cp.code, cp.description); return cp;
  }),
  r("PATCH", "coupons/:code", "pricing.write", async (c, s) => {
    const b = await body(c, z.object({ active: z.boolean() })); const cp = store.update("coupons", c.params.code, (x) => { x.active = b.active; }); if (!cp) throw notFound("Coupon");
    audit(s, b.active ? "enable" : "disable", "coupon", cp.code, ""); return cp;
  }),
  r("GET", "transactions", "finance.read", (c) => {
    const status = c.query.get("status"), kind = c.query.get("kind"), q = (c.query.get("q") ?? "").toLowerCase();
    const items = store.all("transactions").filter((t) => (!status || t.status === status) && (!kind || t.kind === kind)).map((t) => ({ ...t, userName: store.get("users", t.userId)?.name, userEmail: store.get("users", t.userId)?.email }))
      .filter((t) => !q || t.invoiceNo.toLowerCase().includes(q) || (t.userEmail ?? "").includes(q) || t.targetName.toLowerCase().includes(q)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { items: items.slice(0, 200), total: items.length };
  }),
  r("POST", "transactions/:id/refund", "pricing.write", async (c, s) => {
    const b = await body(c, z.object({ reason: z.string().trim().min(3, "A reason is required") }));
    const t = store.get("transactions", c.params.id); if (!t) throw notFound("Transaction");
    if (t.status !== "succeeded" || t.kind === "refund") throw new ApiError(409, "not_refundable", "Only successful payments can be refunded.");
    store.update("transactions", t.id, (x) => { x.status = "refunded"; x.refundedAt = nowIso(); x.refundReason = b.reason; });
    store.put("transactions", { id: newId("tx"), userId: t.userId, kind: "refund", targetName: `Refund: ${t.targetName}`, amount: -t.amount, status: "succeeded", invoiceNo: `DEMO-REF-${t.invoiceNo.slice(-4)}`, createdAt: nowIso(), note: b.reason } );
    if (t.checkoutId) { const ent = store.get("entitlements", `ent:${t.checkoutId}`); if (ent) store.del("entitlements", ent.id); const co = store.get("checkouts", t.checkoutId); if (co?.kind === "plan") store.update("subscriptions", t.userId, (x) => { x.status = "expired"; x.renewsAt = nowIso(); }); }
    notify(t.userId, "system", "Refund issued (demo)", `${t.targetName}: ${b.reason}`);
    audit(s, "refund", "transaction", t.id, b.reason); return { ok: true };
  }),
  r("GET", "invoices/:id", "finance.read", (c) => {
    const t = store.get("transactions", c.params.id); if (!t) throw notFound("Invoice");
    const u = store.get("users", t.userId);
    return new Response(invoicePdf(t, u) , { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${t.invoiceNo}-DEMO.pdf"` } });
  }),

  /* rewards & referrals */
  r("GET", "rewards-config", "rewards.write", () => {
    const refs = store.all("referrals");
    const top = new Map(); refs.filter((x) => x.status === "qualified").forEach((x) => top.set(x.referrerId, (top.get(x.referrerId) ?? 0) + 1));
    return { reward: store.get("settings", "rewardConfig"), referral: store.get("settings", "referralConfig"), flags: allFlags().map((f) => f.flag).sort((a, b) => (a.status === "open" ? -1 : 1) - (b.status === "open" ? -1 : 1)),
      performance: { invited: refs.length, verified: refs.filter((x) => x.status !== "signed_up").length, qualified: refs.filter((x) => x.status === "qualified").length, topReferrers: [...top].map(([id, n]) => ({ name: store.get("users", id)?.name ?? id, qualified: n })).sort((a, b) => b.qualified - a.qualified).slice(0, 5) },
      coinsIssued: store.all("ledger").filter((l) => l.coins > 0).reduce((a, l) => a + l.coins, 0) };
  }),
  r("PUT", "rewards-config", "rewards.write", async (c, s) => {
    const b = await body(c, z.object({ reward: z.object({ signup: z.number().min(0), checkin: z.number().min(0), watchPer30Min: z.number().min(0), profileComplete: z.number().min(0), streak7Bonus: z.number().min(0), dailyCap: z.number().min(0), expiryDays: z.number().min(1), coinValueInr: z.number().min(0) }), referral: z.object({ qualifyOn: z.enum(["verified", "plan"]), referrerCoins: z.number().min(0), inviteeCoins: z.number().min(0) }) }));
    const rc = store.get("settings", "rewardConfig"), rf = store.get("settings", "referralConfig");
    store.put("settings", { ...rc, ...b.reward }); store.put("settings", { ...rf, ...b.referral }); audit(s, "update", "rewards", "config", `qualify on ${b.referral.qualifyOn}, cap ${b.reward.dailyCap}`); return { ok: true };
  }),
  r("POST", "flags/:id", "rewards.write", async (c, s) => {
    const b = await body(c, z.object({ action: z.enum(["clear", "revoke"]), reason: z.string().trim().min(3, "A reason is required") }));
    const hit = allFlags().find((f) => f.flag.id === c.params.id); if (!hit) throw notFound("Flag");
    const doc = store.get("settings", hit.doc);
    const f = doc.flags.find((x) => x.id === hit.flag.id); f.status = b.action === "clear" ? "cleared" : "revoked"; f.handledBy = s.staff.name; store.put("settings", doc);
    if (b.action === "revoke") store.put("ledger", { id: `led:${f.userId}:revoke:${f.id}`, userId: f.userId, kind: "admin", coins: -f.coins, label: `Coins revoked: ${b.reason}`, dedupeKey: `revoke:${f.id}`, createdAt: nowIso() } );
    audit(s, `flag.${b.action}`, "suspicious", f.id, b.reason); return { ok: true };
  }),

  /* support & notifications */
  r("GET", "tickets", "support.write", (c) => {
    const st = c.query.get("status");
    return { items: store.all("tickets").filter((t) => !st || t.status === st).map((t) => ({ ...t, userName: store.get("users", t.userId)?.name, userEmail: store.get("users", t.userId)?.email })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) };
  }),
  r("POST", "tickets/:id/reply", "support.write", async (c, s) => {
    const b = await body(c, z.object({ body: z.string().trim().min(2, "Write a reply"), status: z.enum(["open", "pending", "resolved", "closed"]).default("pending") }));
    const t = store.get("tickets", c.params.id); if (!t) throw notFound("Ticket");
    t.messages.push({ id: newId("m"), from: "staff", author: s.staff.name, body: b.body, at: nowIso() }); t.status = b.status; t.updatedAt = nowIso(); t.assignee = s.staff.name; store.put("tickets", t);
    notify(t.userId, "support", `Reply on: ${t.subject}`, b.body.slice(0, 140)); audit(s, "reply", "ticket", t.id, b.status); return t;
  }),
  r("PATCH", "tickets/:id", "support.write", async (c, s) => {
    const b = await body(c, z.object({ status: z.enum(["open", "pending", "resolved", "closed"]).optional(), priority: z.enum(["low", "normal", "high"]).optional() }));
    const t = store.update("tickets", c.params.id, (x) => { Object.assign(x, b); x.updatedAt = nowIso(); }); if (!t) throw notFound("Ticket"); audit(s, "update", "ticket", t.id, JSON.stringify(b)); return t;
  }),
  r("GET", "notification-history", "support.write", () => ({
    campaigns: store.all("campaigns").sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    recent: store.all("notifications").filter((n) => n.channel === "whatsapp").sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20),
    optedIn: store.all("users").filter((u) => u.notifications.whatsapp && u.status === "active").length,
  })),
  r("POST", "campaigns", "support.write", async (c, s) => {
    const b = await body(c, z.object({ name: z.string().trim().min(3), audience: z.enum(["all", "premium", "hindi", "tamil"]), message: z.string().trim().min(5).max(300), send: z.boolean() }));
    const optedIn = store.all("users").filter((u) => u.notifications.whatsapp && u.status === "active" && (b.audience === "all" || (b.audience === "premium" && store.get("subscriptions", u.id)?.planId.startsWith("premium")) || (b.audience === "hindi" && u.language === "Hindi") || (b.audience === "tamil" && u.language === "Tamil")));
    if (!b.send) return { preview: true, recipients: optedIn.length, sample: optedIn.slice(0, 3).map((u) => u.name), message: b.message, notice: "Preview only. Only users who opted in are counted. Delivery is simulated." };
    const cmp = { id: newId("cmp"), name: b.name, audience: b.audience, message: b.message, createdAt: nowIso(), status: "simulated_sent", recipients: optedIn.length, staff: s.staff.name };
    store.put("campaigns", cmp);
    for (const u of optedIn) notify(u.id, "release", b.name, b.message, { channel: "whatsapp", simulated: true });
    audit(s, "campaign", "campaign", cmp.id, `${optedIn.length} recipients (simulated)`); return { preview: false, campaign: cmp };
  }),

  /* settings */
  r("GET", "settings", "settings.read", () => ({ optional: enabledFeatures(), optionalMeta: OPTIONAL_FEATURES, tmdbEnabled: tmdbEnabled(), db: "Browser storage (this browser's own demo store)" })),
  r("POST", "demo/reset", "roles.write", (_c, s) => { audit(s, "reset", "system", "-", "Demo data reset"); resetStore(); return { ok: true }; }),
];

export const handleAdmin = createRouter(routes);
export { ageLabel };
