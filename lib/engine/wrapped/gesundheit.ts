/**
 * Garmin Wrapped — privates Kapitel „Gesundheit & Erholung". Rein.
 *
 * Nur Mittelwerte, Höchst-/Tiefstwerte und Verläufe der Garmin-Werte —
 * keine Diagnose, keine Bewertung der Gesundheit. Jede Kennzahl braucht
 * mindestens 14 Tage (bzw. Nächte) mit echten Werten, sonst bleibt sie null.
 * Dieses Paket verlässt die eigene Instanz nie (kein Export, kein Vergleich,
 * kein Teilbild).
 */
import { pearson } from "@/lib/engine/correlations";
import { montagVon } from "@/lib/format";
import { liegtImJahr } from "./jahr";
import type { MonatsPunkt, RohGesundheitsTag, RohNacht, WrappedAktivitaet, WrappedGesundheit } from "./typen";

export const MIN_TAGE = 14;
/** Zusammenhang nur bei ausreichend Wochen und deutlicher Korrelation (wie die Insights) */
export const ZUSAMMENHANG = { minWochen: 15, minR: 0.3 } as const;

const r1 = (n: number) => Math.round(n * 10) / 10;
const mittel = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

type Feld = "ruhepuls" | "hrv" | "stress" | "bodyBatteryMax" | "readiness" | "schritte";

function werte(tage: readonly RohGesundheitsTag[], feld: Feld, min: number, max: number) {
  return tage
    .map((t) => ({ datum: t.datum, wert: t[feld] }))
    .filter((x): x is { datum: string; wert: number } => x.wert != null && Number.isFinite(x.wert) && x.wert >= min && x.wert <= max)
    .sort((a, b) => (a.datum < b.datum ? -1 : 1));
}

function monatsMittel(reihe: { datum: string; wert: number }[]): MonatsPunkt[] {
  return Array.from({ length: 12 }, (_, i) => {
    const m = reihe.filter((x) => Number(x.datum.slice(5, 7)) === i + 1).map((x) => x.wert);
    const w = mittel(m);
    return { monat: i + 1, wert: m.length >= 5 && w != null ? r1(w) : null };
  });
}

export function berechneGesundheit(
  tageRoh: readonly RohGesundheitsTag[],
  naechteRoh: readonly RohNacht[],
  akts: readonly WrappedAktivitaet[],
  jahr: number,
  bis: string
): WrappedGesundheit {
  const tage = tageRoh.filter((t) => liegtImJahr(t.datum, jahr) && t.datum <= bis);
  // Schlaf: sleep_nights (Aufwachdatum); fehlt eine Nacht dort, zählt der Tageswert
  const naechte = new Map<string, { dauerS: number | null; score: number | null }>();
  for (const t of tage) naechte.set(t.datum, { dauerS: t.schlafDauerS, score: t.schlafScore });
  for (const n of naechteRoh) {
    if (!liegtImJahr(n.datum, jahr) || n.datum > bis) continue;
    const alt = naechte.get(n.datum);
    naechte.set(n.datum, { dauerS: n.dauerS ?? alt?.dauerS ?? null, score: n.score ?? alt?.score ?? null });
  }
  const dauern = [...naechte.values()].map((n) => n.dauerS).filter((d): d is number => d != null && d >= 2 * 3600 && d <= 16 * 3600);
  const scores = [...naechte.entries()]
    .map(([datum, n]) => ({ datum, wert: n.score }))
    .filter((x): x is { datum: string; wert: number } => x.wert != null && x.wert > 0 && x.wert <= 100)
    .sort((a, b) => (a.datum < b.datum ? -1 : 1));
  let besteNacht: { datum: string; score: number } | null = null;
  for (const s of scores) if (!besteNacht || s.wert > besteNacht.score) besteNacht = { datum: s.datum, score: s.wert };

  const rhr = werte(tage, "ruhepuls", 25, 120);
  const hrv = werte(tage, "hrv", 5, 250);
  const stress = werte(tage, "stress", 0, 100);
  const bb = werte(tage, "bodyBatteryMax", 0, 100);
  const ready = werte(tage, "readiness", 0, 100);
  const schritte = werte(tage, "schritte", 1, 150_000);

  let tiefster: { datum: string; wert: number } | null = null;
  for (const x of rhr) if (!tiefster || x.wert < tiefster.wert) tiefster = x;

  let ruhigster: MonatsPunkt | null = null;
  for (const m of monatsMittel(stress)) if (m.wert != null && (!ruhigster || m.wert < (ruhigster.wert as number))) ruhigster = m;

  let besterTag: { datum: string; wert: number } | null = null;
  for (const x of schritte) if (!besterTag || x.wert > besterTag.wert) besterTag = x;

  return {
    schlaf:
      dauern.length >= MIN_TAGE
        ? {
            naechte: dauern.length,
            mittelDauerS: Math.round(mittel(dauern) as number),
            mittelScore: scores.length >= MIN_TAGE ? r1(mittel(scores.map((s) => s.wert)) as number) : null,
            besteNacht: scores.length >= MIN_TAGE ? besteNacht : null,
          }
        : null,
    ruhepuls:
      rhr.length >= MIN_TAGE && tiefster
        ? {
            mittel: r1(mittel(rhr.map((x) => x.wert)) as number),
            tiefster,
            anfang: rhr.length >= 60 ? r1(mittel(rhr.slice(0, 30).map((x) => x.wert)) as number) : null,
            ende: rhr.length >= 60 ? r1(mittel(rhr.slice(-30).map((x) => x.wert)) as number) : null,
            monate: monatsMittel(rhr),
          }
        : null,
    hrv: hrv.length >= MIN_TAGE ? { mittel: r1(mittel(hrv.map((x) => x.wert)) as number), monate: monatsMittel(hrv) } : null,
    bodyBattery:
      bb.length >= MIN_TAGE
        ? { mittelMax: r1(mittel(bb.map((x) => x.wert)) as number), tageVoll: bb.filter((x) => x.wert >= 95).length, tage: bb.length }
        : null,
    stress: stress.length >= MIN_TAGE ? { mittel: r1(mittel(stress.map((x) => x.wert)) as number), ruhigsterMonat: ruhigster?.monat ?? null } : null,
    // „Hoch" ab 75 wie readinessStufe (Garmin-Bereiche)
    readiness:
      ready.length >= MIN_TAGE
        ? { mittel: r1(mittel(ready.map((x) => x.wert)) as number), tageHoch: ready.filter((x) => x.wert >= 75).length, tage: ready.length }
        : null,
    schritte:
      schritte.length >= MIN_TAGE && besterTag
        ? {
            summe: Math.round(schritte.reduce((s, x) => s + x.wert, 0)),
            mittelProTag: Math.round(mittel(schritte.map((x) => x.wert)) as number),
            besterTag,
          }
        : null,
    zusammenhang: zusammenhang(akts, scores, hrv, rhr),
  };
}

/**
 * Trainingsstunden je Woche gegen das Wochenmittel eines Erholungswerts.
 * Gemeldet wird der stärkste Zusammenhang mit |r| ≥ 0.3 über ≥ 15 Wochen —
 * eine Korrelation, keine Ursache.
 */
function zusammenhang(
  akts: readonly WrappedAktivitaet[],
  schlaf: { datum: string; wert: number }[],
  hrv: { datum: string; wert: number }[],
  rhr: { datum: string; wert: number }[]
): WrappedGesundheit["zusammenhang"] {
  const stunden = new Map<string, number>();
  for (const a of akts) stunden.set(montagVon(a.datum), (stunden.get(montagVon(a.datum)) ?? 0) + a.dauerS / 3600);
  const wochenMittel = (reihe: { datum: string; wert: number }[]) => {
    const m = new Map<string, number[]>();
    for (const x of reihe) m.set(montagVon(x.datum), [...(m.get(montagVon(x.datum)) ?? []), x.wert]);
    return new Map([...m.entries()].filter(([, v]) => v.length >= 4).map(([k, v]) => [k, mittel(v) as number]));
  };
  let bester: WrappedGesundheit["zusammenhang"] = null;
  for (const [metrik, reihe] of [
    ["schlafScore", schlaf],
    ["hrv", hrv],
    ["ruhepuls", rhr],
  ] as const) {
    const wm = wochenMittel(reihe);
    const paare = [...wm.entries()].map(([w, y]) => ({ x: stunden.get(w) ?? 0, y }));
    const k = pearson(paare);
    if (!k || k.n < ZUSAMMENHANG.minWochen || Math.abs(k.r) < ZUSAMMENHANG.minR) continue;
    if (!bester || Math.abs(k.r) > Math.abs(bester.r)) bester = { metrik, r: Math.round(k.r * 100) / 100, n: k.n };
  }
  return bester;
}
