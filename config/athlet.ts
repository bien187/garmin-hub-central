/**
 * Die Konfiguration des Athleten, für den diese Instanz gebaut wurde.
 * Client- und server-sicher (keine Secrets). Einziger Einstiegspunkt für
 * App-Code: `import { athlet } from "@/config/athlet"`.
 */
import athlet from "@athlet/aktiv";

export { athlet };
export type { AthletenKonfiguration, AthletId } from "./athletes/schema";

/** Kurzform für Feature-Schalter */
export function feature(name: keyof typeof athlet.features): boolean {
  return athlet.features[name];
}
