/**
 * Standard, ob eine Einheit an Garmin geht — explizit über den Typ, NICHT
 * über Namens-Matching. Jere-Edition: Bodyweight-Einheiten (kraft,
 * liegestuetze, rumpf) sind strukturiert und gehen standardmässig mit;
 * ausgeschlossen bleiben GtG, Ruhe, Probe-EP-Tests, Klimmzüge und EP.
 * Pro Einheit in der UI überschreibbar — ausser `ep`: EP-Tage gehen nie an
 * die Uhr (auch serverseitig in Push-/PATCH-Route abgesichert).
 */
export function standardSyncToGarmin(typ: string): boolean {
  return !["klimmzuege", "gtg", "ruhe", "probe_ep", "ep"].includes(typ);
}

/** EP-Einträge sind fix: nicht an Garmin, nicht löschbar, nicht umtypisierbar */
export function istFixerEpEintrag(e: { typ: string }): boolean {
  return e.typ === "ep";
}
