/**
 * Garmin Wrapped — gemeinsame Typen der Jahresrückblick-Engine.
 *
 * Rein, client-sicher, ohne DB. Zwei streng getrennte Datenpakete:
 *  - `WrappedDaten`: Sport, Leistung, Konstanz, Persona, Lifetime. Daraus
 *    entsteht (über eine Whitelist) der Vergleichsexport für die anderen
 *    Athleten.
 *  - `WrappedGesundheit`: Schlaf, Ruhepuls, HRV, Stress, Body Battery,
 *    Readiness, Schritte. Privat — kein Feld davon gelangt in einen Export,
 *    einen Vergleich oder ein Teilbild.
 * Fehlende Werte sind `null`, nie 0.
 */

/** Erhöhen, wenn sich eine Rechenregel ändert (Cache wird dann neu berechnet) */
export const WRAPPED_ENGINE_VERSION = 1;

/** Weniger Aktivitäten im Jahr: kein Wrapped (zu wenig für einen Rückblick) */
export const MIN_AKTIVITAETEN = 5;

export const WRAPPED_SPORTARTEN = [
  "lauf",
  "trail",
  "velo",
  "wandern",
  "schwimmen",
  "ski",
  "kraft",
  "mobility",
  "sonstiges",
] as const;
export type WrappedSport = (typeof WRAPPED_SPORTARTEN)[number];

export const SPORT_NAME: Record<WrappedSport, string> = {
  lauf: "Laufen",
  trail: "Trailrunning",
  velo: "Velo",
  wandern: "Wandern",
  schwimmen: "Schwimmen",
  ski: "Ski",
  kraft: "Kraft",
  mobility: "Mobility",
  sonstiges: "Weitere",
};

/** Sportarten, deren Distanz in Summen und Distanz-Rankings zählt */
export const DISTANZ_SPORTARTEN: readonly WrappedSport[] = ["lauf", "trail", "velo", "wandern", "schwimmen"];
/** Sportarten, deren Höhenmeter selbst erarbeitet sind (Ski: Lift → nicht) */
export const HOEHEN_SPORTARTEN: readonly WrappedSport[] = ["lauf", "trail", "velo", "wandern"];
/** Ausdauer im engeren Sinn (Persona „Endurance Machine") */
export const AUSDAUER_SPORTARTEN: readonly WrappedSport[] = ["lauf", "trail", "velo", "wandern", "schwimmen", "ski"];

/** Aktivität, wie sie aus der Datenbank kommt */
export interface RohAktivitaet {
  id: number;
  typ: string;
  name: string | null;
  startZeit: Date | string;
  dauerS: number;
  distanzM: number | null;
  hmAuf: number | null;
  vo2max?: number | null;
  teAnaerob?: number | null;
}

/** Normalisierte Aktivität (Kalendertag in Europe/Zurich, Sportart, Plausibilität) */
export interface WrappedAktivitaet {
  id: number;
  typ: string;
  sport: WrappedSport;
  /** Kalendertag des Starts in Europe/Zurich — eine Aktivität über Mitternacht zählt zum Starttag */
  datum: string;
  startMs: number;
  dauerS: number;
  /** nur bei Distanz-Sportarten und echtem Wert > 0, sonst null */
  distanzM: number | null;
  /** nur bei Höhen-Sportarten und echtem Wert, sonst null */
  hmAuf: number | null;
  /** Laufband, Rollentrainer, virtuelle Fahrt: zählt in Summen, nie in Rekorden */
  indoor: boolean;
  /** Lauf mit Rucksack/Weste (Name): keine Tempo-Rekorde */
  zusatzlast: boolean;
  vo2max: number | null;
  teAnaerob: number | null;
}

export interface MonatsWert {
  /** 1–12 */
  monat: number;
  aktivitaeten: number;
  dauerS: number;
  distanzM: number;
  /** Monat liegt (im laufenden Jahr) noch in der Zukunft */
  zukunft: boolean;
}

export interface WochentagWert {
  /** 0 = Montag … 6 = Sonntag */
  tag: number;
  aktivitaeten: number;
  dauerS: number;
}

export interface Jahreszahlen {
  aktivitaeten: number;
  dauerS: number;
  /** Summe der Distanz-Sportarten; null ohne Distanzwerte */
  distanzM: number | null;
  /** Summe der Höhen-Sportarten; null ohne Höhenwerte */
  hoehenmeter: number | null;
  aktiveTage: number;
  /** Kalenderwochen (Mo–So) mit mindestens einer Aktivität */
  aktiveWochen: number;
  /** Tage vom 1. Januar bis heute bzw. 31. Dezember */
  tageImZeitraum: number;
  /** angebrochene Kalenderwochen im Zeitraum */
  wochenImZeitraum: number;
  /** Trainingszeit pro Woche im Zeitraum */
  dauerProWocheS: number;
  monate: MonatsWert[];
  aktivsterMonat: number | null;
  wochentage: WochentagWert[];
  aktivsterWochentag: number | null;
  /** Tag mit der meisten Trainingszeit */
  laengsterTag: { datum: string; dauerS: number; aktivitaeten: number } | null;
}

export interface SportWert {
  sport: WrappedSport;
  aktivitaeten: number;
  dauerS: number;
  distanzM: number | null;
  hoehenmeter: number | null;
  /** Anteil an der Trainingszeit 0–1 */
  anteilDauer: number;
  /** Anteil an der Anzahl Aktivitäten 0–1 */
  anteilAnzahl: number;
}

export interface Konstanz {
  /** längste Folge aufeinanderfolgender Kalenderwochen mit Training (Hauptwert, Ruhetage sind kein Bruch) */
  serieWochen: { wochen: number; von: string; bis: string } | null;
  /** längste Folge aufeinanderfolgender Tage mit Training */
  serieTage: { tage: number; von: string; bis: string } | null;
  aktivsteWoche: { montag: string; dauerS: number; aktivitaeten: number } | null;
  /** aktive Wochen / Wochen im Zeitraum, 0–1 */
  regelmaessigkeit: number;
  /** alle Wochen des Zeitraums (für das Raster) */
  wochen: { montag: string; dauerS: number }[];
}

export const REKORD_IDS = [
  "laengsterLauf",
  "schnellster1km",
  "schnellste5km",
  "schnellste10km",
  "schnellsterHalbmarathon",
  "laengsteFahrt",
  "meisteHmFahrt",
  "schnellsterSchnittFahrt",
  "laengsteWanderung",
  "meisteHmAktivitaet",
  "laengsteAktivitaet",
  "krafteinheiten",
  "kraftMonat",
] as const;
export type RekordId = (typeof REKORD_IDS)[number];

export type RekordEinheit = "m" | "s" | "kmh" | "hm" | "anzahl";
export type RekordKategorie = "lauf" | "rad" | "wandern" | "allgemein" | "kraft";

export interface Rekord {
  id: RekordId;
  kategorie: RekordKategorie;
  label: string;
  /** m · s (Dauer bzw. Zeit über die Strecke) · km/h · Hm · Anzahl */
  wert: number;
  einheit: RekordEinheit;
  /** kleiner = besser (Zeiten) */
  kleinerBesser: boolean;
  datum: string | null;
  aktivitaetId: number | null;
  /** true = besser als alles vor diesem Jahr; null = keine Vorjahresdaten zum Vergleich */
  neuerBestwert: boolean | null;
  /** zusammenfassung = Garmin-Summenwerte; aufzeichnung = schnellstes Teilstück aus der Zeitreihe */
  quelle: "zusammenfassung" | "aufzeichnung";
}

/** Bestzeiten je Lauf aus den Zeitreihen (Strecke in m → Zeit in s) */
export type BestzeitenJeLauf = Record<number, Partial<Record<BestzeitDistanz, number>>>;
export const BESTZEIT_DISTANZEN = [1000, 5000, 10000, 21097] as const;
export type BestzeitDistanz = (typeof BESTZEIT_DISTANZEN)[number];

export interface MonatsPunkt {
  monat: number;
  wert: number | null;
}

export interface Entwicklung {
  /** Garmin-VO₂max (Uhr), erster und letzter Monatswert des Jahres */
  vo2max: {
    sport: "lauf" | "velo";
    start: number;
    ende: number;
    delta: number;
    startDatum: string;
    endeDatum: string;
    monate: MonatsPunkt[];
  } | null;
  /** Aerobic Performance: normierte Pace beim Referenzpuls (28-Tage-Trend), s/km */
  aerob: {
    refHr: number;
    startPaceSKm: number;
    endePaceSKm: number;
    /** positiv = schneller geworden */
    verbesserungSKm: number;
    /** positiv = schneller geworden, in % */
    prozent: number;
    startDatum: string;
    endeDatum: string;
    monate: MonatsPunkt[];
  } | null;
  /** Fitness (CTL) aus computed_daily, dazu Tage im ACWR-Sweet-Spot */
  fitness: {
    ctlStart: number;
    ctlEnde: number;
    ctlMax: number;
    ctlMaxDatum: string;
    monate: MonatsPunkt[];
    tageSweetSpot: number | null;
    tageMitAcwr: number;
  } | null;
}

export interface LifetimeMeilenstein {
  label: string;
  datum: string;
}

export interface Lifetime {
  aktivitaeten: number;
  dauerS: number;
  distanzM: number | null;
  hoehenmeter: number | null;
  ersteAktivitaet: { datum: string; sport: WrappedSport } | null;
  /** Jahre mit Daten, älteste zuerst */
  jahre: { jahr: number; aktivitaeten: number; dauerS: number }[];
  meilensteine: LifetimeMeilenstein[];
  /** Langzeitrekorde über alle Jahre */
  laengsteAktivitaetS: number | null;
  laengsterLaufM: number | null;
}

export const PERSONA_IDS = [
  "mountain_goat",
  "consistency_king",
  "endurance_machine",
  "allrounder",
  "performance_builder",
  "powerhouse",
  "voyager",
  "sprinter",
] as const;
export type PersonaId = (typeof PERSONA_IDS)[number];

export interface Persona {
  id: PersonaId;
  name: string;
  untertitel: string;
  /** nachvollziehbare Begründung aus den eigenen Zahlen */
  begruendung: string[];
  /** Erfüllungsgrad der Regel (≥ 1 = Schwelle erreicht) */
  staerke: number;
  /** alle geprüften Personas mit Erfüllungsgrad (Transparenz) */
  kandidaten: { id: PersonaId; staerke: number }[];
}

export interface WrappedDaten {
  version: number;
  jahr: number;
  vorlaeufig: boolean;
  /** „heute" der Berechnung (Europe/Zurich) */
  heute: string;
  /** letzter berücksichtigter Tag (heute bzw. 31.12.) */
  bis: string;
  zahlen: Jahreszahlen;
  sportarten: SportWert[];
  /** Sportarten mit mindestens einer Aktivität */
  vielfalt: number;
  konstanz: Konstanz;
  rekorde: Rekord[];
  entwicklung: Entwicklung;
  lifetime: Lifetime | null;
  persona: Persona | null;
  hinweise: {
    /** zusammengeführte Doppelaufzeichnungen */
    duplikate: number;
    /** Laufbestzeiten noch nicht für alle Läufe ausgewertet */
    bestzeitenUnvollstaendig: boolean;
  };
}

/* ------------------------------------------------------------------ */
/* Gesundheit — privat                                                 */
/* ------------------------------------------------------------------ */

export interface WrappedGesundheit {
  schlaf: {
    naechte: number;
    mittelDauerS: number;
    mittelScore: number | null;
    besteNacht: { datum: string; score: number } | null;
  } | null;
  ruhepuls: {
    mittel: number;
    tiefster: { datum: string; wert: number };
    /** Mittel der ersten / letzten 30 Tage mit Wert (Entwicklung) */
    anfang: number | null;
    ende: number | null;
    monate: MonatsPunkt[];
  } | null;
  hrv: { mittel: number; monate: MonatsPunkt[] } | null;
  bodyBattery: { mittelMax: number; tageVoll: number; tage: number } | null;
  stress: { mittel: number; ruhigsterMonat: number | null } | null;
  readiness: { mittel: number; tageHoch: number; tage: number } | null;
  schritte: { summe: number; mittelProTag: number; besterTag: { datum: string; wert: number } } | null;
  /** Zusammenhang Trainingsumfang ↔ Erholung (nur |r| ≥ 0.3, n ≥ 15 Wochen) */
  zusammenhang: { metrik: "schlafScore" | "hrv" | "ruhepuls"; r: number; n: number } | null;
}

/** Gesundheitstag (daily_health) */
export interface RohGesundheitsTag {
  datum: string;
  ruhepuls: number | null;
  hrv: number | null;
  stress: number | null;
  bodyBatteryMax: number | null;
  readiness: number | null;
  schritte: number | null;
  schlafDauerS: number | null;
  schlafScore: number | null;
}

/** Nacht (sleep_nights; Aufwachdatum) */
export interface RohNacht {
  datum: string;
  dauerS: number | null;
  score: number | null;
}
