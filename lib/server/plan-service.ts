/**
 * Wochenplanung — Einstieg für alle Routen. Wählt die Plan-Familie aus der
 * Athletenkonfiguration (training.generator):
 *
 *  - fitness-block (Ben): ./fitness-plan-service.ts — fester Wochenrhythmus
 *    in 4-Wochen-Blöcken, Läufe auf Di/Mi verteilbar
 *  - ep-bodyweight (Jere): ./zielplan-service.ts — Phasen bis zum
 *    Zieltermin, Taper, Zeitfenster, Rennrad
 *  - rs-gym (Joël): ./rs-plan-service.ts — RS-Trainingssystem mit
 *    Verträglichkeitsprüfung, festen Gym-Einheiten, Tagebuch und Vorschlägen
 *
 * Funktionen, die es nur in einer Familie gibt, liefern in den anderen einen
 * neutralen Wert (z. B. kein Rennrad, keine Neubewertung).
 */
import { RS_PLAN as RS, ZIELPLAN } from "@/lib/engine/variante";
import * as fitness from "./fitness-plan-service";
import * as zielplan from "./zielplan-service";
import * as rs from "./rs-plan-service";

export { standardSyncToGarmin } from "./plan-sync";
export type { ProtokollEintrag } from "./fitness-plan-service";
export type { RennradEinstellung } from "./zielplan-service";

type Zeitfenster = Record<string, number>;

export async function generiereUndSpeichereWoche(
  wochenstart?: string,
  nichtVerfuegbar?: string[],
  zeitfenster?: Zeitfenster
) {
  if (RS) return rs.generiereUndSpeichereWoche(wochenstart);
  return ZIELPLAN
    ? zielplan.generiereUndSpeichereWoche(wochenstart, nichtVerfuegbar, zeitfenster)
    : fitness.generiereUndSpeichereWoche(wochenstart, nichtVerfuegbar);
}

export async function ladeAnpassungen(montag: string) {
  if (RS) return [];
  return ZIELPLAN ? zielplan.ladeAnpassungen(montag) : fitness.ladeAnpassungen(montag);
}

/** Plan nach dem Sync anpassen — rs-gym ändert nie automatisch (nur Vorschläge) */
export async function passePlanAn() {
  if (RS) return [];
  return ZIELPLAN ? zielplan.passePlanAn() : fitness.passePlanAn();
}

/** Restwoche nach dem Sync neu verteilen (nur ep-bodyweight mit features.wocheNachSyncNeuBewerten) */
export async function bewerteWocheNeu(): Promise<boolean> {
  return ZIELPLAN && !RS ? zielplan.bewerteWocheNeu() : false;
}

export async function ladeZeitfenster(montag: string): Promise<Zeitfenster> {
  return ZIELPLAN && !RS ? zielplan.ladeZeitfenster(montag) : {};
}

export async function ladeRennrad(): Promise<zielplan.RennradEinstellung> {
  return ZIELPLAN && !RS ? zielplan.ladeRennrad() : { aktiv: false, muster: null };
}

export async function speichereRennradAktiv(aktiv: boolean): Promise<void> {
  if (ZIELPLAN && !RS) await zielplan.speichereRennradAktiv(aktiv);
}
