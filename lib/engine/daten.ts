/**
 * Datenseite — reine Auswertung der Garmin-Aktivitäten und Gesundheitswerte.
 * Client-sicher, keine DB. Fehlende Werte bleiben null, nichts wird geschätzt.
 */
import { addTage, isoDatum, montagVon, tageDiff } from "@/lib/format";
import { istRadTyp } from "./rad-analyse";

export type Sportart = "rad" | "lauf" | "kraft" | "sonstiges";
export const SPORTARTEN: Sportart[] = ["rad", "lauf", "kraft", "sonstiges"];
export const SPORTART_NAME: Record<Sportart, string> = {
  rad: "Rad",
  lauf: "Lauf",
  kraft: "Kraft",
  sonstiges: "Sonstiges",
};

export function sportartVon(typ: string): Sportart {
  const t = (typ ?? "").toLowerCase();
  if (istRadTyp(t)) return "rad";
  if (t.includes("running")) return "lauf";
  if (t.includes("strength") || t === "hiit" || t === "indoor_cardio" || t === "fitness_equipment") return "kraft";
  return "sonstiges";
}

export interface DatenAktivitaet {
  id: number;
  typ: string;
  name: string | null;
  startZeit: string | Date;
  dauerS: number;
  distanzM: number | null;
  hmAuf: number | null;
  vo2max: number | null;
  raw?: unknown;
}

export interface DatenGesundheit {
  datum: string;
  ruhepuls: number | null;
  hrvLetzteNacht: number | null;
  schlafScore: number | null;
  bodyBatteryMax: number | null;
  stressAvg: number | null;
  schritte: number | null;
}

const datumVon = (a: DatenAktivitaet) => isoDatum(new Date(a.startZeit));
const r1 = (n: number) => Math.round(n * 10) / 10;

/* ---------------- Umfang pro Woche ---------------- */

export type WochenUmfang = { woche: string } & Record<Sportart, number>;

/** Stunden je Sportart pro Woche, älteste zuerst, letzte = laufende Woche */
export function wochenUmfang(acts: DatenAktivitaet[], heute: string, wochen = 12): WochenUmfang[] {
  const start = addTage(montagVon(heute), -7 * (wochen - 1));
  const zeilen: WochenUmfang[] = Array.from({ length: wochen }, (_, i) => ({
    woche: addTage(start, i * 7),
    rad: 0,
    lauf: 0,
    kraft: 0,
    sonstiges: 0,
  }));
  for (const a of acts) {
    const d = datumVon(a);
    if (d < start || d > heute) continue;
    const i = Math.floor(tageDiff(start, d) / 7);
    zeilen[i][sportartVon(a.typ)] += a.dauerS / 3600;
  }
  return zeilen.map((z) => ({ ...z, rad: r1(z.rad), lauf: r1(z.lauf), kraft: r1(z.kraft), sonstiges: r1(z.sonstiges) }));
}

/* ---------------- Summen je Zeitraum ---------------- */

export interface Summe {
  anzahl: number;
  stunden: number;
  km: number;
  hm: number;
}

export function summen(acts: DatenAktivitaet[], heute: string, tage: number): Record<Sportart, Summe> {
  const ab = addTage(heute, -(tage - 1));
  const leer = (): Summe => ({ anzahl: 0, stunden: 0, km: 0, hm: 0 });
  const out: Record<Sportart, Summe> = { rad: leer(), lauf: leer(), kraft: leer(), sonstiges: leer() };
  for (const a of acts) {
    const d = datumVon(a);
    if (d < ab || d > heute) continue;
    const s = out[sportartVon(a.typ)];
    s.anzahl++;
    s.stunden += a.dauerS / 3600;
    s.km += (a.distanzM ?? 0) / 1000;
    s.hm += a.hmAuf ?? 0;
  }
  for (const k of SPORTARTEN) {
    out[k] = { anzahl: out[k].anzahl, stunden: r1(out[k].stunden), km: Math.round(out[k].km), hm: Math.round(out[k].hm) };
  }
  return out;
}

/* ---------------- Bestwerte ---------------- */

export interface Bestwert {
  label: string;
  wert: string;
  datum: string;
  aktivitaetId: number;
}

const zahl = (raw: unknown, key: string, min: number, max: number): number | null => {
  const v = raw && typeof raw === "object" ? (raw as Record<string, unknown>)[key] : undefined;
  return typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : null;
};

function bester<T>(liste: T[], wert: (x: T) => number | null, hoch = true): { x: T; w: number } | null {
  let b: { x: T; w: number } | null = null;
  for (const x of liste) {
    const w = wert(x);
    if (w == null || !Number.isFinite(w)) continue;
    if (!b || (hoch ? w > b.w : w < b.w)) b = { x, w };
  }
  return b;
}

const dauerText = (s: number) => `${Math.floor(s / 3600)}:${String(Math.round((s % 3600) / 60)).padStart(2, "0")} h`;
const paceText = (sProKm: number) => `${Math.floor(sProKm / 60)}:${String(Math.round(sProKm % 60)).padStart(2, "0")}/km`;

export function radBestwerte(acts: DatenAktivitaet[]): Bestwert[] {
  const rad = acts.filter((a) => sportartVon(a.typ) === "rad");
  const out: Bestwert[] = [];
  const add = (label: string, b: { x: DatenAktivitaet; w: number } | null, text: (w: number) => string) => {
    if (b) out.push({ label, wert: text(b.w), datum: datumVon(b.x), aktivitaetId: b.x.id });
  };
  add("Längste Fahrt", bester(rad, (a) => (a.distanzM ?? 0) > 0 ? a.distanzM! / 1000 : null), (w) => `${r1(w)} km`);
  add("Längste Dauer", bester(rad, (a) => a.dauerS), dauerText);
  add("Meiste Höhenmeter", bester(rad, (a) => a.hmAuf), (w) => `${Math.round(w)} Hm`);
  add(
    "Schnellster Schnitt (≥ 30 km)",
    bester(rad, (a) => ((a.distanzM ?? 0) >= 30000 && a.dauerS > 0 ? (a.distanzM! / a.dauerS) * 3.6 : null)),
    (w) => `${r1(w)} km/h`
  );
  add("Höchste NP", bester(rad, (a) => zahl(a.raw, "normPower", 1, 2500)), (w) => `${Math.round(w)} W`);
  add("Höchster Ø Watt", bester(rad, (a) => zahl(a.raw, "avgPower", 1, 2500)), (w) => `${Math.round(w)} W`);
  return out;
}

export function laufBestwerte(acts: DatenAktivitaet[]): Bestwert[] {
  const lauf = acts.filter((a) => sportartVon(a.typ) === "lauf");
  const out: Bestwert[] = [];
  const add = (label: string, b: { x: DatenAktivitaet; w: number } | null, text: (w: number) => string) => {
    if (b) out.push({ label, wert: text(b.w), datum: datumVon(b.x), aktivitaetId: b.x.id });
  };
  const pace = (minKm: number) => (a: DatenAktivitaet) =>
    (a.distanzM ?? 0) >= minKm * 1000 ? a.dauerS / (a.distanzM! / 1000) : null;
  add("Längster Lauf", bester(lauf, (a) => (a.distanzM ?? 0) > 0 ? a.distanzM! / 1000 : null), (w) => `${r1(w)} km`);
  add("Schnellster Schnitt (≥ 5 km)", bester(lauf, pace(5), false), paceText);
  add("Schnellster Schnitt (≥ 10 km)", bester(lauf, pace(10), false), paceText);
  add("Meiste Höhenmeter", bester(lauf, (a) => a.hmAuf), (w) => `${Math.round(w)} Hm`);
  return out;
}

/* ---------------- VO2max-Verlauf ---------------- */

export interface Vo2Punkt {
  woche: string;
  lauf: number | null;
  rad: number | null;
}

/** Höchster VO2max-Wert der Uhr je Woche und Sportart (Lücken bleiben null) */
export function vo2maxVerlauf(acts: DatenAktivitaet[], heute: string, wochen = 26): Vo2Punkt[] {
  const start = addTage(montagVon(heute), -7 * (wochen - 1));
  const zeilen: Vo2Punkt[] = Array.from({ length: wochen }, (_, i) => ({ woche: addTage(start, i * 7), lauf: null, rad: null }));
  for (const a of acts) {
    if (a.vo2max == null || a.vo2max < 20 || a.vo2max > 95) continue;
    const d = datumVon(a);
    if (d < start || d > heute) continue;
    const s = sportartVon(a.typ);
    if (s !== "lauf" && s !== "rad") continue;
    const z = zeilen[Math.floor(tageDiff(start, d) / 7)];
    z[s] = Math.max(z[s] ?? 0, a.vo2max);
  }
  return zeilen;
}

/* ---------------- Gesundheitstrends ---------------- */

export type GesundheitsMetrik = "ruhepuls" | "hrvLetzteNacht" | "schlafScore" | "bodyBatteryMax" | "stressAvg" | "schritte";

export interface Trend {
  metrik: GesundheitsMetrik;
  punkte: { datum: string; wert: number | null }[];
  /** letzter vorhandener Wert und Mittel der letzten 7 / vorherigen 21 Tage */
  letzter: number | null;
  mittel7: number | null;
  mittelVorher: number | null;
}

export function gesundheitsTrends(health: DatenGesundheit[], heute: string, tage = 28): Trend[] {
  const tageListe = Array.from({ length: tage }, (_, i) => addTage(heute, -(tage - 1 - i)));
  const nachDatum = new Map(health.map((h) => [h.datum, h]));
  const metriken: GesundheitsMetrik[] = ["ruhepuls", "hrvLetzteNacht", "schlafScore", "bodyBatteryMax", "stressAvg", "schritte"];
  const mittel = (xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => x != null);
    return v.length ? r1(v.reduce((s, x) => s + x, 0) / v.length) : null;
  };
  return metriken.map((m) => {
    const punkte = tageListe.map((d) => ({ datum: d, wert: (nachDatum.get(d)?.[m] as number | null | undefined) ?? null }));
    const werte = punkte.map((p) => p.wert);
    return {
      metrik: m,
      punkte,
      letzter: [...werte].reverse().find((w) => w != null) ?? null,
      mittel7: mittel(werte.slice(-7)),
      mittelVorher: mittel(werte.slice(0, -7)),
    };
  });
}
