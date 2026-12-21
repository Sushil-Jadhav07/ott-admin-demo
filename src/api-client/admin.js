import { makeRequester, qs } from "./core";

export function createAdminApi(o = {}) {
  const r = makeRequester(o);
  const base = (o.baseUrl ?? "") + "/api/demo";
  return {
    login: (b) => r("POST", "auth/login", b),
    logout: () => r("POST", "auth/logout"),
    getMe: () => r("GET", "me"),
    getAnalytics: (q) => r("GET", `analytics${qs(q)}`),
    exportUrl: (report, q) => `${base}/analytics/export${qs({ report, ...q })}`,
    // content
    listTitles: (q) => r("GET", `titles${qs(q)}`),
    getTitle: (id) => r("GET", `titles/${id}`),
    createTitle: (b) => r("POST", "titles", b),
    updateTitle: (id, b) => r("PATCH", `titles/${id}`, b),
    publishTitle: (id) => r("POST", `titles/${id}/publish`),
    scheduleTitle: (id, publishAt) => r("POST", `titles/${id}/schedule`, { publishAt }),
    unpublishTitle: (id, reason) => r("POST", `titles/${id}/unpublish`, { reason }),
    deleteTitle: (id) => r("DELETE", `titles/${id}`),
    createEpisode: (titleId, b) => r("POST", `titles/${titleId}/episodes`, b),
    updateEpisode: (id, b) => r("PATCH", `episodes/${id}`, b),
    deleteEpisode: (id) => r("DELETE", `episodes/${id}`),
    tmdbSearch: (q) => r("GET", `tmdb/search${qs({ q })}`),
    // media
    listMedia: () => r("GET", "media"),
    uploadMedia: (form) => r("POST", "media/upload", form),
    linkMedia: (b) => r("POST", "media/validate-url", b),
    deleteMedia: (id) => r("DELETE", `media/${id}`),
    generateSubtitles: (b) => r("POST", "subtitles/generate", b),
    importSubtitles: (b) => r("POST", "subtitles/import", b),
    saveSubtitles: (id, cues) => r("PATCH", `subtitles/${id}`, { cues }),
    approveSubtitles: (id) => r("POST", `subtitles/${id}/approve`),
    deleteSubtitles: (id) => r("DELETE", `subtitles/${id}`),
    // home
    getHome: () => r("GET", "home-config"),
    saveHome: (b) => r("PUT", "home-config", b),
    // moderation
    getModeration: () => r("GET", "moderation"),
    moderateTitle: (id, b) => r("POST", `moderation/title/${id}`, b),
    moderateReview: (id, b) => r("POST", `moderation/review/${id}`, b),
    moderateReport: (id, b) => r("POST", `moderation/report/${id}`, b),
    // creators & live
    getCreators: () => r("GET", "creators"),
    setCreatorStatus: (id, b) => r("PATCH", `creators/${id}`, b),
    getLive: () => r("GET", "live"),
    createLive: (b) => r("POST", "live", b),
    liveAction: (id, action) => r("POST", `live/${id}/${action}`),
    deleteLive: (id) => r("DELETE", `live/${id}`),
    // users & staff
    getUsers: (q) => r("GET", `users${qs({ q })}`),
    getUser: (id) => r("GET", `users/${id}`),
    setUserStatus: (id, b) => r("PATCH", `users/${id}`, b),
    getStaff: () => r("GET", "staff"),
    createStaff: (b) => r("POST", "staff", b),
    updateStaff: (id, b) => r("PATCH", `staff/${id}`, b),
    saveRole: (id, permissions) => r("PUT", `roles/${id}`, { permissions }),
    getAudit: () => r("GET", "audit"),
    // pricing
    getPricing: () => r("GET", "pricing"),
    savePlan: (id, b) => r("PUT", `plans/${id}`, b),
    createCoupon: (b) => r("POST", "coupons", b),
    setCoupon: (code, active) => r("PATCH", `coupons/${code}`, { active }),
    getTransactions: (q) => r("GET", `transactions${qs(q)}`),
    refund: (id, reason) => r("POST", `transactions/${id}/refund`, { reason }),
    invoiceUrl: (id) => `${base}/invoices/${encodeURIComponent(id)}`,
    // rewards
    getRewards: () => r("GET", "rewards-config"),
    saveRewards: (b) => r("PUT", "rewards-config", b),
    reviewFlag: (id, b) => r("POST", `flags/${id}`, b),
    // support
    getTickets: (status) => r("GET", `tickets${qs({ status })}`),
    replyTicket: (id, b) => r("POST", `tickets/${id}/reply`, b),
    setTicket: (id, b) => r("PATCH", `tickets/${id}`, b),
    getNotificationHistory: () => r("GET", "notification-history"),
    campaign: (b) => r("POST", "campaigns", b),
    getSettings: () => r("GET", "settings"),
    resetDemo: () => r("POST", "demo/reset"),
  };
}

