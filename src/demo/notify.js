import { store } from "./store.js";
import { newId, nowIso } from "./util.js";

/** In-app notification. Channel "whatsapp" rows are SIMULATED, nothing is sent to WhatsApp. */
export function notify(userId, kind, title, body, opts = {}) {
  const user = store.get("users", userId);
  if (opts.channel === "whatsapp" && !user?.notifications.whatsapp) return;
  const n = { id: newId("n"), userId, kind, title, body, createdAt: nowIso(), read: false, simulated: !!opts.simulated || opts.channel === "whatsapp", channel: opts.channel ?? "in_app" };
  store.put("notifications", n);
  return n;
}
