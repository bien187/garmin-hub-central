/**
 * Import Ebene 1 → Ebene 2 gegen echtes Postgres (PGlite, in-memory) mit
 * allen Migrationen. Synthetische Garmin-Antworten (lib/gym/__tests__/hilfen.ts).
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { importiereKrafttrainings, speichereImportStand } from "../import";
import { alsGymDb, antwort, migrierteDb, pause, satz } from "../../__tests__/hilfen";

let basis: PGlite;
beforeAll(async () => {
  basis = await migrierteDb();
}, 60_000);

async function neueDb() {
  const pg = (await basis.clone()) as PGlite;
  return { pg, db: alsGymDb(pg) };
}

async function aktivitaet(
  pg: PGlite,
  id: number,
  o: { typ?: string; start?: string; dauer?: number; geloescht?: boolean } = {}
) {
  await pg.query(`insert into activities (id, typ, start_zeit, dauer_s, deleted_at) values ($1, $2, $3, $4, $5)`, [
    id,
    o.typ ?? "strength_training",
    o.start ?? "2026-11-30T17:00:00Z",
    o.dauer ?? 3600,
    o.geloescht ? "2026-12-01T08:00:00Z" : null,
  ]);
}

async function roh(pg: PGlite, id: number, hash: string, daten: unknown, abgerufen = "2026-11-30T19:00:00Z") {
  await pg.query(
    `insert into gym_garmin_roh (activity_id, hash, abgerufen_am, antwort) values ($1, $2, $3, $4::jsonb)
     on conflict (activity_id, hash) do nothing`,
    [id, hash, abgerufen, JSON.stringify(daten)]
  );
}

const zahl = async (pg: PGlite, sql: string, p: unknown[] = []) =>
  Number((await pg.query<{ n: number }>(`select count(*)::int as n from (${sql}) x`, p)).rows[0].n);

/** Ausschnitt Fullbody A: Chest Press (3. Satz von Garmin als Liegestütz erkannt), Shoulder Press */
const fullbodyA = antwort(
  satz({ kat: "CHEST_PRESS", kg: 55, wdh: 10 }),
  pause(120),
  satz({ kat: "CHEST_PRESS", kg: 55, wdh: 9 }),
  pause(120),
  satz({ kat: "PUSH_UP", kg: 55, wdh: 8, alt: [{ kat: "CHEST_PRESS", p: 30 }] }),
  pause(240),
  satz({ kat: "SHOULDER_PRESS", kg: 35, wdh: 10 }),
  pause(120),
  satz({ kat: "SHOULDER_PRESS", kg: 35, wdh: 8 })
);

describe("Gym-Import: Garmin-Rohdaten → normalisierte Workouts", () => {
  it("neues Krafttraining: Workout, Übungen und Sätze; Rohdaten bleiben unverändert", async () => {
    const { pg, db } = await neueDb();
    await aktivitaet(pg, 1001);
    await roh(pg, 1001, "h1", fullbodyA);

    const r = await importiereKrafttrainings(db);
    expect(r).toMatchObject({ neu: 1, neuAufgebaut: 0, markiert: 0, offen: 0, fehler: [] });

    const w = (
      await pg.query<Record<string, unknown>>(
        `select id, roh_hash, datum::text as datum, status, matcher_version, hinweis from gym_workouts`
      )
    ).rows;
    expect(w).toEqual([
      { id: expect.any(String), roh_hash: "h1", datum: "2026-11-30", status: "pruefen", matcher_version: 0, hinweis: null },
    ]);
    const u = (
      await pg.query(`select position, garmin_kategorie, status, zuordnung, uebung_id from gym_workout_uebungen order by position`)
    ).rows;
    expect(u).toEqual([
      { position: 0, garmin_kategorie: "CHEST_PRESS", status: "ungeplant", zuordnung: "offen", uebung_id: null },
      { position: 1, garmin_kategorie: "SHOULDER_PRESS", status: "ungeplant", zuordnung: "offen", uebung_id: null },
    ]);
    const s = (
      await pg.query(
        `select s.garmin_satz_index as i, s.position, s.wdh, s.gewicht_kg as kg, u.position as uebung
         from gym_saetze s join gym_workout_uebungen u on u.id = s.workout_uebung_id order by s.garmin_satz_index`
      )
    ).rows;
    expect(s).toEqual([
      { i: 0, position: 0, wdh: 10, kg: 55, uebung: 0 },
      { i: 1, position: 1, wdh: 9, kg: 55, uebung: 0 },
      { i: 2, position: 2, wdh: 8, kg: 55, uebung: 0 },
      { i: 3, position: 0, wdh: 10, kg: 35, uebung: 1 },
      { i: 4, position: 1, wdh: 8, kg: 35, uebung: 1 },
    ]);
    const original = (await pg.query<{ antwort: unknown }>(`select antwort from gym_garmin_roh`)).rows;
    expect(original).toEqual([{ antwort: fullbodyA }]);
  });

  it("Kalendertag in Europe/Zurich (spätes Training gehört zum nächsten Tag)", async () => {
    const { pg, db } = await neueDb();
    await aktivitaet(pg, 1002, { start: "2026-11-30T23:30:00Z" });
    await roh(pg, 1002, "h1", fullbodyA);
    await importiereKrafttrainings(db);
    expect((await pg.query(`select datum::text as d from gym_workouts`)).rows).toEqual([{ d: "2026-12-01" }]);
  });

  it("idempotent: ein zweiter Lauf speichert nichts doppelt", async () => {
    const { pg, db } = await neueDb();
    await aktivitaet(pg, 1003);
    await roh(pg, 1003, "h1", fullbodyA);
    await importiereKrafttrainings(db);
    const r2 = await importiereKrafttrainings(db);
    expect(r2).toMatchObject({ neu: 0, neuAufgebaut: 0, markiert: 0 });
    expect(await zahl(pg, `select 1 from gym_workouts`)).toBe(1);
    expect(await zahl(pg, `select 1 from gym_saetze`)).toBe(5);
  });

  it("mehrere Krafttrainings am selben Tag werden getrennt verarbeitet", async () => {
    const { pg, db } = await neueDb();
    await aktivitaet(pg, 1004, { start: "2026-11-30T07:00:00Z" });
    await aktivitaet(pg, 1005, { start: "2026-11-30T17:00:00Z" });
    await roh(pg, 1004, "a", fullbodyA);
    await roh(pg, 1005, "b", antwort(satz({ kat: "CURL", kg: 14 })));
    expect((await importiereKrafttrainings(db)).neu).toBe(2);
    expect(await zahl(pg, `select 1 from gym_workouts where datum = '2026-11-30'`)).toBe(2);
  });

  it("dieselbe Rohdaten-Version kann nur einmal gespeichert werden; doppelte Sätze verhindert die Datenbank", async () => {
    const { pg, db } = await neueDb();
    await aktivitaet(pg, 1006);
    await roh(pg, 1006, "h1", fullbodyA);
    await roh(pg, 1006, "h1", fullbodyA, "2026-12-01T05:00:00Z");
    expect(await zahl(pg, `select 1 from gym_garmin_roh`)).toBe(1);
    await importiereKrafttrainings(db);
    const s = (await pg.query<{ workout_id: string; workout_uebung_id: string }>(`select workout_id, workout_uebung_id from gym_saetze limit 1`)).rows[0];
    await expect(
      pg.query(
        `insert into gym_saetze (id, workout_id, workout_uebung_id, garmin_satz_index, position) values ('x', $1, $2, 0, 9)`,
        [s.workout_id, s.workout_uebung_id]
      )
    ).rejects.toThrow(/duplicate key/);
    await expect(pg.query(`insert into gym_workouts (id, activity_id, roh_hash, datum, start_zeit) select 'y', activity_id, 'h', datum, start_zeit from gym_workouts`)).rejects.toThrow(/duplicate key/);
  });

  it("geänderte Garmin-Daten bauen ein ungeprüftes Workout neu auf — Ebene 1 behält beide Versionen", async () => {
    const { pg, db } = await neueDb();
    await aktivitaet(pg, 1007);
    await roh(pg, 1007, "h1", fullbodyA);
    await importiereKrafttrainings(db);
    const id = (await pg.query<{ id: string }>(`select id from gym_workouts`)).rows[0].id;

    // In Garmin Connect wurde der letzte Satz gelöscht
    const korrigiert = antwort(...fullbodyA.exerciseSets.slice(0, -2));
    await roh(pg, 1007, "h2", korrigiert, "2026-12-01T05:00:00Z");
    const r = await importiereKrafttrainings(db);
    expect(r).toMatchObject({ neu: 0, neuAufgebaut: 1 });
    expect((await pg.query(`select id, roh_hash from gym_workouts`)).rows).toEqual([{ id, roh_hash: "h2" }]);
    expect(await zahl(pg, `select 1 from gym_saetze`)).toBe(4);
    expect(await zahl(pg, `select 1 from gym_workout_uebungen`)).toBe(2);
    expect(await zahl(pg, `select 1 from gym_garmin_roh where activity_id = 1007`)).toBe(2);
  });

  it("bestätigte Workouts werden nie überschrieben — nur ein Hinweis, einmalig", async () => {
    const { pg, db } = await neueDb();
    await aktivitaet(pg, 1008);
    await roh(pg, 1008, "h1", fullbodyA);
    await importiereKrafttrainings(db);
    await pg.query(`update gym_workouts set status = 'bestaetigt'`);
    await roh(pg, 1008, "h2", antwort(satz()), "2026-12-01T05:00:00Z");

    expect((await importiereKrafttrainings(db)).markiert).toBe(1);
    expect((await pg.query(`select roh_hash, status, hinweis from gym_workouts`)).rows).toEqual([
      { roh_hash: "h1", status: "bestaetigt", hinweis: "garmin_geaendert" },
    ]);
    expect(await zahl(pg, `select 1 from gym_saetze`)).toBe(5);
    expect((await importiereKrafttrainings(db)).markiert).toBe(0);
  });

  it("korrigierte Workouts (Korrekturprotokoll) werden ebenfalls nicht neu aufgebaut", async () => {
    const { pg, db } = await neueDb();
    await aktivitaet(pg, 1009);
    await roh(pg, 1009, "h1", fullbodyA);
    await importiereKrafttrainings(db);
    const id = (await pg.query<{ id: string }>(`select id from gym_workouts`)).rows[0].id;
    await pg.query(
      `insert into gym_korrekturen (id, workout_id, ziel, ziel_id, feld, alt, neu) values ('k1', $1, 'gym_saetze', 's', 'wdh', '8', '9')`,
      [id]
    );
    await roh(pg, 1009, "h2", antwort(satz()), "2026-12-01T05:00:00Z");
    expect(await importiereKrafttrainings(db)).toMatchObject({ neuAufgebaut: 0, markiert: 1 });
    expect(await zahl(pg, `select 1 from gym_saetze`)).toBe(5);
  });

  it("nur Krafttrainings: Läufe und Geräte ohne Sätze bleiben draussen (und werden nicht jedes Mal neu geprüft)", async () => {
    const { pg, db } = await neueDb();
    await aktivitaet(pg, 1010, { typ: "running" });
    await aktivitaet(pg, 1011, { typ: "fitness_equipment" });
    await aktivitaet(pg, 1012, { typ: "fitness_equipment" });
    await roh(pg, 1010, "r", { exerciseSets: [] });
    await roh(pg, 1011, "e", { exerciseSets: [] });
    await roh(pg, 1012, "k", antwort(satz({ kat: "LEG_PRESS", kg: 120 })));

    expect((await importiereKrafttrainings(db)).neu).toBe(1);
    expect((await pg.query(`select activity_id::int as a from gym_workouts`)).rows).toEqual([{ a: 1012 }]);
    const ignoriert = (await pg.query<{ value: Record<string, string> }>(`select value from sync_state where key = 'gym_ignoriert'`)).rows[0].value;
    expect(ignoriert).toEqual({ "1010": "r", "1011": "e" });
    // Neue Garmin-Version einer ignorierten Aktivität wird wieder geprüft
    await roh(pg, 1011, "e2", antwort(satz({ kat: "ROW", kg: 40 })), "2026-12-01T05:00:00Z");
    expect((await importiereKrafttrainings(db)).neu).toBe(1);
  });

  it("gelöschte Aktivitäten werden nicht importiert", async () => {
    const { pg, db } = await neueDb();
    await aktivitaet(pg, 1013, { geloescht: true });
    await roh(pg, 1013, "h1", fullbodyA);
    expect((await importiereKrafttrainings(db)).neu).toBe(0);
  });

  it("Krafttraining ohne Sätze: Workout mit Hinweis statt erfundener Werte", async () => {
    const { pg, db } = await neueDb();
    await aktivitaet(pg, 1014);
    await roh(pg, 1014, "h1", { exerciseSets: [] });
    await importiereKrafttrainings(db);
    expect((await pg.query(`select status, hinweis from gym_workouts`)).rows).toEqual([{ status: "pruefen", hinweis: "keine_saetze" }]);
    expect(await zahl(pg, `select 1 from gym_workout_uebungen`)).toBe(0);
  });

  it("Limit: neueste zuerst, der Rest folgt beim nächsten Lauf (Historie)", async () => {
    const { pg, db } = await neueDb();
    for (const [id, tag] of [[1015, "2026-11-01"], [1016, "2026-11-15"], [1017, "2026-11-29"]] as const) {
      await aktivitaet(pg, id, { start: `${tag}T17:00:00Z` });
      await roh(pg, id, `h${id}`, fullbodyA);
    }
    expect(await importiereKrafttrainings(db, { limit: 2 })).toMatchObject({ neu: 2, offen: 1 });
    expect((await pg.query(`select activity_id::int as a from gym_workouts order by 1`)).rows).toEqual([{ a: 1016 }, { a: 1017 }]);
    expect(await importiereKrafttrainings(db, { limit: 2 })).toMatchObject({ neu: 1, offen: 0 });
  });

  it("ein Fehler lässt nichts halb gespeichert und stoppt die übrigen Workouts nicht", async () => {
    const { pg, db } = await neueDb();
    await aktivitaet(pg, 1018, { start: "2026-11-30T17:00:00Z" });
    await aktivitaet(pg, 1019, { start: "2026-11-29T17:00:00Z" });
    // 3 Mrd. Wiederholungen sprengen die Integer-Spalte → Insert schlägt mitten in der Transaktion fehl
    await roh(pg, 1018, "kaputt", antwort(satz({ kat: "CURL", wdh: 3e9 })));
    await roh(pg, 1019, "ok", fullbodyA);

    const r = await importiereKrafttrainings(db);
    expect(r.neu).toBe(1);
    expect(r.fehler).toEqual([{ activityId: 1018, meldung: expect.any(String) }]);
    expect((await pg.query(`select activity_id::int as a from gym_workouts`)).rows).toEqual([{ a: 1019 }]);
    expect(await zahl(pg, `select 1 from gym_workout_uebungen u join gym_workouts w on w.id = u.workout_id where w.activity_id = 1018`)).toBe(0);
  });

  it("Import-Stand wird für die Anzeige gespeichert", async () => {
    const { pg, db } = await neueDb();
    await speichereImportStand(db, { neu: 2, neuAufgebaut: 0, markiert: 0, offen: 0, fehler: [] });
    const v = (await pg.query<{ value: Record<string, unknown> }>(`select value from sync_state where key = 'gym_import'`)).rows[0].value;
    expect(v).toMatchObject({ neu: 2, fehler: [], zeit: expect.any(String) });
  });
});
