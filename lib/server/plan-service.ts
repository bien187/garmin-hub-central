/**
 * Wochenplanung — Einstieg für alle Routen. Wählt die Plan-Familie aus der
 * Athletenkonfiguration (training.generator):
 *
 *  - fitness-block (Ben): ./fitness-plan-service.ts — fester Wochenrhythmus
 *    in 4-Wochen-Blöcken, Läufe auf Di/Mi verteilbar
 *  - Zielplan (Jere ep-bodyweight, Joël rs-gym): ./zielplan-service.ts —
 *    Phasen bis zum Zieltermin, Taper (EP), Zeitfenster bzw. gesperrte Tage
 *
 * Funktionen, die es nur in einer Familie gibt, liefern in der anderen einen
 * neutralen Wert (z. B. kein Rennrad, keine Neubewertung).
 */
import { ZIELPLAN } from "@/lib/engine/variante";
import * as fitness from "./fitness-plan-service";
import * as zielplan from "./zielplan-service";

export { standardSyncToGarmin } from "./plan-sync";
export type { ProtokollEintrag } from "./fitness-plan-service";
export type { RennradEinstellung } from "./zielplan-service";

type Zeitfenster = Record<string, number>;

export async function generiereUndSpeichereWoche(
  wochenstart?: string,
  nichtVerfuegbar?: string[],
  zeitfenster?: Zeitfenster
) {
  return ZIELPLAN
    ? zielplan.generiereUndSpeichereWoche(wochenstart, nichtVerfuegbar, zeitfenster)
    : fitness.generiereUndSpeichereWoche(wochenstart, nichtVerfuegbar);
}

export async function ladeAnpassungen(montag: string) {
  return ZIELPLAN ? zielplan.ladeAnpassungen(montag) : fitness.ladeAnpassungen(montag);
}

export async function passePlanAn() {
  return ZIELPLAN ? zielplan.passePlanAn() : fitness.passePlanAn();
}

/** Restwoche nach dem Sync neu verteilen (nur Zielplan mit features.wocheNachSyncNeuBewerten) */
export async function bewerteWocheNeu(): Promise<boolean> {
  return ZIELPLAN ? zielplan.bewerteWocheNeu() : false;
}

export async function ladeZeitfenster(montag: string): Promise<Zeitfenster> {
  return ZIELPLAN ? zielplan.ladeZeitfenster(montag) : {};
}

export async function ladeRennrad(): Promise<zielplan.RennradEinstellung> {
  return ZIELPLAN ? zielplan.ladeRennrad() : { aktiv: false, muster: null };
}

export async function speichereRennradAktiv(aktiv: boolean): Promise<void> {
  if (ZIELPLAN) await zielplan.speichereRennradAktiv(aktiv);
}
