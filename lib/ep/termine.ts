/**
 * Feste Prüfungstermine. Das Datum steht hier zentral, damit es sich an
 * einer Stelle ändern lässt; der Trainingsplan und der Taper rechnen von
 * diesem Datum rückwärts.
 */

export const EP_PRUEFUNG = {
  datum: "2026-11-18",
  titel: "EP (Prüfung)",
  typ: "ep_pruefung" as const,
};

export type EpPruefungTyp = typeof EP_PRUEFUNG.typ;

export function istEpPruefung(typ: string | null | undefined): boolean {
  return typ === EP_PRUEFUNG.typ;
}
