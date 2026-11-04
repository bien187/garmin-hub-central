import { eq } from "drizzle-orm";
import { getDb, tables } from "@/lib/db";
import { EP_PRUEFUNG } from "./ep/termine";
import { Profil, PROFIL_DEFAULTS } from "./profil-typen";

export { hrZonen, PROFIL_DEFAULTS } from "./profil-typen";
export type { Profil } from "./profil-typen";

export async function ladeProfil(): Promise<Profil> {
  const db = getDb();
  const rows = await db
    .select()
    .from(tables.appSettings)
    .where(eq(tables.appSettings.key, "profil"));
  const gespeichert = (rows[0]?.value ?? {}) as Partial<Profil>;
  // Der EP-Termin ist fixiert. Ein alter gespeicherter Wert darf den
  // Prüfungstermin nicht verschieben.
  return { ...PROFIL_DEFAULTS, ...gespeichert, epDatum: EP_PRUEFUNG.datum };
}

export async function speichereProfil(patch: Partial<Profil>): Promise<Profil> {
  const db = getDb();
  const aktuell = await ladeProfil();
  const neu = { ...aktuell, ...patch };
  await db
    .insert(tables.appSettings)
    .values({ key: "profil", value: neu })
    .onConflictDoUpdate({ target: tables.appSettings.key, set: { value: neu } });
  return neu;
}
