/**
 * Erzeugt drizzle/angleichen.sql: das GESAMTE gemeinsame Schema als
 * idempotente Befehle (CREATE TABLE / ADD COLUMN / CREATE INDEX IF NOT EXISTS).
 * Bringt eine ältere Datenbank (z. B. Joëls garmin-hub-joel) auf den Stand der
 * gemeinsamen Codebasis, ohne bestehende Daten anzufassen; auf aktuellen
 * Datenbanken ist es ein No-op. Neu erzeugen nach jeder Schema-Änderung:
 *   node scripts/db/erzeuge-angleichen.mjs
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { STANDARD_MIGRATIONEN, fuehreAus, wurzel } from "./schema-werkzeug.mjs";

const db = new PGlite();
for (const m of STANDARD_MIGRATIONEN) await fuehreAus(db, path.join(wurzel, "drizzle", m));

const spalten = (await db.query(`
  select c.table_name t, c.column_name c, format_type(a.atttypid, a.atttypmod) typ, c.is_nullable n, c.column_default def
  from information_schema.columns c
  join pg_attribute a on a.attrelid = ('public.' || quote_ident(c.table_name))::regclass and a.attname = c.column_name
  where c.table_schema = 'public' order by c.table_name, c.ordinal_position`)).rows;
const pks = (await db.query(`
  select tc.table_name t, string_agg(quote_ident(k.column_name), ', ' order by k.ordinal_position) cols
  from information_schema.table_constraints tc
  join information_schema.key_column_usage k on k.constraint_name = tc.constraint_name and k.table_name = tc.table_name
  where tc.table_schema = 'public' and tc.constraint_type = 'PRIMARY KEY' group by tc.table_name`)).rows;
const pk = Object.fromEntries(pks.map((p) => [p.t, p.cols]));
const idx = (await db.query(`select indexdef d from pg_indexes where schemaname = 'public' and indexname not like '%_pkey' order by indexname`)).rows;
const fks = (await db.query(`
  select c.conname n, t.relname t, pg_get_constraintdef(c.oid) d
  from pg_constraint c join pg_class t on t.oid = c.conrelid join pg_namespace s on s.oid = t.relnamespace
  where s.nspname = 'public' and c.contype = 'f' order by 1`)).rows;

const nachTabelle = {};
for (const s of spalten) (nachTabelle[s.t] ??= []).push(s);
const q = (x) => `"${x}"`;
const def = (s) => (s.def ? ` DEFAULT ${s.def}` : "");
const aus = [
  "-- ERZEUGT von scripts/db/erzeuge-angleichen.mjs — nicht von Hand ändern.",
  "-- Idempotent: legt fehlende Tabellen, Spalten, Indexe und Fremdschlüssel an, ändert/löscht nie etwas.",
  "-- NOT NULL ohne Default wird bei nachträglich ergänzten Spalten nicht erzwungen (bestehende Zeilen).",
];
for (const [t, cols] of Object.entries(nachTabelle)) {
  const zeilen = cols.map((s) => `\t${q(s.c)} ${s.typ}${def(s)}${s.n === "NO" ? " NOT NULL" : ""}`);
  if (pk[t]) zeilen.push(`\tPRIMARY KEY (${pk[t]})`);
  aus.push(`CREATE TABLE IF NOT EXISTS ${q(t)} (\n${zeilen.join(",\n")}\n);`);
  for (const s of cols) {
    const nn = s.n === "NO" && s.def ? " NOT NULL" : "";
    aus.push(`ALTER TABLE ${q(t)} ADD COLUMN IF NOT EXISTS ${q(s.c)} ${s.typ}${def(s)}${nn};`);
  }
}
for (const { d } of idx) aus.push(d.replace(/^CREATE (UNIQUE )?INDEX /, "CREATE $1INDEX IF NOT EXISTS ") + ";");
// Fremdschlüssel nur anlegen, wenn es sie noch nicht gibt
for (const f of fks) {
  aus.push(
    `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '${f.n}') THEN ` +
      `ALTER TABLE ${q(f.t)} ADD CONSTRAINT ${q(f.n)} ${f.d}; END IF; END $$;`
  );
}
writeFileSync(path.join(wurzel, "drizzle", "angleichen.sql"), aus.join("\n--> statement-breakpoint\n") + "\n");
console.log(`drizzle/angleichen.sql: ${Object.keys(nachTabelle).length} Tabellen, ${spalten.length} Spalten, ${idx.length} Indexe, ${fks.length} Fremdschlüssel`);
