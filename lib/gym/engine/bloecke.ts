/**
 * Aufeinanderfolgende Garmin-Sätze → Übungsblöcke (eine Übung mit ihren
 * Sätzen). Rein und deterministisch.
 *
 * Garmin erkennt einzelne Sätze derselben Übung oft unterschiedlich
 * (z. B. Satz 1 „BENCH_PRESS", Satz 2 „PUSH_UP"). Deshalb entscheidet nicht
 * der Name allein:
 *  - gleiche Kategorie wie der Block → gleicher Block;
 *  - sonst gleicher Block nur, wenn das Gewicht gleich ist, die Pause kurz
 *    war UND die Erkennungen sich überschneiden (irgendein Kandidat des
 *    Satzes kommt im Block vor) — oder Garmin den Satz gar nicht erkannt hat;
 *  - eine lange Pause (Gerätewechsel) beginnt immer einen neuen Block.
 * Das Matching (Phase 3) kann Blöcke anhand der Vorlage weiter teilen oder
 * zusammenlegen.
 */
import type { GarminKandidat, RohSatz } from "../garmin/parser";

export interface UebungsBlock {
  saetze: RohSatz[];
  /** häufigste Top-Erkennung im Block (bei Gleichstand die erste) */
  erkennung: GarminKandidat | null;
}

/** Ab dieser Pause gilt ein Satz als neue Übung, auch bei gleichem Namen */
export const LANGE_PAUSE_S = 600;
/** Bis zu dieser Pause darf ein abweichend erkannter Satz im Block bleiben */
export const KURZE_PAUSE_S = 240;

const kategorie = (k: GarminKandidat | undefined) => k?.kategorie ?? k?.name ?? null;
const schluesselMenge = (saetze: RohSatz[]) =>
  new Set(saetze.flatMap((s) => s.kandidaten.map((k) => kategorie(k)).filter((x): x is string => x != null)));

function gleichesGewicht(a: number | null, b: number | null): boolean {
  return a != null && b != null && Math.abs(a - b) < 0.01;
}

function gehoertZumBlock(block: RohSatz[], satz: RohSatz): boolean {
  const letzter = block[block.length - 1];
  const pause = satz.pauseDavorS;
  if (pause != null && pause > LANGE_PAUSE_S) return false;
  const katSatz = kategorie(satz.kandidaten[0]);
  const katBlock = kategorie(erkennungVon(block) ?? undefined);
  if (katSatz != null && katSatz === katBlock) return true;
  if (!gleichesGewicht(letzter.gewichtKg, satz.gewichtKg)) return false;
  if (pause != null && pause > KURZE_PAUSE_S) return false;
  // Garmin hat den Satz gar nicht erkannt: gleiches Gewicht + kurze Pause genügt
  if (satz.kandidaten.length === 0) return true;
  const imBlock = schluesselMenge(block);
  const imSatz = schluesselMenge([satz]);
  for (const k of imSatz) if (imBlock.has(k)) return true;
  return false;
}

/** Häufigste Top-Erkennung (Kategorie) der Sätze; Gleichstand → zuerst gesehene */
export function erkennungVon(saetze: RohSatz[]): GarminKandidat | null {
  const zaehler = new Map<string, { n: number; k: GarminKandidat }>();
  for (const s of saetze) {
    const top = s.kandidaten[0];
    const kat = kategorie(top);
    if (!top || kat == null) continue;
    const e = zaehler.get(kat);
    if (e) e.n++;
    else zaehler.set(kat, { n: 1, k: top });
  }
  let beste: { n: number; k: GarminKandidat } | null = null;
  for (const e of zaehler.values()) if (!beste || e.n > beste.n) beste = e;
  return beste?.k ?? null;
}

export function bildeBloecke(saetze: RohSatz[]): UebungsBlock[] {
  const bloecke: RohSatz[][] = [];
  for (const s of saetze) {
    const aktuell = bloecke[bloecke.length - 1];
    if (aktuell && gehoertZumBlock(aktuell, s)) aktuell.push(s);
    else bloecke.push([s]);
  }
  return bloecke.map((b) => ({ saetze: b, erkennung: erkennungVon(b) }));
}
