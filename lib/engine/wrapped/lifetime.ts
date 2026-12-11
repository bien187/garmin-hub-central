/**
 * Garmin Wrapped — Kapitel „Lifetime" (Gesamtkarriere). Rein.
 *
 * Getrennt von den Jahreswerten berechnet: Summen über ALLE synchronisierten
 * Aktivitäten, erste Aktivität und Meilensteine (Datum der Aktivität, mit der
 * eine runde Gesamtzahl überschritten wurde). Fliesst nie in die
 * Jahresstatistik ein.
 */
import type { Lifetime, LifetimeMeilenstein, WrappedAktivitaet } from "./typen";

const KM_SCHWELLEN = [100, 250, 500, 1000, 2500, 5000, 10000, 25000];
const STUNDEN_SCHWELLEN = [50, 100, 250, 500, 1000, 2500];
const ANZAHL_SCHWELLEN = [100, 250, 500, 1000, 2000];

const fmt = (n: number) => n.toLocaleString("de-CH");

export function berechneLifetime(akts: readonly WrappedAktivitaet[]): Lifetime | null {
  if (!akts.length) return null;
  const sortiert = [...akts].sort((a, b) => a.startMs - b.startMs || a.id - b.id);
  const meilensteine: LifetimeMeilenstein[] = [];
  let km = 0;
  let stunden = 0;
  let anzahl = 0;
  let kmI = 0;
  let hI = 0;
  let nI = 0;
  const jahre = new Map<number, { aktivitaeten: number; dauerS: number }>();
  for (const a of sortiert) {
    km += (a.distanzM ?? 0) / 1000;
    stunden += a.dauerS / 3600;
    anzahl++;
    while (kmI < KM_SCHWELLEN.length && km >= KM_SCHWELLEN[kmI]) meilensteine.push({ label: `${fmt(KM_SCHWELLEN[kmI++])} km`, datum: a.datum });
    while (hI < STUNDEN_SCHWELLEN.length && stunden >= STUNDEN_SCHWELLEN[hI]) meilensteine.push({ label: `${fmt(STUNDEN_SCHWELLEN[hI++])} Stunden`, datum: a.datum });
    while (nI < ANZAHL_SCHWELLEN.length && anzahl >= ANZAHL_SCHWELLEN[nI]) meilensteine.push({ label: `${fmt(ANZAHL_SCHWELLEN[nI++])} Aktivitäten`, datum: a.datum });
    const j = Number(a.datum.slice(0, 4));
    const e = jahre.get(j) ?? { aktivitaeten: 0, dauerS: 0 };
    e.aktivitaeten++;
    e.dauerS += a.dauerS;
    jahre.set(j, e);
  }
  const mitDistanz = sortiert.filter((a) => a.distanzM != null);
  const mitHoehe = sortiert.filter((a) => a.hmAuf != null);
  const laeufe = sortiert.filter((a) => (a.sport === "lauf" || a.sport === "trail") && !a.indoor && a.distanzM != null);
  return {
    aktivitaeten: sortiert.length,
    dauerS: sortiert.reduce((s, a) => s + a.dauerS, 0),
    distanzM: mitDistanz.length ? mitDistanz.reduce((s, a) => s + (a.distanzM ?? 0), 0) : null,
    hoehenmeter: mitHoehe.length ? Math.round(mitHoehe.reduce((s, a) => s + (a.hmAuf ?? 0), 0)) : null,
    ersteAktivitaet: { datum: sortiert[0].datum, sport: sortiert[0].sport },
    jahre: [...jahre.entries()].sort(([a], [b]) => a - b).map(([jahr, e]) => ({ jahr, ...e })),
    meilensteine,
    laengsteAktivitaetS: Math.max(...sortiert.map((a) => a.dauerS)),
    laengsterLaufM: laeufe.length ? Math.round(Math.max(...laeufe.map((a) => a.distanzM as number))) : null,
  };
}
