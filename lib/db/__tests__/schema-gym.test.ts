/**
 * Gym-Bereich: Die handgeschriebene Migration drizzle/gym/0001_gym.sql muss
 * exakt zu lib/db/schema-gym.ts passen (Spalten, Typen, Nullbarkeit) und
 * mehrfach laufen dürfen, ohne etwas zu ändern oder Daten zu verlieren.
 */
import { describe, expect, it } from "vitest";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import * as gym from "@/lib/db/schema-gym";
import { GYM_MIGRATIONEN, migrationsplan } from "@/scripts/db/migrationsplan.mjs";
import { fuehreAus, indexeVon, schemaVon } from "@/scripts/db/schema-werkzeug.mjs";

const drizzle = (f: string) => path.resolve(__dirname, "../../../drizzle", f);
type Schema = Record<string, Record<string, string>>;

async function migriere(db: PGlite) {
  const hat = (await db.query<{ t: string | null }>(`select to_regclass('public.activities') as t`)).rows[0].t != null;
  for (const f of migrationsplan(hat) as string[]) await fuehreAus(db, drizzle(f));
}

const tabellen = (Object.values(gym) as unknown[]).filter(
  (t): t is PgTable => typeof t === "object" && t != null && "getSQL" in t
);

describe("Gym-Schema", () => {
  it("die Gym-Migration läuft nach den gemeinsamen", () => {
    expect(GYM_MIGRATIONEN).toEqual(["gym/0001_gym.sql"]);
    expect((migrationsplan(false) as string[]).slice(-1)).toEqual(GYM_MIGRATIONEN);
    expect((migrationsplan(true) as string[]).slice(-1)).toEqual(GYM_MIGRATIONEN);
  });

  it("Migration = Drizzle-Definition: jede Tabelle, Spalte, jeder Typ und jede Nullbarkeit", async () => {
    const db = new PGlite();
    await migriere(db);
    const ist = (await schemaVon(db)) as Schema;
    expect(tabellen.length).toBe(11);
    for (const t of tabellen) {
      const cfg = getTableConfig(t);
      const spalten = ist[cfg.name];
      expect(spalten, cfg.name).toBeDefined();
      expect(Object.keys(spalten).sort(), cfg.name).toEqual(cfg.columns.map((c) => c.name).sort());
      for (const c of cfg.columns) {
        const [typ, nullbar] = spalten[c.name].split("|");
        expect(typ, `${cfg.name}.${c.name}`).toBe(c.getSQLType());
        expect(nullbar, `${cfg.name}.${c.name} nullbar`).toBe(c.notNull ? "NO" : "YES");
      }
      // Indexe der Definition existieren
      const idx = await indexeVon(db);
      for (const i of cfg.indexes) expect(Object.keys(idx), cfg.name).toContain(i.config.name);
    }
  }, 60_000);

  it("idempotent auf einer bestehenden Datenbank: zweiter Lauf ändert nichts, Daten bleiben", async () => {
    const db = new PGlite();
    await migriere(db);
    await db.exec(`insert into activities (id, typ, start_zeit, dauer_s) values (1, 'strength_training', now(), 3600)`);
    await db.exec(`insert into gym_garmin_roh (activity_id, hash, antwort) values (1, 'h', '{"exerciseSets": []}')`);
    const vorher = await schemaVon(db);
    await migriere(db); // bestehende DB → angleichen.sql + Folgemigrationen + Gym
    expect(await schemaVon(db)).toEqual(vorher);
    expect((await db.query(`select hash from gym_garmin_roh`)).rows).toEqual([{ hash: "h" }]);
  }, 60_000);

  it("Rohdaten brauchen eine existierende Aktivität (Fremdschlüssel)", async () => {
    const db = new PGlite();
    await migriere(db);
    await expect(db.exec(`insert into gym_garmin_roh (activity_id, hash, antwort) values (42, 'h', '{}')`)).rejects.toThrow(/foreign key/);
  }, 60_000);
});
