/**
 * Wöchentlicher Plan-Generator — Einstiegspunkt für die ganze App.
 *
 * Welche Trainingslogik läuft, bestimmt die Athletenkonfiguration
 * (`training.generator`). Die Generatoren liegen in `./generatoren/`:
 *
 *  - `ep-gym`        EP Grenadier mit Gym, festen Gym-Tagen, Lastläufen,
 *                    Klimmzugstange und Weste (Ben, Original-App)
 *  - `ep-bodyweight` EP Grenadier nur mit Körpergewicht, flexiblen Tagen,
 *                    Zeitfenstern, ≤ maxEinheitMin, Rennrad (Jere)
 *  - `rs-gym`        RS-Vorbereitung: Gym-Tage, Rumpf-Tag, 2 Läufe (Joel)
 *
 * Alle Generatoren sind reine, deterministische Funktionen mit derselben
 * Ein-/Ausgabe (die Typen hier sind die gemeinsame Obermenge). Neue,
 * athletenübergreifende Logik gehört in gemeinsame Module (taper, dauer,
 * readiness …), nicht in einen einzelnen Generator.
 */
import * as epGym from "./generatoren/ep-gym";
import * as epBodyweight from "./generatoren/ep-bodyweight";
import * as rsGym from "./generatoren/rs-gym";
import { GENERATOR } from "./variante";
import type { WorkoutStruktur } from "@/lib/garmin/workout-types";
import type { HrZonenInput, PlanEinheit, PlanInput, TaperKontext, Wochenplan } from "./generatoren/ep-bodyweight";

export type {
  BisherigerEintrag,
  DisziplinBedarf,
  HrZonenInput,
  PlanEinheit,
  PlanInput,
  PlanTyp,
  Schluessel,
  TaperKontext,
  Wochenplan,
} from "./generatoren/ep-bodyweight";

/* Generator-unabhängige Helfer (reine Funktionen, von UI/Analyse genutzt) */
export {
  bedarfAusNote,
  disziplinBedarf,
  fallbackPace,
  istProbeEpWoche,
  MIN_SLOT_MIN,
  rumpfZielzeit,
  schluesselVon,
  STANDARD_VERFUEGBAR_MIN,
} from "./generatoren/ep-bodyweight";

interface Generator {
  generiereWochenplan(inp: PlanInput): Wochenplan;
  z2Lauf(min: number, zonen: HrZonenInput, name: string): WorkoutStruktur;
  wendeTaperAn(
    einheiten: PlanEinheit[],
    wochenstart: string,
    ctx: TaperKontext
  ): { einheiten: PlanEinheit[]; hinweise: string[] };
  erzwingeTaperGrenzen(einheiten: PlanEinheit[], zonen: HrZonenInput): PlanEinheit[];
}

const GENERATOREN: Record<typeof GENERATOR, Generator> = {
  "ep-gym": epGym,
  "ep-bodyweight": epBodyweight,
  "rs-gym": rsGym,
};

/** Der Generator dieser Instanz (für Tests: `generatorFuer(id)`) */
export function generatorFuer(art: typeof GENERATOR): Generator {
  return GENERATOREN[art];
}

const aktiv = GENERATOREN[GENERATOR];

export function generiereWochenplan(inp: PlanInput): Wochenplan {
  return aktiv.generiereWochenplan(inp);
}

export function z2Lauf(min: number, zonen: HrZonenInput, name: string): WorkoutStruktur {
  return aktiv.z2Lauf(min, zonen, name);
}

export function wendeTaperAn(
  einheiten: PlanEinheit[],
  wochenstart: string,
  ctx: TaperKontext
): { einheiten: PlanEinheit[]; hinweise: string[] } {
  return aktiv.wendeTaperAn(einheiten, wochenstart, ctx);
}

export function erzwingeTaperGrenzen(einheiten: PlanEinheit[], zonen: HrZonenInput): PlanEinheit[] {
  return aktiv.erzwingeTaperGrenzen(einheiten, zonen);
}
