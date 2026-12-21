import { store } from "./store.js";
import { dayKey, nowMs } from "./util.js";

export const PIN_TTL_MS = 10 * 60_000;
const GRACE_PAST_DUE_MS = 3 * 864e5;

/** Publish scheduled titles whose time has come. Cheap; called by catalogue reads. */
export function sweepScheduled() {
  const now = nowMs();
  for (const t of store.where("titles", (x) => x.status === "scheduled" && !!x.publishAt && Date.parse(x.publishAt) <= now)) {
    store.update("titles", t.id, (x) => { x.status = "published"; x.updatedAt = new Date().toISOString(); });
  }
}
export const isLiveTitle = (t) => !!t && t.status === "published";

export function subscriptionOf(userId) {
  const sub = store.get("subscriptions", userId);
  if (!sub) return { active: false };
  const plan = store.get("plans", sub.planId);
  const end = Date.parse(sub.renewsAt) + (sub.status === "past_due" ? GRACE_PAST_DUE_MS : 0);
  const active = sub.status !== "expired" && nowMs() < end;
  return { sub, plan, active };
}

export function activeEntitlement(userId, titleId) {
  const list = store.where("entitlements", (e) => e.userId === userId && e.titleId === titleId);
  const live = list.find((e) => e.kind === "buy") ?? list.find((e) => e.kind === "rent" && e.expiresAt && Date.parse(e.expiresAt) > nowMs());
  const expired = list.filter((e) => e.kind === "rent").sort((a, b) => Date.parse(b.expiresAt ?? "") - Date.parse(a.expiresAt ?? ""))[0];
  return { ent: live, expired: live ? undefined : expired };
}

export const watchedToday = (profileId) => store.get("activity", `${profileId}:${dayKey()}`)?.seconds ?? 0;

export function restrictionFor(profile, t) {
  if (!profile) return { restricted: false };
  if (profile.blockedTitleIds.includes(t.id)) return { restricted: true, code: "blocked_title", reason: "This title is blocked on this profile." };
  if (profile.kids && !t.kids) return { restricted: true, code: "not_kids", reason: "This title is not available on a Kids profile." };
  if (t.ageRating > profile.maxAge) return { restricted: true, code: "age_restricted", reason: `This title is rated ${t.ageRating === 0 ? "U" : t.ageRating + "+"}, above this profile's limit.` };
  return { restricted: false };
}

export const pinGranted = (session, scope) => {
  const at = session?.pinGrants?.[scope];
  return !!at && nowMs() - at < PIN_TTL_MS;
};

export function evaluateAccess(c) {
  const { title, user, profile, session } = c;
  if (!isLiveTitle(title)) return { allowed: false, action: "unavailable", code: "not_published", reason: "This title is not available right now." };
  if (title.comingSoon) return { allowed: false, action: "unavailable", code: "coming_soon", reason: "This title has not been released yet." };
  if (!user) return { allowed: false, action: "login", code: "login_required", reason: "Sign in to watch." };
  if (user.status !== "active") return { allowed: false, action: "blocked", code: "account_inactive", reason: "This account is not active." };
  if (!profile) return { allowed: false, action: "blocked", code: "no_profile", reason: "Choose a profile first." };
  const device = session ? store.get("devices", session.deviceId) : undefined;
  if (device?.blocked) return { allowed: false, action: "limit", code: "device_limit", reason: "This device is over your plan's device limit. Remove another device first." };

  const rs = restrictionFor(profile, title);
  if (rs.restricted) {
    if (!profile.kids && profile.pin) {
      if (!pinGranted(session, "title")) return { allowed: false, action: "pin", code: "pin_required", needsPin: "title", reason: `${rs.reason} Enter the profile PIN to continue.` };
    } else return { allowed: false, action: "blocked", code: rs.code, reason: rs.reason };
  } else if (!profile.kids && profile.pin && title.ageRating >= 16 && !pinGranted(session, "title")) {
    return { allowed: false, action: "pin", code: "pin_required", needsPin: "title", reason: "Enter the profile PIN to play restricted titles." };
  }
  if (profile.dailyLimitMin && watchedToday(profile.id) >= profile.dailyLimitMin * 60) {
    return { allowed: false, action: "blocked", code: "screen_time", reason: `Daily screen time of ${profile.dailyLimitMin} minutes reached for ${profile.name}.` };
  }

  const resumeAction = (c.progress && !c.progress.completed && c.progress.positionSec > 3) ? "resume" : "play";
  if (title.access === "free") return { allowed: true, action: resumeAction, entitlement: { kind: "free" } };
  if (title.access === "subscription") {
    const { active, sub } = subscriptionOf(user.id);
    if (active) return { allowed: true, action: resumeAction, entitlement: { kind: "subscription", expiresAt: sub?.renewsAt } };
    return { allowed: false, action: "subscribe", code: "subscription_required", reason: "Included with a plan. Subscribe to watch." };
  }
  const { ent, expired } = activeEntitlement(user.id, title.id);
  if (ent) {
    return { allowed: true, action: resumeAction, entitlement: { kind: ent.kind, expiresAt: ent.expiresAt }, rentCountdownMs: ent.expiresAt ? Date.parse(ent.expiresAt) - nowMs() : undefined };
  }
  if (expired) return { allowed: false, action: "rent", code: "rental_expired", reason: `Your rental ended on ${new Date(expired.expiresAt).toLocaleString("en-IN")}. Rent again or buy to keep it.` };
  return { allowed: false, action: "rent", code: "purchase_required", reason: "Rent for a limited time or buy to watch." };
}
