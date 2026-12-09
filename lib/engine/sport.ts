/**
 * Sportart einer Garmin-Aktivität — rein, client-sicher.
 * Eine Quelle der Wahrheit für Server (compute) und Oberfläche (Icons/Farben).
 */

const LAUF_TYPEN = ["running", "trail_running", "street_running", "track_running", "treadmill_running"];
import { BODYWEIGHT } from "./variante";
import { istSkiTyp } from "./ski-analyse";

// Bodyweight (Jere): HIIT-Aufzeichnungen sind meist Körpergewichts-Einheiten aus dem Plan
const KRAFT_TYPEN = ["strength_training", "indoor_cardio", "fitness_equipment", ...(BODYWEIGHT ? ["hiit"] : [])];

export function istLauf(typ: string): boolean {
  return LAUF_TYPEN.includes(typ) || typ.includes("running");
}

export function istKraft(typ: string): boolean {
  return KRAFT_TYPEN.includes(typ) || typ.includes("strength");
}

/* RS-Trainingssystem (Joël): weitere Aktivitätsarten für das Matching */
const GEH_TYPEN = ["hiking", "walking", "casual_walking", "speed_walking", "mountaineering"];
const AUSDAUER_TYPEN = ["indoor_cycling", "cycling", "elliptical", "indoor_rowing", "stair_climbing", "cardio", "indoor_cardio", "fitness_equipment", "virtual_ride"];
const MOBILITY_TYPEN = ["yoga", "pilates", "breathwork", "stretching", "flexibility_training", "other"];

/** Wandern/Marschieren/Gehen */
export function istGehen(typ: string): boolean {
  return GEH_TYPEN.includes(typ) || typ.includes("hiking") || typ.includes("walking");
}

/** Gelenkschonende Ausdauer (Ergometer, Crosstrainer …) */
export function istAusdauerGeraet(typ: string): boolean {
  return AUSDAUER_TYPEN.includes(typ) || typ.includes("cycling") || typ.includes("elliptical");
}

export function istMobility(typ: string): boolean {
  return MOBILITY_TYPEN.includes(typ) || typ.includes("yoga") || typ.includes("stretch");
}

export type Sportart = "lauf" | "trail" | "kraft" | "velo" | "wandern" | "schwimmen" | "ski" | "sonstiges";

export function sportart(typ: string): Sportart {
  const t = typ.toLowerCase();
  if (istSkiTyp(t)) return "ski";
  if (t.includes("trail")) return "trail";
  if (istLauf(t)) return "lauf";
  if (istKraft(t) || t.includes("fitness") || t.includes("cardio")) return "kraft";
  if (t.includes("cycling") || t.includes("biking") || t.includes("bike")) return "velo";
  if (t.includes("hiking") || t.includes("walking")) return "wandern";
  if (t.includes("swim")) return "schwimmen";
  return "sonstiges";
}

const NAMEN: Record<Sportart, string> = {
  lauf: "Lauf",
  trail: "Trail",
  kraft: "Kraft",
  velo: "Velo",
  wandern: "Wandern",
  schwimmen: "Schwimmen",
  ski: "Ski",
  sonstiges: "Training",
};

export function sportName(typ: string): string {
  return NAMEN[sportart(typ)];
}
