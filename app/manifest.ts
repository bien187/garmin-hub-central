import type { MetadataRoute } from "next";
import { athlet } from "@/config/athlet";

/** PWA-Manifest — Beschreibung aus der Athletenkonfiguration, sonst für alle gleich */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Garmin Hub",
    short_name: "Garmin Hub",
    description: athlet.design.beschreibung,
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#151b26",
    theme_color: "#151b26",
    lang: "de-CH",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
