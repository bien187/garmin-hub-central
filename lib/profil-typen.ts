/** Pure Profil-Typen/Helfer — client-sicher (kein DB-Import) */

import type { Leistungsniveau } from "@/lib/ep/phasen";
import { athlet } from "@/config/athlet";

/**
 * Vorhandene Ausrüstung (für den Bodyweight-Generator). Nichts davon wird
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

export const AUSRUESTUNG_KEINE: Ausruestung = {
  klimmzugstange: false,
  erhoehung: false,
  marschgewichtKg: null,
};

/** Ausrüstung laut Athletenkonfiguration (Startwert, in den Einstellungen änderbar) */
export const AUSRUESTUNG_STANDARD: Ausruestung = {
  klimmzugstange: athlet.training.ausruestung.klimmzugstange,
  erhoehung: athlet.training.ausruestung.erhoehung,
  marschgewichtKg: athlet.training.ausruestung.marschgewichtKg,
};

export interface Ausgangswerte {
  /** „über 15 saubere Klimmzüge" → untere Grenze 15 */
  klimmzuegeMin: number | null;
  /** normale Liegestütze am Stück (nicht EP-Form), Bereich */
  liegestuetzeVon: number | null;
  liegestuetzeBis: number | null;
  /** Freitext-Quelle für die Anzeige */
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
  /** ggf. Platzhalter, bis der Athlet sein Gewicht einträgt (UI markiert es als unbestätigt) */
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
}

/**
 * Standardprofil aus der Athletenkonfiguration (config/athletes/<id>.ts).
 * Gespeicherte Werte aus den Einstellungen überschreiben es (lib/profile.ts).
 * Ist `profil.platzhalter` gesetzt, markiert die UI die Werte als unbestätigt.
 */
export const PROFIL_DEFAULTS: Profil = {
  name: athlet.profil.name,
  gewichtKg: athlet.profil.gewichtKg,
  groesseCm: athlet.profil.groesseCm,
  ruhepuls: athlet.profil.ruhepuls,
  hfMax: athlet.profil.hfMax,
  lastZuschlagSproKmPro10kg: athlet.profil.lastZuschlagSproKmPro10kg,
  stiefelMalusSproKm: athlet.profil.stiefelMalusSproKm,
  wochenBudgetH: athlet.profil.wochenBudgetH,
  niveau: athlet.training.niveau,
  ausruestung: AUSRUESTUNG_STANDARD,
  ausgangswerte: AUSGANGSWERTE_STANDARD,
  profilBestaetigt: !athlet.profil.platzhalter,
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
