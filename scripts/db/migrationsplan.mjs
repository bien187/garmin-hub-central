/**
 * Reihenfolge der Migrationen — von scripts/db/migrate.mjs und den Tests
 * (lib/db/__tests__/migration.test.ts) gemeinsam genutzt.
 *
 *  - Leere Datenbank: 0000_init (Basisschema), dann alle weiteren.
 *  - Bestehende Datenbank (Tabelle `activities` existiert): zuerst
 *    angleichen.sql (legt Fehlendes idempotent an — z. B. Joëls älteres
 *    Schema), dann alle weiteren. Alle Dateien ausser 0000 sind idempotent.
 */
export const FOLGEMIGRATIONEN = [
  "0001_whole_wasp.sql",
  "0002_schlaf.sql",
  "0003_gewicht.sql",
  "0004_rs_messwerte.sql",
  "0005_rs_trainingssystem.sql",
  "0006_wrapped.sql",
  "0007_strength_garmin_name.sql",
];

export function migrationsplan(datenbankHatTabellen) {
  return [datenbankHatTabellen ? "angleichen.sql" : "0000_init.sql", ...FOLGEMIGRATIONEN];
}
