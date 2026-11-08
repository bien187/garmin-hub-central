/**
 * Registry ALLER Athletenkonfigurationen — nur für Werkzeuge, Tests und den
 * Deploy-Guard. App-Code importiert NIE diese Datei, sondern ausschliesslich
 * `@athlet/aktiv` (siehe `config/athlet.ts`), damit im Bundle einer Instanz
 * nur die eigene Konfiguration landet.
 */
import me from "./me.ts";
import joel from "./joel.ts";
import jere from "./jere.ts";
import { ATHLETEN_IDS, type AthletId, type AthletenKonfiguration } from "./schema.ts";

export const ATHLETEN: Readonly<Record<AthletId, Readonly<AthletenKonfiguration>>> = Object.freeze({ me, joel, jere });

export function istAthletId(x: unknown): x is AthletId {
  return typeof x === "string" && (ATHLETEN_IDS as readonly string[]).includes(x);
}

export { ATHLETEN_IDS };
export type { AthletId, AthletenKonfiguration };
