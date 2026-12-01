/**
 * Standard, ob eine Einheit an Garmin geht — je Plan-Familie:
 *  - fitness-block (Ben): Läufe ja, Gym/Ruhe nein (./fitness-plan-sync.ts)
 *  - Zielplan (Jere, Joël): Regeln ihrer Generatoren (./zielplan-sync.ts)
 * Pro Einheit in der UI überschreibbar.
 */
import { ZIELPLAN } from "@/lib/engine/variante";
import * as fitness from "./fitness-plan-sync";
import * as zielplan from "./zielplan-sync";

export function standardSyncToGarmin(typ: string): boolean {
  return ZIELPLAN ? zielplan.standardSyncToGarmin(typ) : fitness.standardSyncToGarmin(typ);
}

/** EP-Einträge sind fix: nicht an Garmin, nicht löschbar, nicht umtypisierbar */
export function istFixerEpEintrag(e: { typ: string }): boolean {
  return e.typ === "ep";
}
