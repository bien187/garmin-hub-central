/**
 * Migrationen gegen echtes Postgres (PGlite, in-memory): frische Datenbank,
 * bestehende aktuelle Datenbank (Ben/Jere) und Joëls ältere Datenbank
 * (Schema aus garmin-hub-joel, drizzle/legacy/joel) über den gleichen
 * Migrationsplan wie scripts/db/migrate.mjs.
 */
import { describe, expect, it } from "vitest";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { migrationsplan } from "@/scripts/db/migrationsplan.mjs";
import { fremdschluesselVon, fuehreAus, indexeVon, schemaVon } from "@/scripts/db/schema-werkzeug.mjs";

const drizzle = (f: string) => path.resolve(__dirname, "../../../drizzle", f);
type Schema = Record<string, Record<string, string>>;

async function migriere(db: PGlite) {
  const hat = (await db.query<{ t: string | null }>(`select to_regclass('public.activities') as t`)).rows[0].t != null;
  for (const f of migrationsplan(hat) as string[]) await fuehreAus(db, drizzle(f));
}

async function frisch(): Promise<PGlite> {
  const db = new PGlite();
  await migriere(db);
  return db;
}

/** Typ ohne Nullbarkeit/Default — für den Vergleich mit nachträglich ergänzten Spalten */
const nurTyp = (s: Schema) =>
  Object.fromEntries(Object.entries(s).map(([t, c]) => [t, Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v.split("|")[0]]))]));

describe("Datenbank-Migrationen", () => {
  it("frische Datenbank: Schema vollständig, zweiter Lauf ändert nichts", async () => {
    const db = await frisch();
    const vorher = (await schemaVon(db)) as Schema;
    expect(Object.keys(vorher)).toContain("benchmarks");
    expect(Object.keys(vorher)).toContain("ep_benchmarks");
    await migriere(db); // bestehende DB → angleichen.sql + Folgemigrationen
    expect(await schemaVon(db)).toEqual(vorher);
  }, 60_000);

  it("Joëls ältere Datenbank wird additiv auf das gemeinsame Schema gebracht — ohne Datenverlust", async () => {
    const soll = (await schemaVon(await frisch())) as Schema;
    const db = new PGlite();
    await fuehreAus(db, drizzle("legacy/joel/0000_init.sql"));
    await fuehreAus(db, drizzle("legacy/joel/0001_schlaf.sql"));
    await fuehreAus(db, drizzle("legacy/joel/0002_trainingssystem.sql")); // Stand 83c7852
    // Bestandsdaten, die erhalten bleiben müssen
    await db.exec(`insert into benchmarks (id, datum, typ, wert) values ('b1', '2026-10-01', 'plank', 75)`);
    await db.exec(`insert into app_settings (key, value) values ('profil', '{"name":"J","gymTage":[0,3]}')`);
    await db.exec(`insert into planned_workouts (id, datum, typ, titel, dauer_min, fest) values ('p1', '2026-11-30', 'kraft_gym', 'Oberkörper', 60, true)`);
    await db.exec(`insert into trainings_tagebuch (id, datum, typ, antworten) values ('t1', '2026-11-30', 'kraft', '{"rpe":7}')`);
    const altTabellen = Object.keys(await schemaVon(db));

    await migriere(db);
    await migriere(db); // idempotent
    const ist = (await schemaVon(db)) as Schema;

    // Jede Tabelle und Spalte des gemeinsamen Schemas existiert mit gleichem Typ
    const sollT = nurTyp(soll), istT = nurTyp(ist);
    for (const [t, cols] of Object.entries(sollT)) expect(istT[t], t).toMatchObject(cols);
    // Nichts gelöscht: alle alten Tabellen sind noch da (z. B. activity_metrics)
    for (const t of altTabellen) expect(Object.keys(ist)).toContain(t);
    // Daten unverändert
    expect((await db.query(`select wert from benchmarks where id = 'b1'`)).rows).toEqual([{ wert: 75 }]);
    expect((await db.query(`select dauer_min, fest, phase from planned_workouts where id = 'p1'`)).rows).toEqual([
      { dauer_min: 60, fest: true, phase: null },
    ]);
    expect((await db.query(`select antworten from trainings_tagebuch where id = 't1'`)).rows).toEqual([{ antworten: { rpe: 7 } }]);
    expect((await db.query<{ value: { gymTage: number[] } }>(`select value from app_settings where key = 'profil'`)).rows[0].value.gymTage).toEqual([0, 3]);
    // Indexe und Fremdschlüssel des gemeinsamen Schemas vorhanden
    const referenz = await frisch();
    const sollIdx = Object.keys(await indexeVon(referenz));
    expect(Object.keys(await indexeVon(db))).toEqual(expect.arrayContaining(sollIdx));
    const sollFk = await fremdschluesselVon(referenz);
    expect(Object.keys(sollFk).length).toBeGreaterThan(0); // Waage: gewicht_bedingungen → gewicht_messungen
    expect(await fremdschluesselVon(db)).toMatchObject(sollFk);
  }, 60_000);
});
