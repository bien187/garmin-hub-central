/**
 * Hilfen für Migrationsprüfungen mit PGlite (In-Memory-Postgres, keine echte DB).
 * Genutzt von scripts/db/erzeuge-angleichen.mjs und lib/db/__tests__/migration.test.ts.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

export const STANDARD_MIGRATIONEN = [
  "0000_init.sql",
  "0001_whole_wasp.sql",
  "0002_schlaf.sql",
  "0003_gewicht.sql",
  "0004_rs_messwerte.sql",
  "0005_rs_trainingssystem.sql",
  "0006_wrapped.sql",
  "0007_strength_garmin_name.sql",
];

export function befehle(datei) {
  return readFileSync(datei, "utf8").split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean);
}

export async function fuehreAus(db, datei) {
  for (const b of befehle(datei)) await db.exec(b);
}

/** Spalten aller Tabellen: { tabelle: { spalte: "typ|nullbar|default" } } */
export async function schemaVon(db) {
  const r = await db.query(`
    select table_name t, column_name c, data_type d, udt_name u, is_nullable n, column_default def
    from information_schema.columns where table_schema = 'public' order by 1, ordinal_position`);
  const s = {};
  for (const z of r.rows) (s[z.t] ??= {})[z.c] = `${z.d === "USER-DEFINED" || z.d === "ARRAY" ? z.u : z.d}|${z.n}|${z.def ?? ""}`;
  return s;
}

export async function indexeVon(db) {
  const r = await db.query(`select indexname i, indexdef d from pg_indexes where schemaname = 'public' order by 1`);
  return Object.fromEntries(r.rows.map((z) => [z.i, z.d]));
}

export const wurzel = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");

/** Fremdschlüssel: { name: "tabelle: definition" } */
export async function fremdschluesselVon(db) {
  const r = await db.query(`
    select c.conname n, t.relname t, pg_get_constraintdef(c.oid) d
    from pg_constraint c join pg_class t on t.oid = c.conrelid join pg_namespace s on s.oid = t.relnamespace
    where s.nspname = 'public' and c.contype = 'f' order by 1`);
  return Object.fromEntries(r.rows.map((z) => [z.n, `${z.t}: ${z.d}`]));
}
