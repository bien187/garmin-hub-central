import type { NextConfig } from "next";
import { createRequire } from "node:module";
import path from "node:path";

// Athletenauswahl: deterministisch aus config/athlete.lock bzw. ATHLETE_ID.
// `@athlet/aktiv` zeigt auf GENAU EINE Konfiguration — nur sie landet im Bundle.
const { loeseAthletAuf, konfigPfad } = createRequire(import.meta.url)("./config/athletes/aufloesen.cjs");
const ATHLET_ID: string = loeseAthletAuf(__dirname);
const ATHLET_DATEI: string = konfigPfad(__dirname, ATHLET_ID);

/**
 * Statische Sicherheits-Header für alle Routen. Die Content-Security-Policy
 * wird NICHT hier gesetzt, sondern per-Request mit Nonce in middleware.ts
 * (nonce-basiertes script-src ist ohne 'unsafe-inline' nur dynamisch möglich).
 */
const sicherheitsHeader = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    // Kamera/Mikro aus; Geolocation nur same-origin (Ortungs-Button der Karte)
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(self), interest-cohort=()",
  },
  // Single-User-Trainings-App: nicht indexieren lassen
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
];

const nextConfig: NextConfig = {
  turbopack: {
    resolveAlias: { "@athlet/aktiv": "./" + path.relative(__dirname, ATHLET_DATEI) },
  },
  webpack(config) {
    config.resolve.alias = { ...config.resolve.alias, "@athlet/aktiv": ATHLET_DATEI };
    return config;
  },
  env: { ATHLETE_ID: ATHLET_ID },
  // Keine Source-Maps im öffentlichen Prod-Bundle
  productionBrowserSourceMaps: false,
  async headers() {
    return [{ source: "/:path*", headers: sicherheitsHeader }];
  },
};

export default nextConfig;
