import { z } from "zod";
import { pinGranted, subscriptionOf } from "./access.js";
import { tickSubscription } from "./billing.js";

import { notify } from "./notify.js";
import { award, maybeProfileReward, referralOnVerified, registerReferral, rewardConfig } from "./rewards.js";
import { store } from "./store.js";
import { ApiError, badRequest, forbidden, hash, newId, nowIso, nowMs, otpCode, refCode, token, unauthorized } from "./util.js";

export const SESSION_COOKIE = "imaxx_session";
export const DEVICE_COOKIE = "imaxx_device";
export const OTP_TTL_MS = Number(import.meta.env?.VITE_OTP_TTL_SEC ?? 300) * 1000;
const MAX_ATTEMPTS = 5;
const COLORS = ["#FFB33C", "#3CC7FF", "#7DD87F", "#FF7A8A", "#B28CFF", "#FF9F5A"];

export function getAuth(c) {
  const tok = c.cookies[SESSION_COOKIE];
  const session = tok ? store.get("sessions", tok) : undefined;
  if (!session) return {};
  const user = store.get("users", session.userId);
  if (!user || user.status === "deleted") return {};
  const profile = store.get("profiles", session.profileId);
  return { user, session, profile: profile?.userId === user.id ? profile : undefined, device: store.get("devices", session.deviceId) };
}
export function requireAuth(c, opts = {}) {
  const a = getAuth(c);
  if (!a.user || !a.session || !a.device) throw unauthorized();
  if (a.user.status === "suspended") throw forbidden("This account is suspended. Contact support.");
  if (opts.profile && !a.profile) throw new ApiError(409, "profile_required", "Choose a profile to continue.");
  return a ;
}

/* ───────────── OTP ───────────── */

const otpView = (o) => ({ challengeId: o.id, email: o.email, purpose: o.purpose, expiresInSec: Math.round(OTP_TTL_MS / 1000), demoCode: o.code, notice: "DEMO: no email was sent. The code is shown here so you can test the flow." });

function issueOtp(user, purpose, previousId) {
  if (previousId) store.update("otp", previousId, (o) => { o.superseded = true; });
  const o = { id: newId("otp"), userId: user.id, purpose, code: otpCode(), expiresAt: nowMs() + OTP_TTL_MS, attempts: 0, email: user.email, createdAt: nowMs() };
  store.put("otp", o);
  return o;
}

export function signup(input) {
  const exists = store.first("users", (u) => u.email === input.email);
  if (exists && exists.status !== "pending") throw new ApiError(409, "email_taken", "An account with this email already exists. Log in instead.");
  const user = exists ?? {
    id: newId("u"), email: input.email, name: input.name, status: "pending", verified: false, language: "English", referralCode: refCode(input.name),
    notifications: { email: true, push: true, whatsapp: false, releases: true, renewals: true }, downloads: { quality: "480p", wifiOnly: true }, dataSaver: false, purchasePinRequired: false, createdAt: nowIso(),
  };
  user.name = input.name;
  store.tx(() => {
    store.put("users", user);
    store.put("settings", { id: `pw:${user.id}`, hash: hash(input.password) });
    if (!exists) {
      store.put("profiles", defaultProfile(user));
      registerReferral(user, input.referralCode || undefined);
    }
  });
  return otpView(issueOtp(user, "signup"));
}

const defaultProfile = (u) => ({ id: newId("p"), userId: u.id, name: u.name.split(" ")[0], color: COLORS[0], kids: false, maxAge: 18, pinLocked: false, blockedTitleIds: [], language: "English", interests: [], createdAt: nowIso() });

export function login(email, password) {
  const user = store.first("users", (u) => u.email === email.toLowerCase());
  const pw = user && store.get("settings", `pw:${user.id}`);
  if (!user || user.status === "deleted" || !pw || pw.hash !== hash(password)) throw new ApiError(401, "invalid_credentials", "Email or password is incorrect.");
  if (user.status === "suspended") throw forbidden("This account is suspended. Contact support.");
  return otpView(issueOtp(user, user.verified ? "login" : "signup"));
}

export function recover(email) {
  const user = store.first("users", (u) => u.email === email.toLowerCase() && u.status !== "deleted");
  // Same response whether or not the account exists, as a real service would behave.
  if (!user) return { challengeId: newId("otp"), email, purpose: "recover", expiresInSec: Math.round(OTP_TTL_MS / 1000), notice: "DEMO: if this email has an account, a code was sent. Unknown emails get no code here." };
  return otpView(issueOtp(user, "recover"));
}

export function resendOtp(challengeId) {
  const o = store.get("otp", challengeId);
  if (!o) throw badRequest("This verification request no longer exists. Start again.");
  if (nowMs() - o.createdAt < 20_000) throw new ApiError(429, "resend_too_soon", `Wait ${Math.ceil((20_000 - (nowMs() - o.createdAt)) / 1000)} seconds before asking for a new code.`);
  const user = store.get("users", o.userId);
  return otpView(issueOtp(user, o.purpose, o.id));
}

export function checkOtp(challengeId, code) {
  const o = store.get("otp", challengeId);
  if (!o || o.used) throw badRequest("This code is no longer valid. Request a new one.");
  if (o.superseded) throw new ApiError(400, "otp_replaced", "This code was replaced by a newer one. Use the latest code.");
  if (nowMs() > o.expiresAt) throw new ApiError(400, "otp_expired", "This code has expired. Request a new one.");
  if (o.attempts >= MAX_ATTEMPTS) throw new ApiError(429, "otp_locked", "Too many wrong attempts. Request a new code.");
  if (o.code !== code.trim()) {
    store.update("otp", o.id, (x) => { x.attempts += 1; });
    const left = MAX_ATTEMPTS - o.attempts - 1;
    throw new ApiError(400, "otp_incorrect", left > 0 ? `Incorrect code. ${left} attempt${left === 1 ? "" : "s"} left.` : "Incorrect code. Request a new one.");
  }
  return o;
}

/** Verifies the OTP and signs the user in (signup, login) or opens the reset step (recover). */
export function verifyOtp(c, challengeId, code) {
  const o = checkOtp(challengeId, code);
  const user = store.get("users", o.userId);
  if (o.purpose === "recover") {
    store.update("otp", o.id, (x) => { x.verified = true; x.expiresAt = nowMs() + 10 * 60_000; });
    return { verified: true, next: "reset"  };
  }
  store.update("otp", o.id, (x) => { x.used = true; });
  if (o.purpose === "signup" || !user.verified) {
    store.update("users", user.id, (u) => { u.verified = true; u.status = "active"; });
    award(user.id, "signup", rewardConfig().signup, "Welcome bonus", "signup");
    referralOnVerified(user.id);
  }
  createSession(c, store.get("users", user.id));
  return { verified: true, next: "home"  };
}

export function resetPassword(challengeId, password) {
  const o = store.get("otp", challengeId);
  if (!o || !o.verified || o.used || nowMs() > o.expiresAt) throw badRequest("Verify the code first, or request a new one.");
  if (password.length < 8) throw badRequest("Use at least 8 characters.");
  store.put("settings", { id: `pw:${o.userId}`, hash: hash(password) });
  store.update("otp", o.id, (x) => { x.used = true; });
  return { ok: true };
}

/** DEMO: simulated Google sign-in. No Google OAuth happens. */
export function googleDemo(c) {
  let user = store.first("users", (u) => u.email === "google.demo@imaxx.demo");
  if (!user) {
    user = { id: newId("u"), email: "google.demo@imaxx.demo", name: "Gita Google (demo)", status: "active", verified: true, google: true, language: "English", referralCode: refCode("Gita"), notifications: { email: true, push: true, whatsapp: false, releases: true, renewals: true }, downloads: { quality: "480p", wifiOnly: true }, dataSaver: false, purchasePinRequired: false, createdAt: nowIso(), demo: true };
    store.put("users", user);
    store.put("profiles", defaultProfile(user));
    award(user.id, "signup", rewardConfig().signup, "Welcome bonus", "signup");
  }
  createSession(c, user);
  return { ok: true };
}

/* ───────────── sessions & devices ───────────── */
const deviceName = (ua, kind) => {
  if (kind === "tv") return "TV browser preview";
  const b = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "device";
  return `${b} on ${os}`;
};

export function deviceLimitFor(userId) { return subscriptionOf(userId).plan?.devices ?? 2; }
export function screenLimitFor(userId) { const s = subscriptionOf(userId); return s.active ? (s.plan?.screens ?? 1) : 1; }

export function createSession(c, user, kind = "web", nameOverride) {
  let device = c.cookies[DEVICE_COOKIE] ? store.get("devices", c.cookies[DEVICE_COOKIE]) : undefined;
  if (device && device.userId !== user.id) device = undefined;
  if (!device) {
    const count = store.where("devices", (d) => d.userId === user.id && !d.blocked).length;
    device = { id: newId("d"), userId: user.id, name: nameOverride ?? deviceName(c.req.headers.get("user-agent") ?? "", kind), kind: kind === "tv" ? "tv" : "web", createdAt: nowIso(), lastActive: nowIso(), blocked: count >= deviceLimitFor(user.id) };
  }
  device.lastActive = nowIso();
  store.put("devices", device);
  const s = { token: token(), userId: user.id, deviceId: device.id, kind, createdAt: nowIso(), pinGrants: {} };
  const profiles = store.where("profiles", (p) => p.userId === user.id);
  if (profiles.length === 1 && !profiles[0].pinLocked) s.profileId = profiles[0].id;
  store.put("sessions", s);
  c.setCookie(SESSION_COOKIE, s.token, { maxAgeSec: 60 * 60 * 24 * 30 });
  c.setCookie(DEVICE_COOKIE, device.id, { maxAgeSec: 60 * 60 * 24 * 365 });
  store.update("users", user.id, (u) => { u.lastSeenAt = nowIso(); });
  return s;
}

export function releaseDevicePlayback(deviceId, reason) {
  for (const p of store.where("playback", (x) => x.deviceId === deviceId && !x.endedAt)) store.update("playback", p.id, (x) => { x.endedAt = nowIso(); x.endReason = reason; x.demoHold = false; });
}

export function logout(c) {
  const a = getAuth(c);
  if (a.session) {
    releaseDevicePlayback(a.session.deviceId, "signed_out");
    store.del("sessions", a.session.token);
  }
  c.clearCookie(SESSION_COOKIE);
  return { ok: true };
}

export function listDevices(a) {
  return store.where("devices", (d) => d.userId === a.user.id).sort((x, y) => Date.parse(y.lastActive) - Date.parse(x.lastActive)).map((d) => ({ ...d, current: d.id === a.device.id }));
}
export function removeDevice(c, a, id) {
  const d = store.get("devices", id);
  if (!d || d.userId !== a.user.id) throw forbidden();
  releaseDevicePlayback(id, "device_removed");
  for (const s of store.where("sessions", (x) => x.deviceId === id)) store.del("sessions", s.token);
  store.del("devices", id);
  const limit = deviceLimitFor(a.user.id);
  const free = store.where("devices", (x) => x.userId === a.user.id && !x.blocked).length;
  if (id !== a.device.id && a.device.blocked && free < limit) store.update("devices", a.device.id, (x) => { x.blocked = false; });
  if (id === a.device.id) c.clearCookie(SESSION_COOKIE);
  return { ok: true, signedOut: id === a.device.id };
}

/* ───────────── me, profiles, pins ───────────── */
export function me(a) {
  tickSubscription(a.user.id);
  const s = subscriptionOf(a.user.id);
  return {
    user: a.user, profiles: store.where("profiles", (p) => p.userId === a.user.id).sort((x, y) => Date.parse(x.createdAt) - Date.parse(y.createdAt)).map(scrubPin),
    activeProfileId: a.profile?.id, deviceId: a.device.id, kind: a.session.kind, plan: s.plan , subscription: s.sub,
    unreadNotifications: store.where("notifications", (n) => n.userId === a.user.id && !n.read).length, pinGrants: a.session.pinGrants, deviceBlocked: !!a.device.blocked,
  };
}
/** Never send raw PINs to the browser; send a flag instead. */
export const scrubPin = (p) => ({ ...p, pin: p.pin ? "••••" : undefined });

export function updateMe(a, patch) {
  const schema = z.object({
    name: z.string().trim().min(2).optional(), language: z.string().optional(), phone: z.string().optional(),
    whatsappPhone: z.string().regex(/^\+?\d{8,14}$/, "Enter a phone number with country code, digits only").optional().or(z.literal("")),
    notifications: z.object({ email: z.boolean(), push: z.boolean(), whatsapp: z.boolean(), releases: z.boolean(), renewals: z.boolean() }).optional(),
    downloads: z.object({ quality: z.enum(["360p", "480p", "720p", "1080p"]), wifiOnly: z.boolean() }).optional(), dataSaver: z.boolean().optional(), purchasePinRequired: z.boolean().optional(),
  });
  const p = schema.parse(patch);
  if (p.notifications?.whatsapp && !(p.whatsappPhone ?? a.user.whatsappPhone)) throw badRequest("Add a WhatsApp number before opting in to WhatsApp updates.");
  if (p.purchasePinRequired && !store.where("profiles", (x) => x.userId === a.user.id && !!x.pin).length) throw badRequest("Set a PIN on a profile first, then require it for purchases.");
  const u = store.update("users", a.user.id, (x) => Object.assign(x, p));
  maybeProfileReward(u);
  if (p.notifications?.whatsapp) notify(u.id, "system", "WhatsApp updates on (simulated)", "Campaign and renewal messages will appear here as simulated deliveries.");
  return u;
}

export function deleteAccount(c, a, confirmEmail) {
  if (confirmEmail.trim().toLowerCase() !== a.user.email) throw badRequest("Type your email address exactly to confirm.");
  for (const s of store.where("sessions", (x) => x.userId === a.user.id)) store.del("sessions", s.token);
  for (const d of store.where("devices", (x) => x.userId === a.user.id)) { releaseDevicePlayback(d.id, "account_deleted"); store.del("devices", d.id); }
  store.update("users", a.user.id, (u) => { u.status = "deleted"; u.email = `deleted+${u.id}@imaxx.demo`; u.name = "Deleted user"; });
  c.clearCookie(SESSION_COOKIE);
  return { ok: true };
}

export function saveProfile(a, input, id) {
  const profiles = store.where("profiles", (p) => p.userId === a.user.id);
  const cur = id ? profiles.find((p) => p.id === id) : undefined;
  if (id && !cur) throw forbidden();
  if (!cur && profiles.length >= 5) throw badRequest("An account can have up to 5 profiles.");
  const pin = input.pin === "" ? undefined : input.pin ? input.pin : cur?.pin;
  if (input.pinLocked && !pin) throw badRequest("Set a 4-digit PIN to lock this profile.");
  const kids = input.kids;
  const p = {
    id: cur?.id ?? newId("p"), userId: a.user.id, name: input.name, color: input.color, kids, maxAge: kids ? Math.min(input.maxAge, 12) : input.maxAge, pin, pinLocked: !!input.pinLocked && !!pin,
    blockedTitleIds: input.blockedTitleIds ?? cur?.blockedTitleIds ?? [], dailyLimitMin: input.dailyLimitMin ?? undefined, language: input.language, interests: input.interests ?? cur?.interests ?? [], createdAt: cur?.createdAt ?? nowIso(),
  };
  if (cur && cur.pin && input.pin === undefined) p.pin = cur.pin;
  // Changing PIN settings on an existing PIN-protected profile requires the current PIN (a child cannot unlock themselves).
  if (cur?.pin && !pinGranted(a.session, "profile") && a.profile?.id !== cur.id) throw new ApiError(403, "pin_required", "Enter this profile's PIN to change it.", { needsPin: "profile" });
  store.put("profiles", p);
  maybeProfileReward(a.user);
  return scrubPin(p);
}
export function deleteProfile(a, id) {
  const profiles = store.where("profiles", (p) => p.userId === a.user.id);
  const p = profiles.find((x) => x.id === id);
  if (!p) throw forbidden();
  if (profiles.length <= 1) throw badRequest("Keep at least one profile.");
  if (p.pin && !pinGranted(a.session, "profile")) throw new ApiError(403, "pin_required", "Enter this profile's PIN to delete it.", { needsPin: "profile" });
  store.del("profiles", id);
  if (a.session.profileId === id) store.update("sessions", a.session.token, (s) => { s.profileId = undefined; });
  return { ok: true };
}
export function selectProfile(a, id, pin) {
  const p = store.get("profiles", id);
  if (!p || p.userId !== a.user.id) throw forbidden();
  if (p.pinLocked && p.pin !== pin) throw new ApiError(403, "pin_invalid", pin ? "That PIN is not correct." : "Enter the profile PIN.", { needsPin: "profile" });
  store.update("sessions", a.session.token, (s) => { s.profileId = id; if (p.pinLocked) s.pinGrants.profile = nowMs(); });
  return { ok: true };
}
/** PIN prompts: scope "profile" (open/edit), "title" (restricted titles), "purchase" (buying). Uses the active profile's PIN, else any adult PIN. */
export function verifyPin(a, scope, pin, profileId) {
  const target = (profileId ? store.get("profiles", profileId) : undefined) ?? a.profile;
  const candidates = [target, ...store.where("profiles", (p) => p.userId === a.user.id && !p.kids && !!p.pin)].filter((p) => !!p && !!p.pin);
  if (!candidates.length) throw badRequest("No PIN is set on this account. Add one in Profiles.");
  if (!candidates.some((p) => p.pin === pin)) throw new ApiError(403, "pin_invalid", "That PIN is not correct.");
  store.update("sessions", a.session.token, (s) => { s.pinGrants[scope] = nowMs(); });
  return { ok: true, validForMin: 10 };
}
export const needsPurchasePin = (a) => a.user.purchasePinRequired && !pinGranted(a.session, "purchase");
