/** Optional PDF add-ons (section 13). All OFF by default. Enable at build time with VITE_OPTIONAL_FEATURES=gift,watchParty */
const env = import.meta.env ?? {};
export const OPTIONAL_FEATURES = [
  { id: "adTier", label: "Ad-supported free plan", dependsOn: "Ad server / SSAI provider, consent banner, ad-break cue points in the player" },
  { id: "gift", label: "Gift subscriptions", dependsOn: "Payment gateway with gifting, recipient claim email, fraud checks" },
  { id: "watchParty", label: "Watch party", dependsOn: "Realtime channel (WebSocket), synced playback clock, moderated chat" },
  { id: "tipping", label: "Creator tipping", dependsOn: "Payout rails, creator KYC, tax handling, refund policy" },
  { id: "ppv", label: "Pay-per-view events", dependsOn: "Ticketing, live DRM, concurrency capacity planning" },
  { id: "menuI18n", label: "Multi-language app menus", dependsOn: "Translation files and review. Separate from audio, subtitle and content-language filters" },
] ;

export function enabledFeatures() {
  const on = new Set((env.VITE_OPTIONAL_FEATURES ?? "").split(",").map((s) => s.trim()).filter(Boolean));
  return Object.fromEntries(OPTIONAL_FEATURES.map((f) => [f.id, on.has(f.id)])) ;
}

export function publicConfig() {
  return {
    optional: enabledFeatures(),
    optionalMeta: OPTIONAL_FEATURES,
    // A wa.me link is offered only when a real number is configured. Otherwise the button explains why it is unavailable.
    whatsappSupportNumber: (env.VITE_SUPPORT_WHATSAPP ?? "").replace(/\D/g, "") || undefined,
    tmdbEnabled: false,
    demo: { otpTtlSec: Number(env.VITE_OTP_TTL_SEC ?? 300), tvCodeTtlSec: Number(env.VITE_TV_CODE_TTL_SEC ?? 120) },
  };
}
