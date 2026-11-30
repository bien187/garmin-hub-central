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

/** Leistungsziel (Watt) — nur mit bekannter FTP */
export interface WattZiel {
  typ: "watt";
  vonW: number;
  bisW: number;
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
  ziel?: PaceZiel | HrZiel | WattZiel;
  wiederholungen?: number;
  schritte?: WorkoutSchritt[];
  notiz?: string;
}

export interface KraftUebung {
  name: string;
  saetze: number;
  wdh?: number;
  dauerS?: number;
  gewichtKg?: number;
  notiz?: string;
  /** Pause zwischen den Sätzen in Sekunden (für die Dauerberechnung) */
  pauseS?: number;
  /** Wiederholungen/Zeit gelten pro Seite (Arbeitszeit ×2) */
  proSeite?: boolean;
  /** Sekunden pro Wiederholung (Standard 2.5 s) */
  sekProWdh?: number;
  /** Abschnitt der Einheit — Warm-up/Cool-down/Finisher für Anzeige und Kürzung */
  teil?: "warmup" | "haupt" | "finisher" | "cooldown";
  /** Übungs-ID aus lib/engine/bodyweight.ts (Muskelzuordnung) */
  uebungId?: string;
}

export interface WorkoutStruktur {
  name: string;
  sport: "laufen" | "kraft" | "rad";
  schritte?: WorkoutSchritt[];
  uebungen?: KraftUebung[];
  /** Für Rumpf-Einheiten: Metronom in der App nutzen (EP-Modul) */
  metronom?: boolean;
  /** Berechnete Gesamtdauer in Minuten (lib/engine/dauer.ts), für die Anzeige */
  dauerMin?: number;
}
