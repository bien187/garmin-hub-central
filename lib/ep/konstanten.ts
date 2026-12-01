/**
 * Zieltermin und Taper-Stichtage — client-sicher, aus der Athletenkonfiguration.
 *
 * Das Datum ist bewusst NICHT im Profil editierbar: Phasen, Taper-Plan,
 * Countdown und EP-Einträge im Plan hängen daran. Ändern nur in
 * `config/athletes/<id>.ts` (ziel.datum). Alle Taper-Stichtage werden
 * RELATIV zum EP-Datum abgeleitet (gleiche Abstände für alle Athleten).
 *
 * Für ein RS-Ziel (ohne zweiten Prüfungstag) ist EP_TAG_2 = EP_DATUM.
 * Ziele ohne Termin (fitness, Ben) nutzen weder EP-Modul noch Zielplan; damit
 * die Konstanten trotzdem definiert sind, steht dort der Programmstart.
 */
import { addTage } from "@/lib/format";
import { athlet } from "@/config/athlet";

/** Tag 1 der Prüfung bzw. Zieltermin */
export const EP_DATUM: string = athlet.ziel.datum ?? athlet.ziel.vorbereitungAb;

/** Tag 2 der EP (bei Zielen ohne zweiten Tag = Tag 1) */
export const EP_TAG_2: string = athlet.ziel.datumTag2 ?? EP_DATUM;

/** Montag, ab dem die Vorbereitung läuft (Anker für Phasen und Entlastungsrhythmus) */
export const PLAN_START = athlet.ziel.vorbereitungAb;

/** Erster Taper-Tag (EP − 13 Tage); Phase „Spezifisch" endet am Vortag */
export const TAPER_START = addTage(EP_DATUM, -13);

/** Letzte Intensitätseinheit (EP − 11) */
export const LETZTE_INTENSITAET = addTage(EP_DATUM, -11);
/** Letzte (schwere) Beineinheit (EP − 9) */
export const LETZTE_BEINEINHEIT = addTage(EP_DATUM, -9);
/** Letzter kurzer Lauf im Zieltempo (EP − 8) */
export const LETZTER_ZIELTEMPO_LAUF = addTage(EP_DATUM, -8);
/** Einziger leichter Rumpftag der letzten Woche (EP − 6) */
export const LETZTER_RUMPF_TAG = addTage(EP_DATUM, -6);
/** Spazieren + Mobilität (EP − 2) */
export const SPAZIER_TAG = addTage(EP_DATUM, -2);

/** Letzter Tag der Regenerationsvorgabe nach der EP */
export const REGENERATION_BIS = addTage(EP_TAG_2, athlet.ziel.regenerationTage);

export function istEpTag(datum: string): boolean {
  // Nur Ziele mit Prüfung haben EP-Tage im Plan
  if (!athlet.features.epModul) return false;
  return datum === EP_DATUM || datum === EP_TAG_2;
}
