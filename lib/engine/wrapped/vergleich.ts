/**
 * Garmin Wrapped — zentraler Vergleich der Athleten. Rein.
 *
 * Datenschutz-Grundsatz: Der Export wird Feld für Feld aus `WrappedDaten`
 * kopiert (Whitelist). `WrappedGesundheit` ist hier gar nicht erreichbar —
 * Schlaf, HRV, Ruhepuls, Stress, Body Battery, Readiness, Gewicht, GPS,
 * Aktivitätsdetails und Zugangsdaten können deshalb nicht hineingelangen.
 * Eingehende Exporte anderer Instanzen werden mit demselben Schema geprüft;
 * unbekannte Felder werden verworfen, nicht gespeichert.
 *
 * Rankings: nur gleichartige Werte (Laufdistanz nur gegen Laufdistanz,
 * Velo gegen Velo, Kraft nie gegen Distanzen), nur wenn mindestens zwei
 * Athleten einen Wert haben. Gleichstand = geteilter Rang (1, 1, 3).
 *
 * Gesamtscore (spielerisch, keine wissenschaftliche Bewertung):
 * Konstanz 25 % · Umfang 25 % · Leistungsentwicklung 25 % · Vielfalt 15 % ·
 * neue Bestwerte 10 %, normiert innerhalb der Teilnehmenden. Eine Kategorie
 * zählt nur, wenn alle einen Wert haben; die Gewichte werden auf die
 * gezählten Kategorien umgelegt. Kein Gesamtsieger bei weniger als zwei
 * Teilnehmenden, weniger als 10 Aktivitäten bei jemandem oder wenn weniger
 * als 60 % des Gewichts belegt sind.
 */
import { z } from "zod";
import { haeufigsteSportart } from "./kennzahlen";
import { REKORD_IDS, WRAPPED_SPORTARTEN, type RekordId, type WrappedDaten, type WrappedSport } from "./typen";

export const VERGLEICH_SCHEMA_VERSION = 1;

export const vergleichExportSchema = z.object({
  schema: z.literal(VERGLEICH_SCHEMA_VERSION),
  athletId: z.string().regex(/^[a-z0-9-]{1,32}$/),
  anzeigename: z.string().min(1).max(40),
  jahr: z.number().int().min(2000).max(2100),
  vorlaeufig: z.boolean(),
  stand: z.string().max(40),
  aktivitaeten: z.number().int().min(0).max(100_000),
  dauerS: z.number().min(0).max(1e8),
  hoehenmeter: z.number().min(0).max(1e7).nullable(),
  aktiveTage: z.number().int().min(0).max(366),
  aktiveWochen: z.number().int().min(0).max(54),
  wochenImZeitraum: z.number().int().min(1).max(54),
  sportarten: z
    .array(
      z.object({
        sport: z.enum(WRAPPED_SPORTARTEN),
        aktivitaeten: z.number().int().min(0).max(100_000),
        dauerS: z.number().min(0).max(1e8),
        distanzM: z.number().min(0).max(1e9).nullable(),
      })
    )
    .max(WRAPPED_SPORTARTEN.length),
  topSport: z.enum(WRAPPED_SPORTARTEN).nullable(),
  vielfalt: z.number().int().min(0).max(WRAPPED_SPORTARTEN.length),
  serieWochen: z.number().int().min(0).max(54),
  rekorde: z.array(z.object({ id: z.enum(REKORD_IDS), wert: z.number().min(0).max(1e9) })).max(REKORD_IDS.length),
  neueBestwerte: z.number().int().min(0).max(REKORD_IDS.length),
  entwicklung: z.object({
    vo2maxDelta: z.number().min(-50).max(50).nullable(),
    aerobProzent: z.number().min(-100).max(100).nullable(),
  }),
  persona: z.string().max(40).nullable(),
});

export type VergleichExport = z.infer<typeof vergleichExportSchema>;

/** Freigegebene Felder des Exports — für Tests und Dokumentation */
export const VERGLEICH_FELDER = Object.keys(vergleichExportSchema.shape) as (keyof VergleichExport)[];

/** Export aus den Sportdaten (Whitelist, Feld für Feld) */
export function vergleichExportAus(
  d: WrappedDaten,
  athlet: { id: string; anzeigename: string },
  stand: string
): VergleichExport {
  const exp: VergleichExport = {
    schema: VERGLEICH_SCHEMA_VERSION,
    athletId: athlet.id,
    anzeigename: athlet.anzeigename,
    jahr: d.jahr,
    vorlaeufig: d.vorlaeufig,
    stand,
    aktivitaeten: d.zahlen.aktivitaeten,
    dauerS: Math.round(d.zahlen.dauerS),
    hoehenmeter: d.zahlen.hoehenmeter,
    aktiveTage: d.zahlen.aktiveTage,
    aktiveWochen: d.zahlen.aktiveWochen,
    wochenImZeitraum: d.zahlen.wochenImZeitraum,
    sportarten: d.sportarten.map((s) => ({
      sport: s.sport,
      aktivitaeten: s.aktivitaeten,
      dauerS: Math.round(s.dauerS),
      distanzM: s.distanzM != null ? Math.round(s.distanzM) : null,
    })),
    topSport: haeufigsteSportart(d.sportarten)?.sport ?? null,
    vielfalt: d.vielfalt,
    serieWochen: d.konstanz.serieWochen?.wochen ?? 0,
    rekorde: d.rekorde.map((r) => ({ id: r.id, wert: r.wert })),
    neueBestwerte: d.rekorde.filter((r) => r.neuerBestwert === true).length,
    entwicklung: {
      vo2maxDelta: d.entwicklung.vo2max?.delta ?? null,
      aerobProzent: d.entwicklung.aerob?.prozent ?? null,
    },
    persona: d.persona?.name ?? null,
  };
  // Durch das Schema schicken: garantiert exakt die freigegebenen Felder
  return vergleichExportSchema.parse(exp);
}

/** Eingehenden Export prüfen; null = ungültig */
export function pruefeExport(roh: unknown): VergleichExport | null {
  const r = vergleichExportSchema.safeParse(roh);
  return r.success ? r.data : null;
}

/* ------------------------------------------------------------------ */
/* Rankings                                                            */
/* ------------------------------------------------------------------ */

export type RanglistenFormat = "anzahl" | "stunden" | "tage" | "wochen" | "km" | "hm" | "zeit" | "kmh" | "vo2" | "sportarten";

export interface RanglistenEintrag {
  athletId: string;
  name: string;
  eigen: boolean;
  wert: number;
  rang: number;
}

export interface Rangliste {
  id: string;
  titel: string;
  format: RanglistenFormat;
  kleinerBesser: boolean;
  eintraege: RanglistenEintrag[];
}

/** Rang mit Gleichstand: gleiche Werte teilen sich den Rang (1, 1, 3) */
export function raenge<T>(liste: readonly T[], wert: (x: T) => number, kleinerBesser = false): (T & { rang: number })[] {
  const sortiert = [...liste].sort((a, b) => (kleinerBesser ? wert(a) - wert(b) : wert(b) - wert(a)));
  return sortiert.map((x) => ({
    ...x,
    rang: 1 + sortiert.filter((y) => (kleinerBesser ? wert(y) < wert(x) : wert(y) > wert(x))).length,
  }));
}

const LAUF: WrappedSport[] = ["lauf", "trail"];

function distanzVon(e: VergleichExport, sportarten: readonly WrappedSport[]): number | null {
  const s = e.sportarten.filter((x) => sportarten.includes(x.sport) && x.distanzM != null);
  return s.length ? s.reduce((t, x) => t + (x.distanzM ?? 0), 0) : null;
}

const VERGLEICHBARE_REKORDE: { id: RekordId; titel: string; format: RanglistenFormat; kleinerBesser: boolean }[] = [
  { id: "laengsterLauf", titel: "Längster Lauf", format: "km", kleinerBesser: false },
  { id: "schnellste5km", titel: "Schnellste 5 km", format: "zeit", kleinerBesser: true },
  { id: "schnellste10km", titel: "Schnellste 10 km", format: "zeit", kleinerBesser: true },
  { id: "schnellsterHalbmarathon", titel: "Schnellster Halbmarathon", format: "zeit", kleinerBesser: true },
  { id: "laengsteFahrt", titel: "Längste Ausfahrt", format: "km", kleinerBesser: false },
  { id: "meisteHmFahrt", titel: "Meiste Höhenmeter auf dem Velo", format: "hm", kleinerBesser: false },
];

export function berechneRanglisten(exporte: readonly VergleichExport[], eigeneId: string): Rangliste[] {
  const kategorien: { id: string; titel: string; format: RanglistenFormat; kleinerBesser?: boolean; wert: (e: VergleichExport) => number | null }[] = [
    { id: "dauer", titel: "Trainingszeit", format: "stunden", wert: (e) => e.dauerS },
    { id: "aktivitaeten", titel: "Aktivitäten", format: "anzahl", wert: (e) => e.aktivitaeten },
    { id: "aktiveWochen", titel: "Aktive Wochen", format: "wochen", wert: (e) => e.aktiveWochen },
    { id: "aktiveTage", titel: "Aktive Tage", format: "tage", wert: (e) => e.aktiveTage },
    { id: "laufDistanz", titel: "Laufdistanz", format: "km", wert: (e) => distanzVon(e, LAUF) },
    { id: "veloDistanz", titel: "Velodistanz", format: "km", wert: (e) => distanzVon(e, ["velo"]) },
    { id: "wanderDistanz", titel: "Wanderdistanz", format: "km", wert: (e) => distanzVon(e, ["wandern"]) },
    { id: "schwimmDistanz", titel: "Schwimmdistanz", format: "km", wert: (e) => distanzVon(e, ["schwimmen"]) },
    { id: "hoehenmeter", titel: "Höhenmeter", format: "hm", wert: (e) => e.hoehenmeter },
    { id: "krafteinheiten", titel: "Krafttrainings", format: "anzahl", wert: (e) => e.sportarten.find((s) => s.sport === "kraft")?.aktivitaeten ?? null },
    { id: "vielfalt", titel: "Sportarten", format: "sportarten", wert: (e) => e.vielfalt },
    ...VERGLEICHBARE_REKORDE.map((r) => ({ ...r, wert: (e: VergleichExport) => e.rekorde.find((x) => x.id === r.id)?.wert ?? null })),
    { id: "vo2maxDelta", titel: "VO₂max-Entwicklung", format: "vo2", wert: (e) => e.entwicklung.vo2maxDelta },
  ];
  const out: Rangliste[] = [];
  for (const k of kategorien) {
    const mitWert = exporte
      .map((e) => ({ athletId: e.athletId, name: e.anzeigename, eigen: e.athletId === eigeneId, wert: k.wert(e) }))
      .filter((x): x is Omit<RanglistenEintrag, "rang"> => x.wert != null && Number.isFinite(x.wert) && (k.format === "vo2" || x.wert > 0));
    if (mitWert.length < 2) continue;
    out.push({ id: k.id, titel: k.titel, format: k.format, kleinerBesser: k.kleinerBesser ?? false, eintraege: raenge(mitWert, (x) => x.wert, k.kleinerBesser) });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Gesamtscore                                                         */
/* ------------------------------------------------------------------ */

export type ScoreKategorie = "konstanz" | "umfang" | "entwicklung" | "vielfalt" | "rekorde";

export const SCORE_GEWICHTE: Record<ScoreKategorie, number> = {
  konstanz: 0.25,
  umfang: 0.25,
  entwicklung: 0.25,
  vielfalt: 0.15,
  rekorde: 0.1,
};

export const SCORE_REGELN = { minTeilnehmende: 2, minAktivitaeten: 10, minGewicht: 0.6 } as const;

export interface VergleichScore {
  eintraege: { athletId: string; name: string; eigen: boolean; score: number; rang: number }[];
  kategorien: { id: ScoreKategorie; gewicht: number; beruecksichtigt: boolean }[];
  /** null = kein Gesamtsieger (Datenlage reicht nicht) */
  sieger: { athletId: string; name: string }[] | null;
  grund: string | null;
}

function entwicklungsWert(exporte: readonly VergleichExport[]): ((e: VergleichExport) => number | null) | null {
  if (exporte.every((e) => e.entwicklung.vo2maxDelta != null)) return (e) => e.entwicklung.vo2maxDelta;
  if (exporte.every((e) => e.entwicklung.aerobProzent != null)) return (e) => e.entwicklung.aerobProzent;
  return null;
}

export function berechneScore(exporte: readonly VergleichExport[], eigeneId: string): VergleichScore | null {
  if (exporte.length < SCORE_REGELN.minTeilnehmende) return null;
  const roh: Record<ScoreKategorie, ((e: VergleichExport) => number | null) | null> = {
    konstanz: (e) => e.aktiveWochen / e.wochenImZeitraum,
    umfang: (e) => e.dauerS,
    entwicklung: entwicklungsWert(exporte),
    vielfalt: (e) => e.vielfalt,
    rekorde: (e) => e.neueBestwerte,
  };
  const kategorien = (Object.keys(SCORE_GEWICHTE) as ScoreKategorie[]).map((id) => ({
    id,
    gewicht: SCORE_GEWICHTE[id],
    beruecksichtigt: roh[id] != null && exporte.every((e) => roh[id]!(e) != null),
  }));
  const gezaehlt = kategorien.filter((k) => k.beruecksichtigt);
  const gewichtSumme = gezaehlt.reduce((s, k) => s + k.gewicht, 0);

  const zuWenig = exporte.some((e) => e.aktivitaeten < SCORE_REGELN.minAktivitaeten);
  const grund = zuWenig
    ? "Zu wenige Aktivitäten für einen fairen Gesamtvergleich."
    : gewichtSumme < SCORE_REGELN.minGewicht
      ? "Zu wenige vergleichbare Kategorien."
      : null;
  if (grund) {
    return { eintraege: [], kategorien, sieger: null, grund };
  }

  const normiert = new Map<string, number>();
  for (const e of exporte) normiert.set(e.athletId, 0);
  for (const k of gezaehlt) {
    const f = roh[k.id]!;
    const werte = exporte.map((e) => f(e) as number);
    const max = Math.max(...werte);
    const min = Math.min(...werte);
    exporte.forEach((e, i) => {
      // Entwicklung kann negativ sein → Min-Max; sonst Anteil am Besten
      const n =
        k.id === "entwicklung" ? (max === min ? 1 : (werte[i] - min) / (max - min)) : max <= 0 ? 1 : werte[i] / max;
      normiert.set(e.athletId, (normiert.get(e.athletId) ?? 0) + (k.gewicht / gewichtSumme) * n);
    });
  }
  const eintraege = raenge(
    exporte.map((e) => ({
      athletId: e.athletId,
      name: e.anzeigename,
      eigen: e.athletId === eigeneId,
      score: Math.round((normiert.get(e.athletId) ?? 0) * 100),
    })),
    (x) => x.score
  );
  return {
    eintraege,
    kategorien,
    sieger: eintraege.filter((e) => e.rang === 1).map((e) => ({ athletId: e.athletId, name: e.name })),
    grund: null,
  };
}
