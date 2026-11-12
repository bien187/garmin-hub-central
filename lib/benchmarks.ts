/**
 * Manuelle Messwerte, die Garmin nicht erfasst — client-sicher.
 *
 * Bewusst ohne Notenskala: Es steht keine benotete Prüfung an. Die Werte
 * dienen der Fortschrittskontrolle gegen den eigenen Ausgangspunkt.
 */

export type BenchmarkTyp =
  | "rumpf_global"
  | "plank"
  | "liegestuetze"
  | "gewicht"
  | "befinden"
  | "kalorien"
  | "protein";

export interface BenchmarkDef {
  id: BenchmarkTyp;
  name: string;
  kurzname: string;
  einheit: "sekunden" | "wiederholungen" | "kg" | "skala" | "kcal" | "gramm";
  /** true = höherer Wert ist besser */
  hoeherIstBesser: boolean;
  hinweis: string;
}

export const BENCHMARK_DEFS: Record<BenchmarkTyp, BenchmarkDef> = {
  rumpf_global: {
    id: "rumpf_global",
    name: "Globaltest Rumpfkraft",
    kurzname: "Rumpf global",
    einheit: "sekunden",
    hoeherIstBesser: true,
    hinweis:
      "Haltezeit in der Testform der Rekrutierung. Grösste Baustelle im Profil.",
  },
  plank: {
    id: "plank",
    name: "Plank (Unterarmstütz)",
    kurzname: "Plank",
    einheit: "sekunden",
    hoeherIstBesser: true,
    hinweis: "Einfacher Proxy für die Rumpfkraft-Ausdauer, jederzeit messbar.",
  },
  liegestuetze: {
    id: "liegestuetze",
    name: "Liegestütze am Stück",
    kurzname: "Liegestütze",
    einheit: "wiederholungen",
    hoeherIstBesser: true,
    hinweis: "Saubere Ausführung, ohne Zeitlimite bis zur Formgrenze.",
  },
  gewicht: {
    id: "gewicht",
    name: "Körpergewicht",
    kurzname: "Gewicht",
    einheit: "kg",
    hoeherIstBesser: false,
    hinweis:
      "Nur nötig, wenn keine Garmin-Waage synchronisiert. Trend über Monate zählt, nicht der Tageswert.",
  },
  befinden: {
    id: "befinden",
    name: "Subjektives Befinden",
    kurzname: "Befinden",
    einheit: "skala",
    hoeherIstBesser: true,
    hinweis: "1 = ausgelaugt, 5 = topfit. Ergänzt die Garmin-Werte.",
  },
  kalorien: {
    id: "kalorien",
    name: "Kalorien (Tagessumme)",
    kurzname: "Kalorien",
    einheit: "kcal",
    hoeherIstBesser: false,
    hinweis: "Tagessumme aus der Ernährungs-App. Ein Wert pro Tag.",
  },
  protein: {
    id: "protein",
    name: "Protein (Tagessumme)",
    kurzname: "Protein",
    einheit: "gramm",
    hoeherIstBesser: true,
    hinweis: "Tagessumme in Gramm. Ein Wert pro Tag.",
  },
};

/** Typen mit genau einem Wert pro Tag — erneutes Erfassen ersetzt den Tageswert */
export const TAGESWERT_TYPEN: BenchmarkTyp[] = ["kalorien", "protein"];

/**
 * Messwerte im «Werte»-Tab. Gewicht, Kalorien und Protein haben einen eigenen
 * Bereich (Plan › Gewicht) und tauchen hier bewusst nicht auf.
 */
export const BENCHMARK_REIHENFOLGE: BenchmarkTyp[] = [
  "rumpf_global",
  "plank",
  "liegestuetze",
  "befinden",
];

/**
 * Ausgangslage aus dem Rekrutierungs-Sporttest vom 31.03.2026.
 * Referenzpunkt für den Fortschritt — ausdrücklich kein Zielwert.
 */
export const REKRUTIERUNG = {
  datum: "2026-03-31",
  gewichtKg: 113,
  gesamtpunkte: 53,
  wertung: "Genügend",
  disziplinen: [
    { name: "Standweitsprung", resultat: "2.15 m", punkte: 11 },
    { name: "Medizinballstoss", resultat: "6.4 m", punkte: 14 },
    { name: "Globaltest Rumpfkraft", resultat: "46 s", punkte: 7 },
    { name: "Koordinationstest", resultat: "44.5 s", punkte: 14 },
    { name: "Pendellauf", resultat: "5:25 min", punkte: 7 },
  ],
} as const;

export function formatBenchmarkWert(typ: BenchmarkTyp, wert: number): string {
  switch (BENCHMARK_DEFS[typ].einheit) {
    case "sekunden":
      return wert >= 60
        ? `${Math.floor(wert / 60)}:${String(Math.round(wert % 60)).padStart(2, "0")} min`
        : `${Math.round(wert)} s`;
    case "wiederholungen":
      return `${Math.round(wert)}×`;
    case "kg":
      return `${wert.toFixed(1)} kg`;
    case "skala":
      return `${Math.round(wert)}/5`;
    case "kcal":
      return `${Math.round(wert)} kcal`;
    case "gramm":
      return `${Math.round(wert)} g`;
  }
}

/** Plausibilitätsgrenzen für die Erfassung */
export function istPlausibel(typ: BenchmarkTyp, wert: number): boolean {
  if (!isFinite(wert) || wert <= 0) return false;
  switch (typ) {
    case "rumpf_global":
    case "plank":
      return wert <= 900;
    case "liegestuetze":
      return wert <= 200;
    case "gewicht":
      return wert >= 40 && wert <= 250;
    case "befinden":
      return wert >= 1 && wert <= 5;
    case "kalorien":
      return wert >= 500 && wert <= 8000;
    case "protein":
      return wert <= 500;
  }
}
