/**
 * Rennrad-Gewohnheit aus vergangenen Garmin-Fahrten — reine Funktionen.
 *
 * Jere fährt Rennrad. Statt diese Fahrten zu ignorieren (oder mit Läufen zu
 * überplanen), erkennt die App, an welchen Wochentagen er typischerweise
 * fährt und wie lange, und plant dort eine Rennrad-Einheit mit der
 * durchschnittlichen Dauer ein. Die Fahrt ersetzt im Wochenplan eine lockere
 * Ausdauereinheit (aerobe Grundlage) — sie kommt nicht obendrauf.
 *
 * Erkennungsregel: Fahrten der letzten 12 Wochen (bei zu wenig Daten 26
 * Wochen). Ein Wochentag zählt, wenn dort mind. 2 Fahrten liegen und mind.
 * 25 % der Wochen mit Fahrten eine Fahrt an diesem Tag hatten. Dauer = Mittel
 * der Fahrten dieses Wochentags, auf 5 Min gerundet. Fehlen Daten, gibt es
 * kein Muster (nichts wird erfunden).
 */
import { addTage, montagVon } from "@/lib/format";

/** Garmin-Typen, die als Rennrad zählen (draussen, Strasse/Gravel) */
export const RENNRAD_TYPEN = ["road_biking", "cycling", "gravel_cycling"] as const;

export function istRennrad(typ: string | null | undefined): boolean {
  return (RENNRAD_TYPEN as readonly string[]).includes((typ ?? "").toLowerCase());
}

export interface RennradFahrt {
  datum: string; // ISO, lokales Datum
  dauerS: number;
}

export interface RennradTag {
  /** Wochentag, Mo = 0 … So = 6 */
  wochentag: number;
  anzahl: number;
  /** durchschnittliche Dauer, auf 5 Min gerundet */
  dauerMin: number;
}

export interface RennradMuster {
  tage: RennradTag[];
  /** ausgewertete Fahrten und Zeitraum (für die Anzeige) */
  fahrten: number;
  wochen: number;
}

export const WOCHENTAG_KURZ = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

const wochentagVon = (iso: string) => (new Date(iso + "T12:00:00").getDay() + 6) % 7;

export function erkenneRennradMuster(fahrten: RennradFahrt[], heute: string): RennradMuster | null {
  for (const wochen of [12, 26]) {
    const ab = addTage(montagVon(heute), -7 * wochen);
    const relevant = fahrten.filter((f) => f.datum >= ab && f.datum < heute && f.dauerS >= 15 * 60);
    if (relevant.length < 2) continue;
    const wochenMitFahrt = new Set(relevant.map((f) => montagVon(f.datum))).size;
    const tage: RennradTag[] = [];
    for (let wt = 0; wt < 7; wt++) {
      const amTag = relevant.filter((f) => wochentagVon(f.datum) === wt);
      // pro Woche nur einmal zählen (zwei Fahrten am selben Tag = eine Gewohnheit)
      const wochenAmTag = new Set(amTag.map((f) => montagVon(f.datum))).size;
      if (amTag.length < 2 || wochenAmTag < Math.max(2, Math.ceil(wochenMitFahrt * 0.25))) continue;
      const mittelS = amTag.reduce((s, f) => s + f.dauerS, 0) / amTag.length;
      tage.push({ wochentag: wt, anzahl: amTag.length, dauerMin: Math.max(15, Math.round(mittelS / 300) * 5) });
    }
    if (tage.length > 0) return { tage, fahrten: relevant.length, wochen };
  }
  return null;
}

/** „Di 60′ · Sa 120′" */
export function musterText(m: RennradMuster): string {
  return m.tage.map((t) => `${WOCHENTAG_KURZ[t.wochentag]} ${t.dauerMin}′`).join(" · ");
}

/** Ist `datum` ein Rennrad-Tag laut Muster? → durchschnittliche Dauer, sonst null */
export function rennradDauerAm(m: RennradMuster | null | undefined, datum: string): number | null {
  if (!m) return null;
  const t = m.tage.find((x) => x.wochentag === wochentagVon(datum));
  return t ? t.dauerMin : null;
}
