/**
 * Muskel-Erschöpfungsmodell (Heuristik, im UI als Schätzung gekennzeichnet).
 *
 * Jede Einheit erzeugt Last L pro Muskelgruppe; Erholung als exponentieller
 * Abbau Rest(t) = Σ Lᵢ × e^(−Δtᵢ/τ) mit muskelspezifischem τ.
 *
 * Kalibrierung je Athlet (config `koerper`, Selbstauskunft im Fragebogen):
 * wie viele harte Sätze einen Muskel in einer Einheit voll erschöpfen und
 * nach wie vielen Tagen er nach einer harten Einheit wieder voll belastbar
 * ist. Ohne Angaben gelten die Standardwerte unten.
 */

export type MuskelId =
  | "nacken_trapez"
  | "schultern"
  | "hintere_schulter"
  | "brust"
  | "bizeps"
  | "trizeps"
  | "unterarme"
  | "bauch"
  | "seitlicher_rumpf"
  | "unterer_ruecken"
  | "ruecken_mitte"
  | "oberer_ruecken_lat"
  | "gesaess"
  | "quadrizeps"
  | "hamstrings"
  | "adduktoren"
  | "waden"
  | "schienbeine";

export const MUSKELGRUPPEN: { id: MuskelId; name: string; tauH: number }[] = [
  { id: "nacken_trapez", name: "Nacken/Trapez", tauH: 36 },
  { id: "schultern", name: "Schultern", tauH: 36 },
  { id: "hintere_schulter", name: "Hintere Schulter", tauH: 36 },
  { id: "brust", name: "Brust", tauH: 48 },
  { id: "bizeps", name: "Bizeps", tauH: 36 },
  { id: "trizeps", name: "Trizeps", tauH: 36 },
  { id: "unterarme", name: "Unterarme", tauH: 36 },
  { id: "bauch", name: "Bauch", tauH: 36 },
  { id: "seitlicher_rumpf", name: "Seitlicher Rumpf", tauH: 36 },
  { id: "unterer_ruecken", name: "Unterer Rücken", tauH: 48 },
  { id: "ruecken_mitte", name: "Mitte oberer Rücken", tauH: 48 },
  { id: "oberer_ruecken_lat", name: "Lat (breiter Rücken)", tauH: 48 },
  { id: "gesaess", name: "Gesäss", tauH: 48 },
  { id: "quadrizeps", name: "Quadrizeps", tauH: 48 },
  { id: "hamstrings", name: "Hamstrings", tauH: 48 },
  { id: "adduktoren", name: "Adduktoren", tauH: 48 },
  { id: "waden", name: "Waden", tauH: 30 },
  { id: "schienbeine", name: "Schienbeine/Fussheber", tauH: 30 },
];

export const MUSKEL_NAME: Record<MuskelId, string> = Object.fromEntries(
  MUSKELGRUPPEN.map((m) => [m.id, m.name])
) as Record<MuskelId, string>;

const TAU_H: Record<MuskelId, number> = Object.fromEntries(
  MUSKELGRUPPEN.map((m) => [m.id, m.tauH])
) as Record<MuskelId, number>;

/* ------------------------------------------------------------------ */
/* Kalibrierung                                                        */
/* ------------------------------------------------------------------ */

/** Referenz: so viele harte Sätze auf einen Muskel = volle Erschöpfung (Standard) */
export const REFERENZ_HARTE_SAETZE = 10;

/** Ab dieser Einzellast erholt sich ein Muskel langsamer (τ × HOHE_LAST_FAKTOR) */
export const HOHE_LAST = 70;
export const HOHE_LAST_FAKTOR = 1.3;

/** Rest-Erschöpfung, ab der ein Muskel als „voll belastbar" gilt */
export const BELASTBAR_PROZENT = 20;

export interface MuskelKalibrierung {
  /** harte Sätze (nahe am Versagen), die einen Muskel in EINER Einheit voll erschöpfen */
  referenzSaetze: number;
  /** Zeitkonstante τ (h) je Muskel bei normaler Last; sehr hohe Einzellast τ × 1.3 */
  tauH: Record<MuskelId, number>;
}

export const STANDARD_KALIBRIERUNG: MuskelKalibrierung = {
  referenzSaetze: REFERENZ_HARTE_SAETZE,
  tauH: TAU_H,
};

/**
 * Selbstangabe „nach einer harten Einheit nach X Tagen wieder voll
 * belastbar" → τ. Eine harte Einheit liegt über HOHE_LAST, erholt sich also
 * mit τ × 1.3; von 100 % auf BELASTBAR_PROZENT in X Tagen:
 *   100 · e^(−24X / (1.3 τ)) = 20  ⇒  τ = 24X / (1.3 · ln 5)
 */
export function tauAusErholungstagen(tage: number): number {
  return (tage * 24) / (HOHE_LAST_FAKTOR * Math.log(100 / BELASTBAR_PROZENT));
}

/** Kalibrierung aus der Athletenkonfiguration (`koerper`); fehlende Werte = Standard */
export function kalibrierungAus(
  k: { referenzSaetze: number | null; erholungTage: Partial<Record<MuskelId, number>> } | null | undefined
): MuskelKalibrierung {
  const tauH = { ...TAU_H };
  for (const [m, tage] of Object.entries(k?.erholungTage ?? {}) as [MuskelId, number | undefined][]) {
    if (tage != null && tage > 0 && m in tauH) tauH[m] = tauAusErholungstagen(tage);
  }
  return { referenzSaetze: k?.referenzSaetze ?? REFERENZ_HARTE_SAETZE, tauH };
}

/* ------------------------------------------------------------------ */
/* Übungen → Muskeln                                                   */
/* ------------------------------------------------------------------ */

/** Mapping Garmin-Exercise-Key (category) → Muskelgruppen (Haupt 1.0 / Neben 0.4) */
export interface UebungsMapping {
  haupt: MuskelId[];
  neben: MuskelId[];
}

/** Hintere Schulter: Reverse Flys, vorgebeugtes Seitheben, Face Pulls */
const HINTERE_SCHULTER: UebungsMapping = { haupt: ["hintere_schulter", "ruecken_mitte"], neben: ["nacken_trapez"] };

const EXERCISE_MAPPING: Record<string, UebungsMapping> = {
  BENCH_PRESS: { haupt: ["brust"], neben: ["trizeps", "schultern"] },
  INCLINE_BENCH_PRESS: { haupt: ["brust", "schultern"], neben: ["trizeps"] },
  CHEST_PRESS: { haupt: ["brust"], neben: ["trizeps", "schultern"] },
  FLYE: { haupt: ["brust"], neben: ["schultern"] },
  PUSH_UP: { haupt: ["brust", "trizeps"], neben: ["schultern", "bauch"] },
  DIP: { haupt: ["trizeps", "brust"], neben: ["schultern"] },
  TRICEPS_EXTENSION: { haupt: ["trizeps"], neben: [] },
  TRICEP_PRESS: { haupt: ["trizeps"], neben: [] },
  /* Vertikales Ziehen: Lat; Schulterblätter nach unten/hinten → Mitte oberer Rücken, hintere Schulter */
  PULL_UP: { haupt: ["oberer_ruecken_lat", "bizeps"], neben: ["unterarme", "bauch", "ruecken_mitte", "hintere_schulter"] },
  CHIN_UP: { haupt: ["bizeps", "oberer_ruecken_lat"], neben: ["unterarme", "ruecken_mitte"] },
  LAT_PULLDOWN: { haupt: ["oberer_ruecken_lat"], neben: ["bizeps", "ruecken_mitte", "hintere_schulter"] },
  PULLDOWN: { haupt: ["oberer_ruecken_lat"], neben: ["bizeps", "ruecken_mitte", "hintere_schulter"] },
  /* Horizontales Rudern: Lat UND Mitte oberer Rücken (Rhomboiden, mittlerer Trapez) */
  ROW: { haupt: ["oberer_ruecken_lat", "ruecken_mitte"], neben: ["bizeps", "hintere_schulter", "nacken_trapez"] },
  PULLOVER: { haupt: ["oberer_ruecken_lat", "brust"], neben: [] },
  CURL: { haupt: ["bizeps"], neben: ["unterarme"] },
  BICEPS_CURL: { haupt: ["bizeps"], neben: ["unterarme"] },
  WRIST_CURL: { haupt: ["unterarme"], neben: [] },
  SHOULDER_PRESS: { haupt: ["schultern"], neben: ["trizeps", "nacken_trapez"] },
  LATERAL_RAISE: { haupt: ["schultern"], neben: [] },
  FRONT_RAISE: { haupt: ["schultern"], neben: [] },
  REAR_LATERAL_RAISE: HINTERE_SCHULTER,
  REVERSE_FLY: HINTERE_SCHULTER,
  REVERSE_FLYE: HINTERE_SCHULTER,
  FACE_PULL: HINTERE_SCHULTER,
  SHRUG: { haupt: ["nacken_trapez"], neben: ["unterarme"] },
  UPRIGHT_ROW: { haupt: ["schultern", "nacken_trapez"], neben: ["bizeps"] },
  SQUAT: { haupt: ["quadrizeps", "gesaess"], neben: ["hamstrings", "unterer_ruecken", "adduktoren"] },
  LEG_PRESS: { haupt: ["quadrizeps", "gesaess"], neben: ["hamstrings"] },
  LUNGE: { haupt: ["quadrizeps", "gesaess"], neben: ["hamstrings", "adduktoren", "waden"] },
  STEP_UP: { haupt: ["quadrizeps", "gesaess"], neben: ["waden"] },
  DEADLIFT: { haupt: ["unterer_ruecken", "gesaess", "hamstrings"], neben: ["nacken_trapez", "unterarme", "quadrizeps"] },
  ROMANIAN_DEADLIFT: { haupt: ["hamstrings", "gesaess"], neben: ["unterer_ruecken"] },
  LEG_CURL: { haupt: ["hamstrings"], neben: [] },
  LEG_EXTENSION: { haupt: ["quadrizeps"], neben: [] },
  LEG_RAISE: { haupt: ["bauch"], neben: [] },
  HIP_RAISE: { haupt: ["gesaess"], neben: ["hamstrings", "unterer_ruecken"] },
  GLUTE_BRIDGE: { haupt: ["gesaess"], neben: ["hamstrings"] },
  HIP_THRUST: { haupt: ["gesaess"], neben: ["hamstrings"] },
  ADDUCTION: { haupt: ["adduktoren"], neben: [] },
  ABDUCTION: { haupt: ["gesaess"], neben: [] },
  CALF_RAISE: { haupt: ["waden"], neben: [] },
  CALF_PRESS: { haupt: ["waden"], neben: [] },
  PLANK: { haupt: ["bauch", "seitlicher_rumpf"], neben: ["unterer_ruecken", "schultern"] },
  SIDE_PLANK: { haupt: ["seitlicher_rumpf"], neben: ["bauch"] },
  SIT_UP: { haupt: ["bauch"], neben: [] },
  CRUNCH: { haupt: ["bauch"], neben: [] },
  RUSSIAN_TWIST: { haupt: ["seitlicher_rumpf", "bauch"], neben: [] },
  HYPEREXTENSION: { haupt: ["unterer_ruecken"], neben: ["gesaess", "hamstrings"] },
  BACK_EXTENSION: { haupt: ["unterer_ruecken"], neben: ["gesaess", "hamstrings"] },
  GOOD_MORNING: { haupt: ["unterer_ruecken", "hamstrings"], neben: ["gesaess"] },
  CLEAN: { haupt: ["gesaess", "quadrizeps", "nacken_trapez"], neben: ["unterer_ruecken", "waden", "schultern"] },
  SNATCH: { haupt: ["gesaess", "quadrizeps", "schultern"], neben: ["unterer_ruecken", "nacken_trapez"] },
  THRUSTER: { haupt: ["quadrizeps", "schultern"], neben: ["gesaess", "trizeps"] },
  BURPEE: { haupt: ["quadrizeps", "brust"], neben: ["bauch", "schultern", "waden"] },
  FARMERS_CARRY: { haupt: ["unterarme", "nacken_trapez"], neben: ["bauch", "seitlicher_rumpf"] },
};

/** Kein bekannter Muskel: diese Sätze verteilt lastenAusKraft wie die übrige Einheit */
const UNBEKANNT: UebungsMapping = { haupt: [], neben: [] };

/** Übungs-Key → Muskelgruppen; unbekannte Keys per Substring-Heuristik */
export function mappeUebung(exerciseKey: string): UebungsMapping {
  const key = (exerciseKey || "").toUpperCase();
  if (EXERCISE_MAPPING[key]) return EXERCISE_MAPPING[key];
  for (const [k, v] of Object.entries(EXERCISE_MAPPING)) {
    if (key.includes(k)) return v;
  }
  // Substring-Heuristik über Wortbestandteile
  const heuristik: [string, UebungsMapping][] = [
    ["BENCH", EXERCISE_MAPPING.BENCH_PRESS],
    ["CHEST", EXERCISE_MAPPING.CHEST_PRESS],
    ["PUSH", EXERCISE_MAPPING.PUSH_UP],
    ["PULL", EXERCISE_MAPPING.PULL_UP],
    ["ROW", EXERCISE_MAPPING.ROW],
    ["CURL", EXERCISE_MAPPING.CURL],
    ["SQUAT", EXERCISE_MAPPING.SQUAT],
    ["LUNGE", EXERCISE_MAPPING.LUNGE],
    ["DEADLIFT", EXERCISE_MAPPING.DEADLIFT],
    ["CALF", EXERCISE_MAPPING.CALF_RAISE],
    ["PLANK", EXERCISE_MAPPING.PLANK],
    ["CORE", EXERCISE_MAPPING.PLANK],
    ["AB", EXERCISE_MAPPING.CRUNCH],
    ["SHOULDER", EXERCISE_MAPPING.SHOULDER_PRESS],
    ["TRICEP", EXERCISE_MAPPING.TRICEPS_EXTENSION],
    ["LEG", EXERCISE_MAPPING.LEG_PRESS],
    ["HIP", EXERCISE_MAPPING.HIP_RAISE],
    ["BACK", EXERCISE_MAPPING.BACK_EXTENSION],
  ];
  for (const [sub, m] of heuristik) {
    if (key.includes(sub)) return m;
  }
  // Unbekannt: keine erfundene Last — lastenAusKraft verteilt solche Sätze
  return UNBEKANNT;
}

export type Lasten = Partial<Record<MuskelId, number>>;

export interface KraftSatz {
  /** Übung (genauer Garmin-Name, sonst Kategorie) — Bezug für die relative Intensität */
  uebungKey: string;
  /** Garmin-Kategorie für die Muskel-Zuordnung; fehlt sie, zählt uebungKey */
  kategorie?: string | null;
  saetze: number;
  wdh: number | null;
  gewichtKg: number | null;
  /** Dauer des Satzes (s) — trennt echte Sätze ohne gezählte Wiederholungen von Phantomsätzen */
  dauerS?: number | null;
}

/**
 * Muskel-Zuordnung einer Garmin-Übung: ein bekannter genauer Name hat
 * Vorrang, sonst die Kategorie (robuster als eine Namens-Heuristik —
 * z. B. OVERHEAD_TRICEPS_EXTENSION, BENCH_DIP → Kategorie TRICEPS_EXTENSION).
 */
export function mappeGarminUebung(name: string | null | undefined, kategorie: string | null | undefined): UebungsMapping {
  const n = (name ?? "").toUpperCase();
  if (n && EXERCISE_MAPPING[n]) return EXERCISE_MAPPING[n];
  const ausNamen = mappingAusGarminNamen(n, (kategorie ?? "").toUpperCase());
  if (ausNamen) return ausNamen;
  if (kategorie && kategorie.toUpperCase() !== "UNKNOWN") return mappeUebung(kategorie);
  return mappeUebung(n);
}

/**
 * Genaue Garmin-Namen, deren Kategorie die Muskeln zu eng oder falsch fasst:
 *  - Dips: Garmin führt alle unter TRICEPS_EXTENSION — Barren-Dips
 *    (BODY_WEIGHT_DIP, WEIGHTED_DIP, …) belasten Trizeps UND Brust,
 *    Bank-Dips vor allem den Trizeps.
 *  - Reverse Flys (Kategorie FLYE) und vorgebeugtes Seitheben (LATERAL_RAISE)
 *    treffen die hintere Schulter, nicht Brust bzw. seitliche Schulter.
 *  - Rudern (ROW): Face Pulls → hintere Schulter; weiter Griff → mehr Mitte
 *    oberer Rücken und hintere Schulter, weniger Lat; vorgebeugt → unterer
 *    Rücken hält.
 *  - Varianten mit eigenem Namen in einer breiteren Kategorie: Latzug mit
 *    jedem Griff (PULL_UP), Schrägbank/Multipresse schräg (BENCH_PRESS),
 *    Hammer-Curls (CURL), Beinstrecker und Beinpresse.
 */
function mappingAusGarminNamen(n: string, kategorie: string): UebungsMapping | null {
  const teile = n.split("_");
  if (n.includes("LEG_EXTENSION")) return EXERCISE_MAPPING.LEG_EXTENSION;
  if (n.includes("LEG_PRESS")) return EXERCISE_MAPPING.LEG_PRESS;
  if (teile.includes("PULLDOWN")) return EXERCISE_MAPPING.LAT_PULLDOWN;
  if (teile.includes("PULLOVER")) return EXERCISE_MAPPING.PULLOVER;
  if (kategorie === "BENCH_PRESS" && teile.includes("INCLINE")) return EXERCISE_MAPPING.INCLINE_BENCH_PRESS;
  if (kategorie === "CURL" && teile.includes("HAMMER")) return { haupt: ["bizeps", "unterarme"], neben: [] };
  if (teile.includes("DIP")) {
    return teile.includes("BENCH") || teile.includes("TABLETOP")
      ? { haupt: ["trizeps"], neben: ["brust", "schultern"] }
      : EXERCISE_MAPPING.DIP;
  }
  const hinten = teile.includes("REAR") || teile.includes("REVERSE");
  if (kategorie === "FLYE" && hinten) return HINTERE_SCHULTER;
  if (kategorie === "LATERAL_RAISE" && (hinten || (teile.includes("BENT") && teile.includes("OVER")))) {
    return HINTERE_SCHULTER;
  }
  if (kategorie === "ROW") {
    if (teile.includes("FACE") && teile.includes("PULL")) return HINTERE_SCHULTER;
    if (teile.includes("WIDE")) {
      return { haupt: ["ruecken_mitte", "hintere_schulter"], neben: ["oberer_ruecken_lat", "bizeps", "nacken_trapez"] };
    }
    const vorgebeugt =
      (teile.includes("BENT") && teile.includes("OVER")) || teile.includes("BARBELL") || teile.includes("PENDLAY") || n.includes("T_BAR");
    if (vorgebeugt) {
      return { haupt: EXERCISE_MAPPING.ROW.haupt, neben: [...EXERCISE_MAPPING.ROW.neben, "unterer_ruecken"] };
    }
  }
  return null;
}

/** Zeile aus strength_sets → Satz für lastenAusKraft (genauer Name + Kategorie) */
export function kraftSatzAusZeile(s: {
  uebungName: string;
  garminName?: string | null;
  saetze: number | null;
  wdh: number | null;
  gewichtKg: number | null;
  dauerS?: number | null;
}): KraftSatz {
  return {
    uebungKey: s.garminName || s.uebungName,
    kategorie: s.uebungName,
    saetze: s.saetze || 1,
    wdh: s.wdh,
    gewichtKg: s.gewichtKg,
    ...(s.dauerS != null ? { dauerS: s.dauerS } : {}),
  };
}

/** Übungsname wie in Garmin: genauer Name vor Kategorie, lesbar („Overhead Triceps Extension") */
export function uebungAnzeigeName(garminName: string | null | undefined, uebungName: string): string {
  const roh = (garminName || uebungName || "").trim();
  if (!roh || roh.toUpperCase() === "UNKNOWN") return "Unbekannte Übung";
  return roh
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
}

/** Mindestdauer eines echten Satzes ohne gezählte Wiederholungen (Taste gedrückt, Uhr zählte nicht) */
const SATZ_MIN_S = 15;

/**
 * Wiederholungsbereich → Ermüdungsanteil eines Satzes. Sätze nahe am
 * Versagen ermüden zwischen etwa 4 und 25 Wiederholungen gleich stark
 * (ein 22er-Satz Latzug bis zum Versagen ist ein harter Satz). Schwere
 * Dreier ermüden den Muskel etwas weniger, sehr hohe Wiederholungszahlen
 * sind meist Zusatz- oder Aufwärmarbeit.
 */
function wiederholungsFaktor(wdh: number | null, dauerS?: number | null): number {
  if (wdh != null && wdh <= 0) {
    // An Maschinen zählt die Uhr oft keine Wiederholungen. Ein Satz mit
    // Dauer ist trotzdem ein Satz; ohne Dauer ist es ein Phantomsatz.
    return dauerS != null && dauerS >= SATZ_MIN_S ? 1 : 0;
  }
  const w = wdh ?? 8;
  if (w <= 3) return 0.8;
  if (w <= 25) return 1;
  if (w <= 40) return 0.85;
  return 0.7;
}

function mappingVon(s: KraftSatz): UebungsMapping {
  return s.kategorie !== undefined ? mappeGarminUebung(s.uebungKey, s.kategorie) : mappeUebung(s.uebungKey);
}

/** Verteilung EINES harten Satzes auf die Muskeln (Haupt 1.0, Neben 0.4) — für unbekannte Sätze */
export type SatzProfil = Lasten;

/**
 * Last aus Krafttraining, gemessen in HARTEN SÄTZEN pro Muskelgruppe.
 *
 * Vorher wurde die reine Tonnage (Sätze × Wdh × kg) gewertet. Das
 * verzerrt systematisch zugunsten der Beine: drei Sätze Kniebeugen mit
 * 200 kg ergeben 5000 kg, sechs harte Sätze Curls mit 18 kg nur 780 kg —
 * die Arme landeten dadurch bei ~3 % Erschöpfung, obwohl sie am Anschlag
 * trainiert wurden. Kilogramm sind über Übungen hinweg schlicht nicht
 * vergleichbar.
 *
 * Deshalb zählt hier, was die Sportwissenschaft als Dosis verwendet: die
 * Zahl der harten Sätze je Muskelgruppe. Jeder Satz trägt gleich viel bei,
 * skaliert nur mit
 *   - Intensität: Gewicht relativ zum schwersten Satz DERSELBEN Übung in
 *     dieser Einheit — so zählen Aufwärmsätze wenig, ohne dass man
 *     absolute Gewichte über Übungen hinweg vergleichen müsste,
 *   - Wiederholungsbereich (siehe oben).
 *
 * Sätze ohne bekannte Übung (Garmin: UNKNOWN) zählen wie ein typischer Satz
 * dieser Einheit (`unbekanntProfil`, Standard: Profil der erkannten Sätze) —
 * früher landeten sie alle auf Bauch und unterem Rücken.
 *
 * Haupt 1.0 / Neben 0.4 bleibt. Ergebnis: Last ~0–110 pro Muskel.
 */
export function lastenAusKraft(
  saetze: KraftSatz[],
  koerpergewichtKg: number,
  referenzSaetze = REFERENZ_HARTE_SAETZE,
  opts: { unbekanntProfil?: SatzProfil | null } = {}
): Lasten {
  /* Topgewicht je Übung — Bezugspunkt für die relative Intensität.
     Körpergewichtsübungen bekommen einen Ersatzwert, damit sie
     untereinander vergleichbar bleiben (alle Sätze gleich schwer). */
  const ersatzgewicht = Math.max(1, koerpergewichtKg * 0.6);
  const topGewicht = new Map<string, number>();
  for (const s of saetze) {
    const key = (s.uebungKey || "").toUpperCase();
    const g = s.gewichtKg != null && s.gewichtKg > 0 ? s.gewichtKg : ersatzgewicht;
    topGewicht.set(key, Math.max(topGewicht.get(key) ?? 0, g));
  }

  const proSatz = 100 / Math.max(1, referenzSaetze);
  const lasten: Lasten = {};
  let erkannt = 0;
  let unbekannt = 0;
  for (const s of saetze) {
    const key = (s.uebungKey || "").toUpperCase();
    const mapping = mappingVon(s);
    const g = s.gewichtKg != null && s.gewichtKg > 0 ? s.gewichtKg : ersatzgewicht;
    const spitze = topGewicht.get(key) ?? g;
    const relativ = spitze > 0 ? g / spitze : 1;
    // < 40 % des Topgewichts = Aufwärmen (zählt kaum), ab 90 % voll
    const intensitaet = Math.min(1, Math.max(0.15, (relativ - 0.4) / 0.5));
    const beitrag = (s.saetze || 1) * proSatz * intensitaet * wiederholungsFaktor(s.wdh, s.dauerS);
    if (beitrag <= 0) continue;
    if (mapping.haupt.length === 0 && mapping.neben.length === 0) {
      unbekannt += beitrag;
      continue;
    }
    erkannt += beitrag;
    for (const m of mapping.haupt) {
      lasten[m] = (lasten[m] ?? 0) + beitrag;
    }
    for (const m of mapping.neben) {
      lasten[m] = (lasten[m] ?? 0) + beitrag * 0.4;
    }
  }
  if (unbekannt > 0) {
    // Profil eines typischen Satzes: aus dem Plan, sonst aus den erkannten Sätzen
    const profil: SatzProfil | null =
      opts.unbekanntProfil ??
      (erkannt > 0
        ? Object.fromEntries(Object.entries(lasten).map(([m, l]) => [m, (l as number) / erkannt]))
        : null);
    if (profil) {
      for (const [m, w] of Object.entries(profil) as [MuskelId, number][]) {
        lasten[m] = (lasten[m] ?? 0) + unbekannt * w;
      }
    }
  }
  // Deckeln: eine einzelne Einheit erschöpft maximal "sehr hoch"
  for (const k of Object.keys(lasten) as MuskelId[]) {
    lasten[k] = Math.min(110, lasten[k] as number);
  }
  return lasten;
}

/**
 * Hat die Einheit Sätze mit erkannten Übungen (Muskel-Zuordnung bekannt,
 * Wiederholungen nicht 0)? Dann zählen die gemessenen Sätze — eine manuelle
 * Vorlage gilt nur für Einheiten ohne brauchbare Übungsdetails.
 */
export function hatErkannteSaetze(saetze: KraftSatz[]): boolean {
  return saetze.some((s) => mappingVon(s).haupt.length > 0 && wiederholungsFaktor(s.wdh, s.dauerS) > 0);
}

/* ------------------------------------------------------------------ */
/* Geplante Übungen (Zielplan: Bodyweight, RS-Trainingssystem)         */
/* ------------------------------------------------------------------ */

/** Übung einer geplanten Einheit, für die Body-Map aufgelöst */
export interface PlanUebung {
  /** Arbeitssätze (geplant bzw. gewohnt) */
  saetze: number;
  haupt: MuskelId[];
  neben: MuskelId[];
  /** Anteil eines harten Satzes (Halteübungen im Mobility-Block: 0.5); Standard 1 */
  faktor?: number;
}

const harteSaetze = (u: PlanUebung) => Math.max(1, u.saetze || 1) * (u.faktor ?? 1);

/** Harte Sätze je Muskel aus geplanten Übungen (Haupt 1.0, Neben 0.4), normiert auf referenzSaetze */
export function lastenAusPlan(uebungen: PlanUebung[], referenzSaetze = REFERENZ_HARTE_SAETZE): Lasten {
  const saetze: Partial<Record<MuskelId, number>> = {};
  for (const u of uebungen) {
    const n = harteSaetze(u);
    for (const m of u.haupt) saetze[m] = (saetze[m] ?? 0) + n;
    for (const m of u.neben) saetze[m] = (saetze[m] ?? 0) + 0.4 * n;
  }
  const lasten: Lasten = {};
  for (const [m, x] of Object.entries(saetze) as [MuskelId, number][]) {
    lasten[m] = Math.min(110, (x / Math.max(1, referenzSaetze)) * 100);
  }
  return lasten;
}

/** Profil eines typischen Satzes aus geplanten Übungen (Summe der Sätze = 1) */
export function satzProfilAusPlan(uebungen: PlanUebung[]): SatzProfil | null {
  const gesamt = uebungen.reduce((s, u) => s + harteSaetze(u), 0);
  if (gesamt <= 0) return null;
  const profil: SatzProfil = {};
  for (const u of uebungen) {
    const n = harteSaetze(u);
    for (const m of u.haupt) profil[m] = (profil[m] ?? 0) + n / gesamt;
    for (const m of u.neben) profil[m] = (profil[m] ?? 0) + (0.4 * n) / gesamt;
  }
  return profil;
}

/**
 * Muskel-Last einer Kraft-Einheit — EINE Regel für Detailseite,
 * Muskelstatus und Neuberechnung:
 *  1. erkannte Sätze von Garmin → Ableitung aus den Sätzen (eine früher
 *     gespeicherte Vorlage wird dann ignoriert, sie würde z. B. bei einem
 *     Pull-Tag mit Trizeps-Übungen den Trizeps verschweigen); unbekannte
 *     Sätze zählen wie ein typischer Satz der geplanten Einheit bzw. der
 *     erkannten Sätze,
 *  2. sonst manuelle Vorlage,
 *  3. sonst die geplante Einheit, der die Aktivität zugeordnet ist (`plan`),
 *  4. sonst der Ersatz (Standard: Ganzkörper aus TRIMP — nur, wenn die
 *     Aufzeichnung wirklich ein Krafttraining ist, `ganzkoerperErsatz`).
 */
export interface KrafteinheitInput {
  saetze: KraftSatz[];
  template: string | null | undefined;
  /** Intensität für Vorlage und Ganzkörper-Ersatz */
  trimp: number;
  koerpergewichtKg: number;
  /** harte Sätze = volle Erschöpfung (Kalibrierung des Athleten) */
  referenzSaetze?: number;
  /** Übungen der zugeordneten geplanten Einheit(en) */
  plan?: PlanUebung[] | null;
  /** ohne Sätze, Vorlage und Plan */
  ersatz?: () => Lasten;
  /** Ganzkörper-Schätzung, wenn gar nichts bekannt ist (Standard: ja) */
  ganzkoerperErsatz?: boolean;
}

/** Woher die Muskel-Last einer Einheit stammt (Hinweis auf der Detailseite) */
export type MuskelQuelle = "saetze" | "vorlage" | "plan" | "ersatz" | "ganzkoerper" | "ausdauer" | "keine";

export function quelleKrafteinheit(e: Pick<KrafteinheitInput, "saetze" | "template" | "plan" | "ersatz" | "ganzkoerperErsatz">): MuskelQuelle {
  if (hatErkannteSaetze(e.saetze)) return "saetze";
  if (e.template) return "vorlage";
  if (e.plan && e.plan.length > 0) return "plan";
  if (e.ersatz) return "ersatz";
  return e.ganzkoerperErsatz === false ? "keine" : "ganzkoerper";
}

export function lastenKrafteinheit(e: KrafteinheitInput): Lasten {
  const ref = e.referenzSaetze ?? REFERENZ_HARTE_SAETZE;
  const plan = e.plan && e.plan.length > 0 ? e.plan : null;
  switch (quelleKrafteinheit(e)) {
    case "saetze":
      return lastenAusKraft(e.saetze, e.koerpergewichtKg, ref, {
        unbekanntProfil: plan ? satzProfilAusPlan(plan) : null,
      });
    case "vorlage":
      return lastenAusTemplate(e.template as string, e.trimp);
    case "plan":
      return lastenAusPlan(plan as PlanUebung[], ref);
    case "ersatz":
      return (e.ersatz as () => Lasten)();
    case "ganzkoerper":
      return lastenAusTemplate("ganzkoerper", e.trimp);
    default:
      return {};
  }
}

/**
 * Manuelle Muskel-Templates für Gym-Einheiten ohne (brauchbare)
 * Übungsdetails. Gewichte 0–1 relativ zum Hauptmuskel; werden mit der
 * Einheiten-Intensität skaliert.
 */
export const MUSKEL_TEMPLATES: {
  id: string;
  name: string;
  gewichte: Partial<Record<MuskelId, number>>;
}[] = [
  {
    id: "oberkoerper_push",
    name: "Oberkörper Push",
    gewichte: { brust: 1.0, trizeps: 0.7, schultern: 0.7, bauch: 0.2 },
  },
  {
    id: "oberkoerper_pull",
    name: "Oberkörper Pull",
    gewichte: {
      oberer_ruecken_lat: 1.0,
      ruecken_mitte: 0.8,
      bizeps: 0.7,
      hintere_schulter: 0.5,
      nacken_trapez: 0.4,
      unterarme: 0.3,
    },
  },
  {
    id: "beine",
    name: "Beine",
    gewichte: {
      quadrizeps: 1.0,
      gesaess: 0.9,
      hamstrings: 0.8,
      waden: 0.6,
      adduktoren: 0.4,
    },
  },
  {
    id: "ganzkoerper",
    name: "Ganzkörper",
    gewichte: {
      brust: 0.6,
      oberer_ruecken_lat: 0.6,
      schultern: 0.5,
      quadrizeps: 0.6,
      gesaess: 0.5,
      hamstrings: 0.4,
      bizeps: 0.4,
      trizeps: 0.4,
      bauch: 0.4,
    },
  },
  {
    id: "core",
    name: "Core",
    gewichte: { bauch: 1.0, seitlicher_rumpf: 0.8, unterer_ruecken: 0.6 },
  },
];

const TEMPLATE_MAP = Object.fromEntries(MUSKEL_TEMPLATES.map((t) => [t.id, t]));

export const MUSKEL_TEMPLATE_NAME: Record<string, string> = Object.fromEntries(
  MUSKEL_TEMPLATES.map((t) => [t.id, t.name])
);

/**
 * Last aus einem manuellen Template: Gewichte × Intensität (aus TRIMP der
 * Einheit, geklemmt), sodass der Hauptmuskel ~50–85 erreicht.
 */
export function lastenAusTemplate(templateId: string, trimp: number): Lasten {
  const t = TEMPLATE_MAP[templateId];
  if (!t) return {};
  const intensitaet = Math.min(85, Math.max(35, trimp || 45));
  const lasten: Lasten = {};
  for (const [m, w] of Object.entries(t.gewichte) as [MuskelId, number][]) {
    lasten[m] = Math.min(110, w * intensitaet);
  }
  return lasten;
}

/* ------------------------------------------------------------------ */
/* Ausdauer                                                            */
/* ------------------------------------------------------------------ */

export interface LaufLastInput {
  trimp: number;
  hmAuf: number;
  hmAb: number;
  distanzM: number;
  /** Lauf mit Zusatzlast (Rucksack/Weste) */
  mitZusatzlast: boolean;
}

/**
 * Last aus Läufen: Beinmuskulatur gewichtet nach TRIMP; Hm-Anteil verschiebt
 * Richtung Waden+Gesäss (bergauf) bzw. Quadrizeps (bergab, exzentrisch).
 * Läufe mit Zusatzlast (Rucksack/Weste) belasten zusätzlich Trapez/unteren Rücken/Rumpf.
 */
export function lastenAusLauf(inp: LaufLastInput): Lasten {
  if (inp.trimp <= 0) return {};
  // Basisgewichte flacher Lauf
  const basis: Lasten = {
    waden: 0.5,
    quadrizeps: 0.42,
    hamstrings: 0.38,
    gesaess: 0.33,
    adduktoren: 0.18, // inkl. Hüftbeuger-Anteil
    schienbeine: 0.22,
    bauch: 0.08,
    unterer_ruecken: 0.08,
  };
  const km = Math.max(0.5, inp.distanzM / 1000);
  const aufProKm = inp.hmAuf / km;
  const abProKm = inp.hmAb / km;
  // Hügelfaktor: ab ~25 Hm/km deutlich spürbar
  const bergauf = Math.min(1, aufProKm / 50);
  const bergab = Math.min(1, abProKm / 50);
  basis.waden = (basis.waden ?? 0) + 0.35 * bergauf;
  basis.gesaess = (basis.gesaess ?? 0) + 0.3 * bergauf;
  basis.quadrizeps = (basis.quadrizeps ?? 0) + 0.45 * bergab; // exzentrisch
  if (inp.mitZusatzlast) zusatzlast(basis);
  // Skala: TRIMP 100 ≈ fordernder Lauf → Hauptmuskeln ~50–60 Last
  return skaliere(basis, inp.trimp * 1.15);
}

/** Rucksack/Weste: Trapez, unterer Rücken, Rumpf halten die Last */
function zusatzlast(basis: Lasten): void {
  basis.nacken_trapez = (basis.nacken_trapez ?? 0) + 0.3;
  basis.unterer_ruecken = (basis.unterer_ruecken ?? 0) + 0.25;
  basis.bauch = (basis.bauch ?? 0) + 0.15;
  basis.seitlicher_rumpf = (basis.seitlicher_rumpf ?? 0) + 0.15;
}

function skaliere(basis: Lasten, faktor: number): Lasten {
  const lasten: Lasten = {};
  if (faktor <= 0) return lasten;
  for (const [k, v] of Object.entries(basis) as [MuskelId, number][]) {
    lasten[k] = Math.min(110, v * faktor);
  }
  return lasten;
}

/** Ausdauersportarten mit eigenem Muskelprofil (Laufen: lastenAusLauf) */
export type AusdauerArt =
  | "lauf"
  | "gehen"
  | "velo"
  | "ski_alpin"
  | "skitour"
  | "langlauf"
  | "schwimmen"
  | "rudern"
  | "crosstrainer"
  | "treppe";

/**
 * Garmin-Aktivitätstyp → Ausdauerart; null = keine Muskel-Last (Yoga,
 * Atemübungen, unbekannte Typen — lieber nichts als geraten). Früher galt
 * jede Aktivität über 500 m als Lauf, auch Velo, Ski und Schwimmen.
 */
export function ausdauerArt(typ: string | null | undefined): AusdauerArt | null {
  const t = (typ ?? "").toLowerCase();
  if (!t) return null;
  if (t.includes("cross_country_ski") || t.includes("skate_ski")) return "langlauf";
  if (t.includes("backcountry") || t.includes("skitour") || t.includes("ski_touring")) return "skitour";
  if (t.includes("resort_ski") || t.includes("resort_snowboard") || t.includes("downhill_ski") || t.includes("snowboard")) return "ski_alpin";
  if (t.includes("running")) return "lauf";
  if (t.includes("swim")) return "schwimmen";
  if (t.includes("rowing") || t.includes("paddl") || t.includes("kayak")) return "rudern";
  if (t.includes("elliptical")) return "crosstrainer";
  if (t.includes("stair") || t.includes("floor_climb")) return "treppe";
  if (t.includes("cycling") || t.includes("biking") || t.includes("bike") || t.includes("virtual_ride")) return "velo";
  if (t.includes("hiking") || t.includes("walking") || t.includes("mountaineering")) return "gehen";
  return null;
}

/**
 * Grundprofile je Sportart (Anteil am TRIMP) und Skalenfaktor. Velo und
 * Crosstrainer sind rein konzentrisch und ermüden die Muskeln weniger als
 * Laufen; ein Skitag hat viel Liftzeit (TRIMP überschätzt die Muskelarbeit
 * nicht, aber die Belastung ist isometrisch und kurz) — Selbstauskunft
 * „Beine ca. 1 Tag".
 */
const AUSDAUER_PROFIL: Record<Exclude<AusdauerArt, "lauf">, { basis: Lasten; skala: number }> = {
  gehen: {
    basis: { waden: 0.3, quadrizeps: 0.22, hamstrings: 0.2, gesaess: 0.25, schienbeine: 0.15, adduktoren: 0.1 },
    skala: 1.15,
  },
  velo: {
    basis: { quadrizeps: 0.55, gesaess: 0.35, hamstrings: 0.22, waden: 0.18, adduktoren: 0.1 },
    skala: 0.8,
  },
  ski_alpin: {
    basis: {
      quadrizeps: 0.55,
      gesaess: 0.3,
      adduktoren: 0.3,
      hamstrings: 0.2,
      schienbeine: 0.2,
      waden: 0.1,
      bauch: 0.12,
      seitlicher_rumpf: 0.12,
    },
    skala: 0.65,
  },
  skitour: {
    basis: {
      quadrizeps: 0.45,
      gesaess: 0.4,
      waden: 0.3,
      hamstrings: 0.25,
      adduktoren: 0.2,
      schienbeine: 0.15,
      bauch: 0.1,
      unterer_ruecken: 0.1,
    },
    skala: 0.9,
  },
  langlauf: {
    basis: {
      quadrizeps: 0.35,
      gesaess: 0.35,
      oberer_ruecken_lat: 0.35,
      trizeps: 0.3,
      waden: 0.25,
      hamstrings: 0.2,
      adduktoren: 0.2,
      schultern: 0.2,
      bauch: 0.2,
    },
    skala: 0.8,
  },
  schwimmen: {
    basis: {
      oberer_ruecken_lat: 0.5,
      schultern: 0.4,
      trizeps: 0.3,
      brust: 0.25,
      hintere_schulter: 0.2,
      bauch: 0.12,
      unterer_ruecken: 0.08,
      quadrizeps: 0.08,
      waden: 0.06,
    },
    skala: 0.9,
  },
  rudern: {
    basis: {
      oberer_ruecken_lat: 0.4,
      ruecken_mitte: 0.35,
      quadrizeps: 0.35,
      gesaess: 0.3,
      hamstrings: 0.25,
      bizeps: 0.15,
      unterer_ruecken: 0.15,
      hintere_schulter: 0.12,
      unterarme: 0.12,
    },
    skala: 0.9,
  },
  crosstrainer: {
    basis: { quadrizeps: 0.35, gesaess: 0.3, hamstrings: 0.15, waden: 0.15, adduktoren: 0.08, schultern: 0.05, bauch: 0.05 },
    skala: 0.8,
  },
  treppe: {
    basis: { quadrizeps: 0.45, gesaess: 0.45, waden: 0.3, hamstrings: 0.15 },
    skala: 0.9,
  },
};

/** Last aus einer Ausdauereinheit — Profil je Sportart, skaliert mit TRIMP */
export function lastenAusAusdauer(art: AusdauerArt, inp: LaufLastInput): Lasten {
  if (art === "lauf") return lastenAusLauf(inp);
  if (inp.trimp <= 0) return {};
  const p = AUSDAUER_PROFIL[art];
  const basis: Lasten = { ...p.basis };
  const km = Math.max(0.5, inp.distanzM / 1000);
  if (art === "gehen" || art === "skitour") {
    // Wandern: Hm/km sind höher als beim Laufen — ab ~100 Hm/km voll
    const bergauf = Math.min(1, inp.hmAuf / km / 100);
    const bergab = Math.min(1, inp.hmAb / km / 100);
    basis.waden = (basis.waden ?? 0) + 0.25 * bergauf;
    basis.gesaess = (basis.gesaess ?? 0) + 0.3 * bergauf;
    basis.quadrizeps = (basis.quadrizeps ?? 0) + 0.1 * bergauf + (art === "gehen" ? 0.4 * bergab : 0);
  }
  if (art === "velo") {
    // Steigungen: mehr Gesäss und Quadrizeps (ab ~20 Hm/km)
    const bergauf = Math.min(1, inp.hmAuf / km / 20);
    basis.gesaess = (basis.gesaess ?? 0) + 0.15 * bergauf;
    basis.quadrizeps = (basis.quadrizeps ?? 0) + 0.1 * bergauf;
  }
  if (inp.mitZusatzlast && (art === "gehen" || art === "skitour")) zusatzlast(basis);
  return skaliere(basis, inp.trimp * p.skala);
}

/* ------------------------------------------------------------------ */
/* Erholung                                                            */
/* ------------------------------------------------------------------ */

export interface LastEreignis {
  /** Zeitpunkt der Einheit (ms epoch) */
  zeitpunktMs: number;
  lasten: Lasten;
}

function tauFuer(m: MuskelId, last: number, kal: MuskelKalibrierung): number {
  return kal.tauH[m] * (last >= HOHE_LAST ? HOHE_LAST_FAKTOR : 1);
}

/**
 * Rest-Erschöpfung pro Muskel zum Zeitpunkt `jetztMs`:
 * Rest = Σ Lᵢ × e^(−Δtᵢ/τ), τ muskelspezifisch (Kalibrierung); nach sehr
 * hoher Einzellast (≥ 70) τ × 1.3. Ergebnis auf 0–100 % geklemmt.
 */
export function restErschoepfung(
  ereignisse: LastEreignis[],
  jetztMs: number,
  kal: MuskelKalibrierung = STANDARD_KALIBRIERUNG
): Record<MuskelId, number> {
  const rest = {} as Record<MuskelId, number>;
  for (const m of MUSKELGRUPPEN) rest[m.id] = 0;

  for (const e of ereignisse) {
    const dtH = (jetztMs - e.zeitpunktMs) / 3_600_000;
    if (dtH < 0) continue;
    for (const [k, last] of Object.entries(e.lasten) as [MuskelId, number][]) {
      if (!last || !(k in rest)) continue;
      rest[k] += last * Math.exp(-dtH / tauFuer(k, last, kal));
    }
  }
  for (const m of MUSKELGRUPPEN) {
    rest[m.id] = Math.min(100, Math.max(0, rest[m.id]));
  }
  return rest;
}

/**
 * Stunden, bis jeder Muskel ≤ zielProzent ist („voll belastbar") — mit
 * denselben Ereignissen und τ wie die Karte (früher eine eigene Formel ohne
 * den Faktor für hohe Last, die zu früh „belastbar" meldete).
 */
export function belastbarInStunden(
  ereignisse: LastEreignis[],
  jetztMs: number,
  kal: MuskelKalibrierung = STANDARD_KALIBRIERUNG,
  zielProzent = BELASTBAR_PROZENT
): Record<MuskelId, number> {
  const terme = new Map<MuskelId, { wert: number; tau: number }[]>();
  for (const e of ereignisse) {
    const dtH = (jetztMs - e.zeitpunktMs) / 3_600_000;
    if (dtH < 0) continue;
    for (const [k, last] of Object.entries(e.lasten) as [MuskelId, number][]) {
      if (!last || !(k in kal.tauH)) continue;
      const tau = tauFuer(k, last, kal);
      const liste = terme.get(k) ?? [];
      liste.push({ wert: last * Math.exp(-dtH / tau), tau });
      terme.set(k, liste);
    }
  }
  const ergebnis = {} as Record<MuskelId, number>;
  for (const m of MUSKELGRUPPEN) {
    const liste = terme.get(m.id) ?? [];
    const summe = (h: number) => liste.reduce((s, t) => s + t.wert * Math.exp(-h / t.tau), 0);
    let h = 0;
    // stündlich vorwärts (höchstens 14 Tage) — die Summe fällt monoton
    while (Math.min(100, summe(h)) > zielProzent && h < 14 * 24) h++;
    ergebnis[m.id] = h;
  }
  return ergebnis;
}

export type ErschoepfungsStufe = "frisch" | "leicht" | "belastet" | "erschoepft";

/**
 * Stufen der Rest-Erschöpfung mit klar getrennten Ampelfarben
 * (Grün · Gelb · Orange · Rot). Bewusst Stufen statt Verlauf: Ein
 * belasteter Muskel soll sich auf einen Blick von einem leicht belasteten
 * unterscheiden. „frisch" deckt sich mit „voll belastbar" (≤ 20 %).
 */
export const ERSCHOEPFUNGS_STUFEN: readonly {
  id: ErschoepfungsStufe;
  label: string;
  /** Obergrenze in Prozent (einschliesslich) */
  bis: number;
  farbe: string;
}[] = [
  { id: "frisch", label: "frisch", bis: 20, farbe: "#4fae6b" },
  { id: "leicht", label: "leicht", bis: 50, farbe: "#e2c14b" },
  { id: "belastet", label: "belastet", bis: 80, farbe: "#e48a3e" },
  { id: "erschoepft", label: "erschöpft", bis: 100, farbe: "#e05a50" },
];

/** Stufe für eine Rest-Erschöpfung 0–100 % */
export function erschoepfungsStufe(prozent: number): (typeof ERSCHOEPFUNGS_STUFEN)[number] {
  const p = Number.isFinite(prozent) ? Math.min(100, Math.max(0, prozent)) : 0;
  return ERSCHOEPFUNGS_STUFEN.find((s) => p <= s.bis) ?? ERSCHOEPFUNGS_STUFEN[ERSCHOEPFUNGS_STUFEN.length - 1];
}

/** Ampelfarbe der Stufe für eine Rest-Erschöpfung 0–100 % */
export function erschoepfungFarbe(prozent: number): string {
  return erschoepfungsStufe(prozent).farbe;
}
