/**
 * Gym-Import nach jedem Sync (aus recomputeAll(), nur mit features.gym).
 * Wirft nie: Fehler landen sichtbar in sync_state["gym_import"], die übrige
 * Neuberechnung läuft weiter.
 */
import { getDb } from "@/lib/db";
import { importiereKrafttrainings, speichereImportStand, type GymDb, type ImportErgebnis } from "./import";

/** Je Lauf höchstens so viele Workouts — der Rest folgt beim nächsten Sync (60-s-Budget) */
const LIMIT_JE_LAUF = 40;

export async function gymImportNachSync(): Promise<ImportErgebnis | null> {
  const db = getDb() as unknown as GymDb;
  try {
    const r = await importiereKrafttrainings(db, { limit: LIMIT_JE_LAUF });
    await speichereImportStand(db, r);
    return r;
  } catch (e) {
    const meldung = e instanceof Error ? e.message.slice(0, 160) : "Unbekannter Fehler";
    await speichereImportStand(db, { neu: 0, neuAufgebaut: 0, markiert: 0, offen: 0, fehler: [{ activityId: 0, meldung }] }).catch(
      () => {}
    );
    return null;
  }
}
