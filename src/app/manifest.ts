import type { MetadataRoute } from "next";
import { APP } from "@/config/app";

/**
 * Web App Manifest — servido em /manifest.webmanifest e usado pelo PWA e pela TWA.
 * As URLs são relativas à origem que serve o manifest: em produção `id`, `scope` e
 * `start_url` resolvem para https://ronee.com.br/… (APP.url). Mantê-las relativas
 * permite testar o PWA em desenvolvimento sem gerar outra identidade de app.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: APP.name,
    short_name: APP.shortName,
    description: APP.description,
    lang: "pt-BR",
    dir: "ltr",
    start_url: "/dashboard?source=pwa",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "any",
    background_color: APP.backgroundColor,
    theme_color: APP.themeColor,
    categories: ["productivity", "lifestyle", "health", "finance"],
    prefer_related_applications: false,
    related_applications: [
      {
        platform: "play",
        id: APP.androidPackage,
        url: `https://play.google.com/store/apps/details?id=${APP.androidPackage}`,
      },
    ],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      {
        name: "Dashboard",
        short_name: "Dashboard",
        url: "/dashboard?source=shortcut",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
