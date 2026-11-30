import { BODYWEIGHT, GENERATOR } from "@/lib/engine/variante";

/**
 * Standard, ob eine Einheit an Garmin geht — explizit über den Typ, NICHT
 * über Namens-Matching. Gym-Varianten: Gym-/nicht-pushbare Einheiten
 * (kraft, klimmzuege, liegestuetze, gtg, ruhe, probe_ep) bleiben aus.
 * Bodyweight: Einheiten (kraft, liegestuetze, rumpf) sind strukturiert und
 * gehen standardmässig mit; ausgeschlossen bleiben GtG, Ruhe, Probe-EP-Tests,
 * Klimmzüge und EP.
 * Pro Einheit in der UI überschreibbar — ausser `ep`: EP-Tage gehen nie an
 * die Uhr (auch serverseitig in Push-/PATCH-Route abgesichert).
 */
export function standardSyncToGarmin(typ: string): boolean {
  const aus =
    GENERATOR === "rs-gym"
      ? // Joël (RS-Trainingssystem): Gym, Mobility, Ergometer und Wandern bleiben aus
        ["kraft_gym", "kraft_core", "beine", "mobility", "ruhe", "alternativ", "ausdauer_ga", "wandern", "ep"]
      : BODYWEIGHT
        ? ["klimmzuege", "gtg", "ruhe", "probe_ep", "ep"]
        : ["kraft", "klimmzuege", "gtg", "ruhe", "probe_ep", "liegestuetze", "ep"];
  return !aus.includes(typ);
}

/** EP-Einträge sind fix: nicht an Garmin, nicht löschbar, nicht umtypisierbar */
export function istFixerEpEintrag(e: { typ: string }): boolean {
  return e.typ === "ep";
}
