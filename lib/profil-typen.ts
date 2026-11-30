/** Pure Profil-Typen/Helfer — client-sicher (kein DB-Import) */

import type { Leistungsniveau } from "@/lib/ep/phasen";
import { athlet } from "@/config/athlet";

/**
 * Vorhandene Ausrüstung (Bodyweight-Generator). Nichts davon wird
 * stillschweigend vorausgesetzt — erst wenn hier etwas bestätigt ist, plant
 * der Generator Übungen damit.
 */
export interface Ausruestung {
  /** Klimmzugstange (auch Reck im Park), bestätigt verfügbar */
  klimmzugstange: boolean;
  /** stabile Erhöhung (Stuhl, Bank, Treppe) für Bulgarian Split Squats */
  erhoehung: boolean;
  /** verfügbares Marschgewicht in kg (Rucksack mit Last); null = keins */
  marschgewichtKg: number | null;
}

export const AUSRUESTUNG_KEINE: Ausruestung = { klimmzugstange: false, erhoehung: false, marschgewichtKg: null };

/** Ausrüstung laut Athletenkonfiguration (Startwert, in den Einstellungen änderbar) */
export const AUSRUESTUNG_STANDARD: Ausruestung = {
  klimmzugstange: athlet.training.ausruestung.klimmzugstange,
  erhoehung: athlet.training.ausruestung.erhoehung,
  marschgewichtKg: athlet.training.ausruestung.marschgewichtKg,
};

/**
 * Selbst angegebene Ausgangswerte — KEINE Messungen. Sie dienen nur als
 * Startpunkt für Trainingsumfänge, bis echte Benchmarks erfasst sind, und
 * werden nie als EP-Note oder aktueller Messwert angezeigt.
 */
export interface Ausgangswerte {
  klimmzuegeMin: number | null;
  liegestuetzeVon: number | null;
  liegestuetzeBis: number | null;
  quelle: string;
}

export const AUSGANGSWERTE_LEER: Ausgangswerte = {
  klimmzuegeMin: null,
  liegestuetzeVon: null,
  liegestuetzeBis: null,
  quelle: "keine Angabe",
};

/** Selbstangaben laut Athletenkonfiguration (keine Messungen) */
export const AUSGANGSWERTE_STANDARD: Ausgangswerte = athlet.training.ausgangswerte
  ? { ...athlet.training.ausgangswerte }
  : AUSGANGSWERTE_LEER;

export interface Profil {
  name: string;
  /** ggf. Platzhalter, bis der Athlet sein Gewicht einträgt */
  gewichtKg: number;
  groesseCm: number;
  /** wird bei Sync live aus Garmin überschrieben (7-Tage-Median) */
  ruhepuls: number;
  /** geschätzt, editierbar (Max-Puls-Test folgt bzw. Zonen kommen von Garmin) */
  hfMax: number;
  /** Wochen-Budget Trainingszeit in Stunden (Konsistenz) */
  wochenBudgetH: number;
  /* ---- Zielplan (EP/RS): Lastmarsch-Schätzung, Bodyweight-Planung ---- */
  /** Zusatzlast-Kalibrierung Lastmarsch: s/km Zuschlag pro 10 kg */
  lastZuschlagSproKmPro10kg: number;
  stiefelMalusSproKm: number;
  /** Ausgangsniveau — bestimmt die Länge der Grundlagenphase */
  niveau: Leistungsniveau;
  ausruestung: Ausruestung;
  ausgangswerte: Ausgangswerte;
  /** true, sobald Gewicht/HFmax in den Einstellungen bestätigt wurden */
  profilBestaetigt: boolean;
  /**
   * Plan-Ausrichtung: „rad" = geführter Plan mit Rennrad-Schwerpunkt
   * (Standard), „ep" = EP-Vorbereitung (Taper, EP-Disziplinen).
   */
  planModus: "rad" | "ep";
  /** Functional Threshold Power in Watt — nur selbst eingetragen, nie geschätzt */
  ftpW: number | null;
  /* ---- RS-Trainingssystem (features.rsTrainingssystem) ---- */
  /** Jahrgang (Plausibilitäten; HFmax bleibt Schätzung/Messung), null = nicht erfasst */
  geburtsjahr: number | null;
  /** ISO, erster Tag des strukturierten Trainingsblocks */
  trainingsStart: string;
  /** Gewicht am Trainingsstart (kg), null = keins */
  startGewichtKg: number | null;
  /** Zwischenziel Gewicht bis zum Zieltermin (kg), null = keins */
  zielGewichtKg: number | null;
}

/**
 * Standardprofil aus der Athletenkonfiguration (config/athletes/<id>.ts).
 * Gespeicherte Werte aus den Einstellungen überschreiben es (lib/profile.ts).
 */
export const PROFIL_DEFAULTS: Profil = {
  name: athlet.profil.name,
  gewichtKg: athlet.profil.gewichtKg,
  groesseCm: athlet.profil.groesseCm,
  ruhepuls: athlet.profil.ruhepuls,
  hfMax: athlet.profil.hfMax,
  wochenBudgetH: athlet.profil.wochenBudgetH,
  lastZuschlagSproKmPro10kg: athlet.profil.lastZuschlagSproKmPro10kg,
  stiefelMalusSproKm: athlet.profil.stiefelMalusSproKm,
  niveau: athlet.training.niveau,
  ausruestung: AUSRUESTUNG_STANDARD,
  ausgangswerte: AUSGANGSWERTE_STANDARD,
  profilBestaetigt: !athlet.profil.platzhalter,
  // Rennrad-Ausrichtung (ep-bodyweight mit features.rennrad) ist Standard, sonst EP
  planModus: athlet.features.rennrad ? "rad" : "ep",
  ftpW: null,
  geburtsjahr: athlet.profil.geburtsjahr,
  trainingsStart: athlet.ziel.vorbereitungAb,
  startGewichtKg: athlet.profil.startGewichtKg,
  zielGewichtKg: athlet.profil.zielGewichtKg,
};

/** Karvonen-Herzfrequenzzonen aus Profil */
export function hrZonen(p: Pick<Profil, "ruhepuls" | "hfMax">) {
  const reserve = p.hfMax - p.ruhepuls;
  const k = (f: number) => Math.round(p.ruhepuls + f * reserve);
  return {
    z1: { von: k(0.5), bis: k(0.6) },
    z2: { von: k(0.6), bis: k(0.7) },
    z3: { von: k(0.7), bis: k(0.8) },
    z4: { von: k(0.8), bis: k(0.9) },
    z5: { von: k(0.9), bis: p.hfMax },
  };
}
