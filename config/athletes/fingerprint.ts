/**
 * Nicht umkehrbare Fingerprints für Datenbank und Garmin-Konto.
 *
 * Damit kann der Deploy-Guard prüfen, dass eine Instanz mit IHRER Datenbank
 * und IHREM Garmin-Konto verbunden ist (und mit keiner fremden), ohne dass
 * Zugangsdaten im Repository stehen. 16 Hex-Zeichen eines SHA-256.
 */
import { createHash } from "node:crypto";

const sha16 = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);

/**
 * Datenbank: Host (Neon-Pooler auf den direkten Endpoint normalisiert),
 * Datenbankname und Benutzer. Der Benutzer gehört dazu, weil Supabase-Pooler
 * sich einen Host teilen und erst `postgres.<projekt>` die DB eindeutig macht.
 */
export function datenbankFingerprint(url: string): string {
  const u = new URL(url);
  const host = u.hostname.toLowerCase().replace("-pooler.", ".");
  const name = u.pathname.replace(/^\//, "") || "postgres";
  const benutzer = decodeURIComponent(u.username).toLowerCase();
  return sha16(`${host}/${name}/${benutzer}`);
}

export function garminFingerprint(email: string): string {
  return sha16(email.trim().toLowerCase());
}
