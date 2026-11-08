/**
 * Fixer EP-Termin — client-sicher, nur reine Datumshilfen als Import.
 *
 * Jere-Edition: Eignungsprüfung am Do 14.01.2027 (Tag 1) und Fr 15.01.2027
 * (Tag 2), die RS beginnt unmittelbar danach.
 *
 * Das Datum ist bewusst NICHT im Profil editierbar: Phasen, Taper-Plan,
 * Countdown und EP-Einträge im Plan hängen daran. Alle Taper-Stichtage
 * werden RELATIV zum EP-Datum abgeleitet (gleicher Abstand wie im
 * Original-Taper), damit ein geänderter Termin nur hier angepasst werden muss.
 */
import { addTage } from "@/lib/format";

/** Tag 1 der zweitägigen Eignungsprüfung (Do 14.01.2027) */
export const EP_DATUM = "2027-01-14";

/** Tag 2 der EP (Fr 15.01.2027) */
export const EP_TAG_2 = "2027-01-15";

/**
 * Montag, ab dem Jeres EP-Vorbereitung läuft (Anker für Phasen und den
 * Entlastungsrhythmus). Tage davor gelten als Phase 1.
 */
export const PLAN_START = "2026-11-09";

/** Erster Taper-Tag (EP − 13 Tage = Fr 01.01.2027); Phase „Spezifisch" endet am Vortag */
export const TAPER_START = addTage(EP_DATUM, -13);

/** Letzte Intensitätseinheit (EP − 11 = So 03.01.2027) */
export const LETZTE_INTENSITAET = addTage(EP_DATUM, -11);
/** Letzte kräftigende Beineinheit (EP − 9 = Di 05.01.2027) */
export const LETZTE_BEINEINHEIT = addTage(EP_DATUM, -9);
/** Letzter kurzer Lauf im Zieltempo (EP − 8 = Mi 06.01.2027) */
export const LETZTER_ZIELTEMPO_LAUF = addTage(EP_DATUM, -8);
/** Einziger leichter Rumpftag der letzten Woche (EP − 6 = Fr 08.01.2027) */
export const LETZTER_RUMPF_TAG = addTage(EP_DATUM, -6);
/** Spazieren + Mobilität (EP − 2 = Di 12.01.2027) */
export const SPAZIER_TAG = addTage(EP_DATUM, -2);

/**
 * Letzter Tag der Regenerationsvorgabe nach der EP (So 17.01.2027). Die RS
 * beginnt unmittelbar danach — die App plant darüber hinaus nichts.
 */
export const REGENERATION_BIS = addTage(EP_TAG_2, 2);

export function istEpTag(datum: string): boolean {
  return datum === EP_DATUM || datum === EP_TAG_2;
}
