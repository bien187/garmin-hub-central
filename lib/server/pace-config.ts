import { eq } from "drizzle-orm";
import { getDb, tables } from "@/lib/db";

export interface PaceKonfiguration {
  /** Referenzpuls für „Pace bei gleichem Puls"; null = automatisch aus Daten */
  refHr: number | null;
  /** Halbe Breite des HF-Bandes in bpm */
  toleranzBpm: number;
  quelle: "auto" | "manuell";
}

export const PACE_KONFIG_KEY = "pace_ref_hr";

export const PACE_KONFIG_DEFAULTS: PaceKonfiguration = {
  refHr: null,
  toleranzBpm: 3,
  quelle: "auto",
};

export async function ladePaceKonfiguration(): Promise<PaceKonfiguration> {
  try {
    const db = getDb();
    const rows = await db
      .select()
      .from(tables.appSettings)
      .where(eq(tables.appSettings.key, PACE_KONFIG_KEY));
    const gespeichert = (rows[0]?.value ?? {}) as Partial<PaceKonfiguration>;
    const toleranz =
      typeof gespeichert.toleranzBpm === "number" &&
      gespeichert.toleranzBpm >= 1 &&
      gespeichert.toleranzBpm <= 12
        ? Math.round(gespeichert.toleranzBpm)
        : PACE_KONFIG_DEFAULTS.toleranzBpm;
    const refHr =
      typeof gespeichert.refHr === "number" &&
      gespeichert.refHr > 80 &&
      gespeichert.refHr < 220
        ? Math.round(gespeichert.refHr)
        : null;
    // Alte Einträge ohne quelle waren automatisch abgeleitet.
    const quelle = gespeichert.quelle === "manuell" ? "manuell" : "auto";
    return { refHr, toleranzBpm: toleranz, quelle };
  } catch {
    return PACE_KONFIG_DEFAULTS;
  }
}

export async function speicherePaceKonfiguration(
  patch: Partial<PaceKonfiguration>
): Promise<PaceKonfiguration> {
  const db = getDb();
  const aktuell = await ladePaceKonfiguration();
  const neu: PaceKonfiguration = {
    refHr: patch.refHr !== undefined ? patch.refHr : aktuell.refHr,
    toleranzBpm:
      patch.toleranzBpm !== undefined
        ? Math.round(patch.toleranzBpm)
        : aktuell.toleranzBpm,
    quelle: patch.quelle ?? aktuell.quelle,
  };
  await db
    .insert(tables.appSettings)
    .values({ key: PACE_KONFIG_KEY, value: neu })
    .onConflictDoUpdate({
      target: tables.appSettings.key,
      set: { value: neu },
    });
  return neu;
}
