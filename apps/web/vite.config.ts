import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { SITE_NAME } from "./src/config.ts";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // src/lib/pwa.ts registers the service worker and decides when to reload.
      injectRegister: false,
      registerType: "autoUpdate",
      manifest: {
        id: "/",
        name: SITE_NAME,
        short_name: SITE_NAME,
        lang: "pt-BR",
        start_url: "/",
        display: "standalone",
        background_color: "#0a0a0a",
        theme_color: "#0a0a0a",
        categories: ["food"],
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Only the site itself. Recipes are saved by src/api/saved-copy.ts.
        globPatterns: ["**/*.{js,css,html,svg,png}", "**/*-latin-*.woff2"],
        navigateFallbackDenylist: [/^\/api(\/|$)/],
        clientsClaim: true,
        skipWaiting: true,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  // One bundle on purpose: the service worker saves all of it on the first visit anyway.
  build: { chunkSizeWarningLimit: 700 },
  server: { proxy: { "/api": "http://localhost:8787" } },
});
