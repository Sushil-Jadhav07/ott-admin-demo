/** Plain module (no "use client") so the server layout can inline the string. */
export const THEME_KEY = "imaxx-admin-theme";
/** Runs in <head> before first paint so a saved light theme never flashes dark. Dark is the default. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");document.documentElement.dataset.theme=t==="light"?"light":"dark"}catch(e){document.documentElement.dataset.theme="dark"}`;
