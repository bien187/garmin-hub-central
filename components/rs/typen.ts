import { WorkoutStruktur } from "@/lib/garmin/workout-types";

/** Geplante Einheit, wie sie /api/rs/plan liefert */
export interface PlanEinheitDto {
  id: string;
  datum: string;
  typ: string;
  titel: string;
  beschreibung: string | null;
  struktur: WorkoutStruktur | null;
  status: string;
  garminWorkoutId: number | null;
  syncToGarmin: boolean;
  erwarteterTrimp: number | null;
  dauerMin: number;
  matchedActivityId: number | null;
  /** Bestehendes Oberkörpertraining — wird nie umgebaut */
  fest: boolean;
  verschobenVon: string | null;
  /** Tagebuch zu dieser Einheit bereits ausgefüllt */
  tagebuch: boolean;
}

export interface ZonenDto {
  z1: { von: number; bis: number };
  z2: { von: number; bis: number };
  z3: { von: number; bis: number };
}

export const TYP_FARBEN: Record<string, string> = {
  kraft_gym: "border-l-primary",
  beine: "border-l-chart-4",
  mobility: "border-l-status-yellow",
  ausdauer_ga: "border-l-chart-2",
  lauf_z2: "border-l-status-green",
  run_walk: "border-l-status-green",
  wandern: "border-l-status-orange",
  alternativ: "border-l-chart-2",
  ruhe: "border-l-muted",
  // Altbestand
  intervalle: "border-l-status-red",
  marsch: "border-l-status-orange",
  langer_lauf: "border-l-chart-2",
  kraft_core: "border-l-status-yellow",
};

export const TYP_LABEL: Record<string, string> = {
  kraft_gym: "Kraft Oberkörper",
  beine: "Kraft Beine",
  mobility: "Mobility & Stabilität",
  ausdauer_ga: "Grundlagenausdauer",
  lauf_z2: "Lauf",
  run_walk: "Lauf (Run-Walk)",
  wandern: "Wandern / Marsch",
  alternativ: "Gelenkschonend",
  ruhe: "Ruhetag",
  intervalle: "Intervalle",
  marsch: "Marsch",
  langer_lauf: "Langer Lauf",
  kraft_core: "Rumpf",
};

/** Kann diese Einheit als Garmin-Workout übertragen werden? */
export function istPushbar(e: Pick<PlanEinheitDto, "struktur" | "typ" | "status">): boolean {
  return e.struktur != null && e.typ !== "ruhe" && e.status !== "ersetzt";
}

/** Ersatz-Einheit (über „Alternative übernehmen" oder eine Empfehlung entstanden) */
export function istErsatz(e: Pick<PlanEinheitDto, "verschobenVon" | "datum">): boolean {
  return e.verschobenVon != null && e.verschobenVon === e.datum;
}

/** Manuell auf einen anderen Tag verschoben */
export function istVerschoben(e: Pick<PlanEinheitDto, "verschobenVon" | "datum">): boolean {
  return e.verschobenVon != null && e.verschobenVon !== e.datum;
}
