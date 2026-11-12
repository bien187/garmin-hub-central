/** Interne, neutrale Workout-Struktur — wird für Garmin-Push in deren JSON übersetzt */

export type SchrittArt =
  | "aufwaermen"
  | "intervall"
  | "erholung"
  | "auslaufen"
  | "wiederholung";

export interface PaceZiel {
  typ: "pace";
  /** langsamere Grenze, s/km */
  vonSproKm: number;
  /** schnellere Grenze, s/km */
  bisSproKm: number;
}

export interface HrZiel {
  typ: "hr";
  vonBpm: number;
  bisBpm: number;
}

export interface WorkoutSchritt {
  art: SchrittArt;
  dauerTyp: "zeit" | "distanz" | "offen";
  /** Sekunden bzw. Meter */
  dauerWert?: number;
  ziel?: PaceZiel | HrZiel;
  wiederholungen?: number;
  schritte?: WorkoutSchritt[];
  notiz?: string;
}

export interface KraftUebung {
  name: string;
  saetze: number;
  wdh?: number;
  /** Wiederholungsbereich „8–12" — wenn gesetzt, hat er Vorrang vor `wdh` */
  wdhVon?: number;
  wdhBis?: number;
  dauerS?: number;
  gewichtKg?: number;
  notiz?: string;
  /** Verweis in die Übungsbibliothek (lib/engine/uebungen.ts) */
  uebungId?: string;
  /** Bestehende Übung von Joël — Dosis nicht vorgegeben („wie gewohnt") */
  bestehend?: boolean;
}

export type WorkoutSport = "laufen" | "kraft" | "mobility" | "ausdauer" | "wandern";

export interface WorkoutStruktur {
  name: string;
  sport: WorkoutSport;
  schritte?: WorkoutSchritt[];
  uebungen?: KraftUebung[];
  /** Zielbereiche als Text für die Anzeige (z. B. Pace-Orientierung) */
  ziele?: { label: string; wert: string }[];
}
