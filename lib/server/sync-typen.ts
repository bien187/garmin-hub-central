import { feature } from "@/config/athlet";

/**
 * Typen des kombinierten Syncs (Bridge `sync` mit `typen`), wichtigste
 * zuerst. Wägungen der Waage nur mit features.gewicht. Gemeinsam für den
 * Sync-Knopf (/api/sync, typ "alle") und den nächtlichen Cron.
 */
export function alleSyncTypen(): string[] {
  return ["activities", "health", "gewicht", "zonen", "schlaf"].filter((t) => t !== "gewicht" || feature("gewicht"));
}
