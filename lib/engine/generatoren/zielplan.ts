/**
 * Zielplan-Familie — Wochenpläne auf einen Zieltermin hin (EP bzw. RS).
 *
 * Einstieg für Jere (`ep-bodyweight`) und Joël (`rs-gym`). Bens Plan
 * (`fitness-block`, fester Wochenrhythmus in 4-Wochen-Blöcken) liegt
 * unverändert in `lib/engine/plan.ts` und nutzt diese Familie nicht.
 *
 * Alle Zielplan-Generatoren sind reine, deterministische Funktionen mit
 * derselben Ein-/Ausgabe (die Typen hier sind die gemeinsame Obermenge).
 * Familienspezifische Helfer: zielplan-anpassung, -bestand, -verfuegbarkeit,
 * dazu lib/engine/taper.ts.
 */
import * as epBodyweight from "./ep-bodyweight";
import { GENERATOR } from "../variante";
import type { WorkoutStruktur } from "@/lib/garmin/workout-types";
import type { HrZonenInput, PlanEinheit, PlanInput, TaperKontext, Wochenplan } from "./ep-bodyweight";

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
} from "./ep-bodyweight";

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
} from "./ep-bodyweight";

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

/** rs-gym (Joël) plant über lib/server/rs-plan-service.ts mit eigener Schnittstelle */
type ZielplanGenerator = Exclude<typeof GENERATOR, "fitness-block" | "rs-gym">;

const GENERATOREN: Record<ZielplanGenerator, Generator> = {
  "ep-bodyweight": epBodyweight,
};

/** Ein Zielplan-Generator (für Tests: `generatorFuer(id)`) */
export function generatorFuer(art: ZielplanGenerator): Generator {
  return GENERATOREN[art];
}

/** Aktiver Generator; bei Athleten ohne Zielplan (fitness-block) nie aufgerufen */
const aktiv: Generator =
  GENERATOR !== "ep-bodyweight"
    ? new Proxy({} as Generator, {
        get() {
          throw new Error("Zielplan-Dispatcher ist nur für ep-bodyweight gedacht");
        },
      })
    : GENERATOREN[GENERATOR as ZielplanGenerator];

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
