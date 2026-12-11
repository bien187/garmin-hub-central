/**
 * Garmin Wrapped — Kapitel „Dein Jahr in Zahlen", „Deine Sportarten" und
 * „Deine Konstanz". Rein; Eingabe sind bereinigte Aktivitäten EINES Jahres.
 *
 * Konstanz-Regeln:
 *  - Hauptwert ist die Wochenserie: aufeinanderfolgende Kalenderwochen
 *    (Mo–So) mit mindestens einer Aktivität. Ruhetage innerhalb einer Woche
 *    brechen nichts — Erholung ist Teil des Trainings.
 *  - Die Tagesserie (aufeinanderfolgende Tage mit Training) ist nur ein
 *    Zusatzwert, nie eine Wertung.
 *  - Regelmässigkeit = aktive Wochen / angebrochene Wochen im Zeitraum.
 */
import { addTage, montagVon, tageDiff } from "@/lib/format";
import { jahresEnde, jahresGrenzen, wochentag } from "./jahr";
import {
  type Jahreszahlen,
  type Konstanz,
  type MonatsWert,
  type SportWert,
  type WochentagWert,
  type WrappedAktivitaet,
} from "./typen";

const summe = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

/** Index des grössten Werts (bei Gleichstand der erste), null wenn alle 0 */
function argMax<T>(xs: readonly T[], wert: (x: T) => number): number | null {
  let best: number | null = null;
  xs.forEach((x, i) => {
    const w = wert(x);
    if (w > 0 && (best == null || w > wert(xs[best]))) best = i;
  });
  return best;
}

/** Montage aller angebrochenen Wochen vom 1. Januar bis `bis` */
export function wochenImZeitraum(jahr: number, bis: string): string[] {
  const { von } = jahresGrenzen(jahr);
  const wochen: string[] = [];
  for (let m = montagVon(von); m <= bis; m = addTage(m, 7)) wochen.push(m);
  return wochen;
}

export function berechneJahreszahlen(akts: readonly WrappedAktivitaet[], jahr: number, heute: string): Jahreszahlen {
  const bis = jahresEnde(jahr, heute);
  const { von } = jahresGrenzen(jahr);
  const tageImZeitraum = Math.max(1, tageDiff(von, bis) + 1);
  const wochen = wochenImZeitraum(jahr, bis);

  const mitDistanz = akts.filter((a) => a.distanzM != null);
  const mitHoehe = akts.filter((a) => a.hmAuf != null);
  const dauerS = summe(akts.map((a) => a.dauerS));

  const monate: MonatsWert[] = Array.from({ length: 12 }, (_, i) => ({
    monat: i + 1,
    aktivitaeten: 0,
    dauerS: 0,
    distanzM: 0,
    zukunft: `${jahr}-${String(i + 1).padStart(2, "0")}-01` > bis,
  }));
  const wochentage: WochentagWert[] = Array.from({ length: 7 }, (_, tag) => ({ tag, aktivitaeten: 0, dauerS: 0 }));
  const proTag = new Map<string, { dauerS: number; aktivitaeten: number }>();
  const aktiveWochen = new Set<string>();

  for (const a of akts) {
    const m = monate[Number(a.datum.slice(5, 7)) - 1];
    m.aktivitaeten++;
    m.dauerS += a.dauerS;
    m.distanzM += a.distanzM ?? 0;
    const w = wochentage[wochentag(a.datum)];
    w.aktivitaeten++;
    w.dauerS += a.dauerS;
    const t = proTag.get(a.datum) ?? { dauerS: 0, aktivitaeten: 0 };
    t.dauerS += a.dauerS;
    t.aktivitaeten++;
    proTag.set(a.datum, t);
    aktiveWochen.add(montagVon(a.datum));
  }

  let laengsterTag: Jahreszahlen["laengsterTag"] = null;
  for (const [datum, t] of [...proTag.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (!laengsterTag || t.dauerS > laengsterTag.dauerS) laengsterTag = { datum, ...t };
  }

  return {
    aktivitaeten: akts.length,
    dauerS,
    distanzM: mitDistanz.length ? summe(mitDistanz.map((a) => a.distanzM ?? 0)) : null,
    hoehenmeter: mitHoehe.length ? Math.round(summe(mitHoehe.map((a) => a.hmAuf ?? 0))) : null,
    aktiveTage: proTag.size,
    aktiveWochen: aktiveWochen.size,
    tageImZeitraum,
    wochenImZeitraum: wochen.length,
    dauerProWocheS: dauerS / (tageImZeitraum / 7),
    monate,
    // Aktivster Monat/Wochentag nach Trainingszeit
    aktivsterMonat: (() => {
      const i = argMax(monate, (m) => m.dauerS);
      return i == null ? null : monate[i].monat;
    })(),
    wochentage,
    aktivsterWochentag: argMax(wochentage, (w) => w.dauerS),
    laengsterTag,
  };
}

/** Sportarten nach Trainingszeit (absteigend), mit Anteilen */
export function berechneSportarten(akts: readonly WrappedAktivitaet[]): SportWert[] {
  const nach = new Map<string, WrappedAktivitaet[]>();
  for (const a of akts) nach.set(a.sport, [...(nach.get(a.sport) ?? []), a]);
  const gesamtDauer = summe(akts.map((a) => a.dauerS)) || 1;
  const gesamtAnzahl = akts.length || 1;
  const werte: SportWert[] = [...nach.values()].map((liste) => {
    const dist = liste.filter((a) => a.distanzM != null);
    const hm = liste.filter((a) => a.hmAuf != null);
    const dauer = summe(liste.map((a) => a.dauerS));
    return {
      sport: liste[0].sport,
      aktivitaeten: liste.length,
      dauerS: dauer,
      distanzM: dist.length ? summe(dist.map((a) => a.distanzM ?? 0)) : null,
      hoehenmeter: hm.length ? Math.round(summe(hm.map((a) => a.hmAuf ?? 0))) : null,
      anteilDauer: dauer / gesamtDauer,
      anteilAnzahl: liste.length / gesamtAnzahl,
    };
  });
  return werte.sort((a, b) => b.dauerS - a.dauerS || b.aktivitaeten - a.aktivitaeten || (a.sport < b.sport ? -1 : 1));
}

/** Häufigste Sportart: nach Anzahl, bei Gleichstand nach Zeit */
export function haeufigsteSportart(sportarten: readonly SportWert[]): SportWert | null {
  return (
    [...sportarten].sort((a, b) => b.aktivitaeten - a.aktivitaeten || b.dauerS - a.dauerS || (a.sport < b.sport ? -1 : 1))[0] ??
    null
  );
}

export function berechneKonstanz(akts: readonly WrappedAktivitaet[], jahr: number, heute: string): Konstanz {
  const bis = jahresEnde(jahr, heute);
  const alleWochen = wochenImZeitraum(jahr, bis);
  const proWoche = new Map<string, { dauerS: number; aktivitaeten: number }>();
  const tage = new Set<string>();
  for (const a of akts) {
    const w = montagVon(a.datum);
    const e = proWoche.get(w) ?? { dauerS: 0, aktivitaeten: 0 };
    e.dauerS += a.dauerS;
    e.aktivitaeten++;
    proWoche.set(w, e);
    tage.add(a.datum);
  }

  // Wochenserie über die Wochen des Zeitraums; Anfang und Ende auf das Jahr
  // (bzw. heute) begrenzt — die erste Woche kann im Dezember davor beginnen
  const { von: jahrVon } = jahresGrenzen(jahr);
  let serieWochen: Konstanz["serieWochen"] = null;
  let lauf = 0;
  let laufVon = "";
  for (const w of alleWochen) {
    if (proWoche.has(w)) {
      if (lauf === 0) laufVon = w < jahrVon ? jahrVon : w;
      lauf++;
      const sonntag = addTage(w, 6);
      if (!serieWochen || lauf > serieWochen.wochen) serieWochen = { wochen: lauf, von: laufVon, bis: sonntag > bis ? bis : sonntag };
    } else {
      lauf = 0;
    }
  }

  // Tagesserie
  let serieTage: Konstanz["serieTage"] = null;
  const sortiert = [...tage].sort();
  let start = sortiert[0];
  let laenge = 0;
  let vorher: string | null = null;
  for (const d of sortiert) {
    laenge = vorher != null && tageDiff(vorher, d) === 1 ? laenge + 1 : 1;
    if (laenge === 1) start = d;
    if (!serieTage || laenge > serieTage.tage) serieTage = { tage: laenge, von: start, bis: d };
    vorher = d;
  }

  let aktivsteWoche: Konstanz["aktivsteWoche"] = null;
  for (const w of alleWochen) {
    const e = proWoche.get(w);
    if (e && (!aktivsteWoche || e.dauerS > aktivsteWoche.dauerS)) aktivsteWoche = { montag: w, ...e };
  }

  const aktive = alleWochen.filter((w) => proWoche.has(w)).length;
  return {
    serieWochen,
    serieTage,
    aktivsteWoche,
    regelmaessigkeit: alleWochen.length ? aktive / alleWochen.length : 0,
    wochen: alleWochen.map((montag) => ({ montag, dauerS: proWoche.get(montag)?.dauerS ?? 0 })),
  };
}
