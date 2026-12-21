import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { THEME_SCRIPT } from "./src/ui/theme-script.js";

const root = path.dirname(fileURLToPath(import.meta.url));

/** Puts the theme no-flash script at the top of <head> (dev and build) so a saved light theme never flashes dark. */
const themeScript = () => ({
  name: "imaxx-theme-script",
  transformIndexHtml: () => [{ tag: "script", children: THEME_SCRIPT, injectTo: "head-prepend" }],
});

export default defineConfig({
  plugins: [react(), tailwindcss(), themeScript()],
  resolve: { alias: { "@": path.join(root, "src") } },
  server: { port: 3001, strictPort: true, host: true },
  preview: { port: 3001, strictPort: true, host: true },
  build: { outDir: "dist", chunkSizeWarningLimit: 900 },
});
