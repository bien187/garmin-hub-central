/** Pure Profil-Typen/Helfer — client-sicher (kein DB-Import) */

import type { Leistungsniveau } from "@/lib/ep/phasen";

/**
 * Vorhandene Ausrüstung. Jere-Edition: standardmässig NICHTS ausser Boden und
 * Körpergewicht. Nichts davon wird stillschweigend vorausgesetzt — erst wenn
 * hier etwas bestätigt ist, plant der Generator Übungen damit.
 */
export interface Ausruestung {
  /** Klimmzugstange (auch Reck im Park), bestätigt verfügbar */
  klimmzugstange: boolean;
  /** stabile Erhöhung (Stuhl, Bank, Treppe) für Bulgarian Split Squats */
  erhoehung: boolean;
  /** verfügbares Marschgewicht in kg (Rucksack mit Last); null = keins */
  marschgewichtKg: number | null;
}

export const AUSRUESTUNG_KEINE: Ausruestung = {
  klimmzugstange: false,
  erhoehung: false,
  marschgewichtKg: null,
};

/**
 * Selbst angegebene Ausgangswerte — KEINE Messungen. Sie dienen nur als
 * Startpunkt für Trainingsumfänge, bis echte Benchmarks erfasst sind, und
 * werden nie als EP-Note oder aktueller Messwert angezeigt.
 */
export interface Ausgangswerte {
  /** „über 15 saubere Klimmzüge" → untere Grenze 15 */
  klimmzuegeMin: number | null;
  /** normale Liegestütze am Stück (nicht EP-Form), Bereich */
  liegestuetzeVon: number | null;
  liegestuetzeBis: number | null;
  /** Freitext-Quelle für die Anzeige */
  quelle: string;
}

export const AUSGANGSWERTE_JERE: Ausgangswerte = {
  klimmzuegeMin: 15,
  liegestuetzeVon: 30,
  liegestuetzeBis: 40,
  quelle: "Selbstangabe beim Projektstart (nicht gemessen)",
};

export interface Profil {
  name: string;
  /** Platzhalter, bis Jere sein Gewicht einträgt (wird in der UI als unbestätigt markiert) */
  gewichtKg: number;
  groesseCm: number;
  /** wird bei Sync live aus Garmin überschrieben (7-Tage-Median) */
  ruhepuls: number;
  /** editierbar; Laufzonen kommen bevorzugt direkt aus dem Garmin-Konto */
  hfMax: number;
  /** Zusatzlast-Kalibrierung Lastlauf: s/km Zuschlag pro 10 kg (auto-kalibriert) */
  lastZuschlagSproKmPro10kg: number;
  stiefelMalusSproKm: number;
  /** Wochen-Budget Trainingszeit in Stunden (Konsistenz-Kachel) */
  wochenBudgetH: number;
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
}

/**
 * Standardprofil der Jere-Edition. Gewicht, Grösse, Ruhepuls und HFmax sind
 * neutrale Platzhalter (keine Daten von Jere, keine Daten aus der
 * Original-Instanz): Ruhepuls und Herzfrequenzzonen übernimmt der erste
 * Garmin-Sync, Gewicht und HFmax bestätigt Jere in den Einstellungen.
 */
export const PROFIL_DEFAULTS: Profil = {
  name: "Jere",
  gewichtKg: 75,
  groesseCm: 180,
  ruhepuls: 60,
  hfMax: 195,
  lastZuschlagSproKmPro10kg: 8.5, // ~7–10 s/km pro 10 kg, Literatur-Startwert, auto-kalibriert
  stiefelMalusSproKm: 10,
  wochenBudgetH: 7, // Rennrad-Schwerpunkt: ~6 Einheiten, lange Ausfahrt am Wochenende
  niveau: "sehr_fit",
  ausruestung: AUSRUESTUNG_KEINE,
  ausgangswerte: AUSGANGSWERTE_JERE,
  profilBestaetigt: false,
  planModus: "rad",
  ftpW: null,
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
