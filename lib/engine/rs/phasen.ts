/**
 * RS-Trainingssystem (Joël, features.rsTrainingssystem) — übernommen aus
 * bien187/garmin-hub-joel (lib/engine/phasen.ts, Stand 2b0cf79), inhaltlich unverändert.
 */
import { addTage } from "@/lib/format";
import { athlet } from "@/config/athlet";
/**
 * Periodisierung 11.11.2026 – 15.02.2027 (RS-Eintritt als Stingersoldat).
 *
 * Die Phase gibt Obergrenzen vor (Laufminuten, Gehdauer, Rucksacklast,
 * Mobility-Dauer). Ob eine Woche tatsächlich steigert, entscheidet nicht das
 * Datum, sondern die Verträglichkeitsprüfung (lib/engine/vertraeglichkeit.ts):
 * Beschwerden, Regeneration und absolvierte Einheiten.
 */

export interface Bereich {
  von: number;
  bis: number;
}

export interface Phase {
  nr: 1 | 2 | 3 | 4 | 5;
  name: string;
  /** ISO, inklusiv */
  von: string;
  /** ISO, inklusiv */
  bis: string;
  fokus: string;
  /** Samstag-Lauf in Minuten (Gesamtdauer inkl. Gehpausen) */
  laufMin: Bereich;
  /** Sonntag Wandern/Marsch in Minuten */
  gehMin: Bereich;
  /** Höchste Rucksacklast dieser Phase (kg); 0 = ohne Last */
  rucksackKgMax: number;
  /** Mittwoch Grundlagenausdauer (Ergometer/Crosstrainer) in Minuten */
  gaMin: Bereich;
  /** Di/Fr Mobility & Stabilität in Minuten */
  mobilityMin: Bereich;
  /** Zweite Laufeinheit erlaubt, wenn die erste zuverlässig vertragen wird */
  zweiterLaufMoeglich: boolean;
  /** Beinmodul am Montag */
  beinmodul: boolean;
  /** Entlastungsphase: Umfang bewusst zurück */
  entlastung: boolean;
}

/*
 * Phasengrenzen relativ zur Athletenkonfiguration (ziel.vorbereitungAb =
 * Trainingsstart, ziel.datum = RS-Eintritt). Mit 11.11.2026 / 15.02.2027
 * ergeben sich exakt Joëls Daten: 11.11.–29.11. · 30.11.–20.12. ·
 * 21.12.–24.01. · 25.01.–07.02. · 08.02.–15.02.
 */
const START = athlet.ziel.vorbereitungAb;
const ZIEL = athlet.ziel.datum ?? athlet.ziel.vorbereitungAb;

export const PHASEN: Phase[] = [
  {
    nr: 1,
    name: "Belastbarkeit & Routine",
    von: START,
    bis: addTage(START, 18),
    fokus:
      "Trainingsroutine etablieren, Fuss- und Beinachse stabilisieren. Umfang bleibt bewusst klein — Regelmässigkeit zählt.",
    laufMin: { von: 30, bis: 35 },
    gehMin: { von: 60, bis: 75 },
    rucksackKgMax: 0,
    gaMin: { von: 35, bis: 40 },
    mobilityMin: { von: 10, bis: 12 },
    zweiterLaufMoeglich: false,
    beinmodul: true,
    entlastung: false,
  },
  {
    nr: 2,
    name: "Ausdauer & Gehvolumen",
    von: addTage(START, 19),
    bis: addTage(START, 39),
    fokus:
      "Grundlagenausdauer und Gehdauer vorsichtig steigern. Erste leichte Rucksacklast, nur wenn die Füsse ruhig bleiben.",
    laufMin: { von: 32, bis: 40 },
    gehMin: { von: 75, bis: 90 },
    rucksackKgMax: 3,
    gaMin: { von: 40, bis: 45 },
    mobilityMin: { von: 12, bis: 15 },
    zweiterLaufMoeglich: false,
    beinmodul: true,
    entlastung: false,
  },
  {
    nr: 3,
    name: "Militärische Grundbelastbarkeit",
    von: addTage(START, 40),
    bis: addTage(ZIEL, -22),
    fokus:
      "Längere Wanderungen mit Höhenmetern und Gelände, Rucksack bis 5 kg. Laufen bleibt kontrolliert; eine zweite Laufeinheit nur bei guter Verträglichkeit.",
    laufMin: { von: 35, bis: 40 },
    gehMin: { von: 90, bis: 120 },
    rucksackKgMax: 5,
    gaMin: { von: 40, bis: 45 },
    mobilityMin: { von: 12, bis: 15 },
    zweiterLaufMoeglich: true,
    beinmodul: true,
    entlastung: false,
  },
  {
    nr: 4,
    name: "Festigen",
    von: addTage(ZIEL, -21),
    bis: addTage(ZIEL, -8),
    fokus:
      "Erreichtes halten, nichts Neues steigern. Technik, Rumpf und Füsse stabil, Schlaf im Vordergrund.",
    laufMin: { von: 35, bis: 40 },
    gehMin: { von: 100, bis: 120 },
    rucksackKgMax: 5,
    gaMin: { von: 40, bis: 45 },
    mobilityMin: { von: 12, bis: 15 },
    zweiterLaufMoeglich: true,
    beinmodul: true,
    entlastung: false,
  },
  {
    nr: 5,
    name: "Entlastung vor dem Eintritt",
    von: addTage(ZIEL, -7),
    bis: ZIEL,
    fokus:
      "Umfang um rund ein Drittel zurück, kein Rucksack, keine neuen Reize. Erholt und ohne Beschwerden einrücken.",
    laufMin: { von: 20, bis: 25 },
    gehMin: { von: 45, bis: 60 },
    rucksackKgMax: 0,
    gaMin: { von: 25, bis: 30 },
    mobilityMin: { von: 10, bis: 12 },
    zweiterLaufMoeglich: false,
    beinmodul: false,
    entlastung: true,
  },
];

/**
 * Phase zu einem Datum. Vor dem Trainingsstart gilt Phase 1, nach dem
 * RS-Eintritt die Entlastungsphase (es gibt dann keinen Plan mehr zu steigern).
 */
export function phaseFuer(datum: string): Phase {
  if (datum < PHASEN[0].von) return PHASEN[0];
  for (const p of PHASEN) {
    if (datum >= p.von && datum <= p.bis) return p;
  }
  return PHASEN[PHASEN.length - 1];
}

/** Wie weit ist die Phase fortgeschritten (0 = Anfang, 1 = Ende)? */
export function phasenFortschritt(datum: string, phase: Phase): number {
  const von = new Date(phase.von + "T12:00:00").getTime();
  const bis = new Date(phase.bis + "T12:00:00").getTime();
  const d = new Date(datum + "T12:00:00").getTime();
  if (bis <= von) return 1;
  return Math.min(1, Math.max(0, (d - von) / (bis - von)));
}

/**
 * Wert innerhalb eines Phasen-Bereichs: steigt mit dem Fortschritt, aber nur
 * wenn `steigern` erlaubt ist — sonst bleibt er am unteren Rand.
 */
export function bereichWert(b: Bereich, fortschritt: number, steigern: boolean, schritt = 5): number {
  if (!steigern) return b.von;
  const roh = b.von + (b.bis - b.von) * fortschritt;
  return Math.round(roh / schritt) * schritt;
}
