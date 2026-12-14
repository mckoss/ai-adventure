import { artBacklog } from './scripts/art-backlog.ts';
import { artHistory } from './scripts/art-history.ts';
import { defineConfig } from "vitest/config";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { VitePWA } from "vite-plugin-pwa";
import { readFileSync } from "node:fs";
const { version } = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
);
export default defineConfig({
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/API-TOKEN'] },
  },
  base: "/ai-adventure/",
  build: { rollupOptions: { input: { game: 'index.html', history: 'history.html', changelog: 'changelog.html' } } },
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [
    svelte(),
    artHistory(),
    artHistory(true),
    artBacklog(),
    artBacklog(true),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon-192.png", "icon-512.png"],
      manifest: {
        name: "Classic Adventure (Colossal Cave - 1977)",
        short_name: "Classic Adventure",
        description:
          "Explore the original Colossal Cave in a classic text adventure.",
        theme_color: "#101b1a",
        background_color: "#101b1a",
        display: "standalone",
        start_url: "/ai-adventure/",
        scope: "/ai-adventure/",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          {
            src: "icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,webp,webmanifest}"],
        navigateFallback: "index.html",
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    include: ["tests/**/*.test.ts"],
    coverage: { provider: "v8", include: ["src/engine*.ts", "src/data.ts", "src/parse-data.ts"] },
  },
});
