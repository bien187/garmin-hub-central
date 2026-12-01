/**
 * Status-Werte des Gym-Bereichs (gespeichert als Text in gym_workouts bzw.
 * gym_workout_uebungen). UI-Texte auf Deutsch (Schweiz), docs/GYM.md.
 */

/** Zustand eines Workouts */
export const WORKOUT_STATUS = {
  /** eindeutig zugeordnet und automatisch gespeichert */
  automatisch: "automatisch",
  /** unsicher — wartet auf Review */
  pruefen: "pruefen",
  /** im Review bestätigt (auch mit offenen Übungen gespeichert) */
  bestaetigt: "bestaetigt",
  /** Review bewusst verschoben */
  spaeter: "spaeter",
  /** kein Krafttraining für die Auswertung (z. B. Fehlaufzeichnung) */
  verworfen: "verworfen",
} as const;
export type WorkoutStatus = (typeof WORKOUT_STATUS)[keyof typeof WORKOUT_STATUS];

/** Workouts, deren Sätze in Statistiken und Rekorde eingehen dürfen */
export const AUSWERTBARE_WORKOUTS: readonly WorkoutStatus[] = ["automatisch", "bestaetigt"];

/** Workouts, die der Import bei geänderten Garmin-Daten neu aufbauen darf (nichts manuell bestätigt) */
export const NEU_AUFBAUBAR: readonly WorkoutStatus[] = ["automatisch", "pruefen", "spaeter"];

/** Hinweise am Workout */
export const WORKOUT_HINWEIS = {
  /** Garmin lieferte keine Sätze */
  keineSaetze: "keine_saetze",
  /** Garmin-Daten haben sich nach einer Bestätigung/Korrektur geändert — Original bleibt in Ebene 1 */
  garminGeaendert: "garmin_geaendert",
} as const;

/** Übung innerhalb eines Workouts */
export const UEBUNG_STATUS = {
  absolviert: "absolviert",
  /** geplant, aber nicht gemacht */
  ausgelassen: "ausgelassen",
  /** gemacht, aber nicht in der Vorlage */
  ungeplant: "ungeplant",
} as const;
export type UebungStatus = (typeof UEBUNG_STATUS)[keyof typeof UEBUNG_STATUS];

/** Sicherheit der Zuordnung Garmin-Übung → Übung */
export const ZUORDNUNG = {
  automatisch: "automatisch",
  pruefen: "pruefen",
  offen: "offen",
  manuell: "manuell",
} as const;
export type Zuordnung = (typeof ZUORDNUNG)[keyof typeof ZUORDNUNG];

/** Übungen, deren Sätze in Statistiken und Rekorde eingehen dürfen */
export const AUSWERTBARE_ZUORDNUNG: readonly Zuordnung[] = ["automatisch", "manuell"];
