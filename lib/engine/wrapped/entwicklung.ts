/**
 * Garmin Wrapped — Kapitel „Deine Entwicklung". Rein.
 *
 * Nutzt ausschliesslich bestehende Berechnungen:
 *  - VO₂max: der Wert der Uhr je Aktivität (activities.vo2max_wert).
 *  - Aerobic Performance: normierte Punkte aus `berechneAerobeLeistung`
 *    (aerob-service) und deren rollierender 28-Tage-Trend
 *    (`rollierenderTrend`) — keine eigene Pace-Rechnung.
 *  - Fitness: CTL/ACWR aus computed_daily (compute.ts, `berechneFitnessSerie`),
 *    Einstufung über `acwrZone`.
 * Eine Entwicklung braucht mindestens 8 Wochen zwischen erstem und letztem
 * Wert, sonst bleibt sie null.
 */
import { acwrZone } from "@/lib/engine/fitness";
import { rollierenderTrend, type AerobPunkt } from "@/lib/engine/aerobe-leistung";
import { tageDiff } from "@/lib/format";
import { jahresGrenzen } from "./jahr";
import type { Entwicklung, MonatsPunkt, WrappedAktivitaet } from "./typen";

export const MIN_ENTWICKLUNG_TAGE = 56;

const r1 = (n: number) => Math.round(n * 10) / 10;
const monatVon = (datum: string) => Number(datum.slice(5, 7));
const leereMonate = (): MonatsPunkt[] => Array.from({ length: 12 }, (_, i) => ({ monat: i + 1, wert: null }));

/** VO₂max: höchster Wert je Monat; Lauf bevorzugt, sonst Velo */
export function vo2maxEntwicklung(akts: readonly WrappedAktivitaet[]): Entwicklung["vo2max"] {
  for (const sport of ["lauf", "velo"] as const) {
    const werte = akts
      .filter((a) => a.vo2max != null && (sport === "lauf" ? a.sport === "lauf" || a.sport === "trail" : a.sport === "velo"))
      .sort((a, b) => a.startMs - b.startMs);
    if (werte.length < 2) continue;
    const erste = werte[0];
    const letzte = werte[werte.length - 1];
    if (tageDiff(erste.datum, letzte.datum) < MIN_ENTWICKLUNG_TAGE) continue;
    const monate = leereMonate();
    for (const a of werte) {
      const m = monate[monatVon(a.datum) - 1];
      m.wert = Math.max(m.wert ?? 0, a.vo2max as number);
    }
    // Start/Ende: Monatshöchstwert des ersten bzw. letzten Monats mit Wert
    const mitWert = monate.filter((m) => m.wert != null);
    const start = mitWert[0].wert as number;
    const ende = mitWert[mitWert.length - 1].wert as number;
    return { sport, start, ende, delta: r1(ende - start), startDatum: erste.datum, endeDatum: letzte.datum, monate };
  }
  return null;
}

/** Aerobic Performance: erster und letzter belastbarer Trendwert des Jahres */
export function aerobEntwicklung(
  aerob: { refHr: number; punkte: readonly AerobPunkt[] } | null,
  jahr: number,
  bis: string
): Entwicklung["aerob"] {
  if (!aerob) return null;
  const { von } = jahresGrenzen(jahr);
  const punkte = aerob.punkte.filter((p) => p.datum >= von && p.datum <= bis);
  if (punkte.length < 4) return null;
  const trend = rollierenderTrend(punkte, von, bis).filter(
    (t) => t.paceSKm != null && (t.status === "gemessen" || t.status === "fortgeschrieben")
  );
  if (trend.length < 2) return null;
  const start = trend[0];
  const ende = trend[trend.length - 1];
  if (tageDiff(start.datum, ende.datum) < MIN_ENTWICKLUNG_TAGE) return null;
  const monate = leereMonate();
  for (const t of trend) monate[monatVon(t.datum) - 1].wert = t.paceSKm; // letzter Wert des Monats
  const s = start.paceSKm as number;
  const e = ende.paceSKm as number;
  return {
    refHr: aerob.refHr,
    startPaceSKm: s,
    endePaceSKm: e,
    verbesserungSKm: r1(s - e),
    prozent: r1(((s - e) / s) * 100),
    startDatum: start.datum,
    endeDatum: ende.datum,
    monate,
  };
}

/** Fitness (CTL) und ACWR aus den materialisierten Tageswerten */
export function fitnessEntwicklung(
  tage: readonly { datum: string; ctl: number; acwr: number | null }[],
  jahr: number,
  bis: string
): Entwicklung["fitness"] {
  const { von } = jahresGrenzen(jahr);
  const imJahr = tage.filter((t) => t.datum >= von && t.datum <= bis).sort((a, b) => (a.datum < b.datum ? -1 : 1));
  if (imJahr.length < MIN_ENTWICKLUNG_TAGE) return null;
  if (!imJahr.some((t) => t.ctl > 0)) return null;
  let max = imJahr[0];
  for (const t of imJahr) if (t.ctl > max.ctl) max = t;
  const monate = leereMonate();
  for (const t of imJahr) monate[monatVon(t.datum) - 1].wert = r1(t.ctl);
  const mitAcwr = imJahr.filter((t) => t.acwr != null);
  return {
    ctlStart: r1(imJahr[0].ctl),
    ctlEnde: r1(imJahr[imJahr.length - 1].ctl),
    ctlMax: r1(max.ctl),
    ctlMaxDatum: max.datum,
    monate,
    tageSweetSpot: mitAcwr.length ? mitAcwr.filter((t) => acwrZone(t.acwr) === "sweetspot").length : null,
    tageMitAcwr: mitAcwr.length,
  };
}
