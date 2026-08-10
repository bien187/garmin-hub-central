/**
 * Wöchentlicher Plan-Generator — reine, deterministische Funktion.
 *
 * (restwochen, vorwocheLaufMin, tsb, acwr, muscleState, readiness, paces,
 *  zonen) → Wochenplan
 *
 * Aktuell ist bewusst KEIN Trainingsplan hinterlegt: Die konkreten Vorgaben
 * für die RS-Vorbereitung (Stingersoldat) folgen separat. Das Gerüst —
 * Eingaben, Typen, Persistenz, Wochenansicht und Workout-Push auf die Uhr —
 * bleibt vollständig bestehen und wird vom künftigen Plan wiederverwendet.
 */

import { TrainingsPaces } from "./paces";
import { MuskelId } from "./muscle";
import { WorkoutStruktur } from "@/lib/garmin/workout-types";

export interface HrZonenInput {
  z2: { von: number; bis: number };
  z4: { von: number; bis: number };
  z5: { von: number; bis: number };
}

export interface PlanInput {
  /** Montag der zu planenden Woche (ISO) */
  wochenstart: string;
  /** Wochen bis zum RS-Start (aufgerundet) */
  restwochen: number;
  /** fortlaufender Wochenindex seit Trainingsstart (für Entlastungsrhythmus) */
  wochenIndex: number;
  /** Lauf-Minuten der Vorwoche (tatsächlich absolviert) */
  vorwocheLaufMin: number;
  tsb: number | null;
  acwr: number | null;
  /** Rest-Erschöpfung heute, 0–100 pro Muskel */
  muscleState: Partial<Record<MuskelId, number>>;
  readiness: number | null;
  paces: TrainingsPaces | null;
  zonen: HrZonenInput;
}

export interface PlanEinheit {
  datum: string;
  typ:
    | "lauf_z2"
    | "intervalle"
    | "huegel_intervalle"
    | "langer_lauf"
    | "kraft"
    | "rumpf"
    | "ruhe";
  titel: string;
  beschreibung: string;
  struktur?: WorkoutStruktur;
  erwarteterTrimp?: number;
}

export interface Wochenplan {
  wochenstart: string;
  einheiten: PlanEinheit[];
  hinweise: string[];
}

export function generiereWochenplan(inp: PlanInput): Wochenplan {
  // Noch kein Plan hinterlegt: leere Woche mit Hinweis. Einzelne Einheiten
  // lassen sich weiterhin über den Generator-Tab („Heute frei Schnauze")
  // erstellen und auf die Uhr laden.
  return {
    wochenstart: inp.wochenstart,
    einheiten: [],
    hinweise: [
      "Noch kein Trainingsplan hinterlegt — die Vorgaben für die RS-Vorbereitung folgen. Einzelne Workouts baust du im Generator-Tab.",
    ],
  };
}
