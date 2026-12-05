/**
 * Lesende Abfragen der Gym-Seiten gegen echtes Postgres (PGlite) — Workouts
 * entstehen über den echten Import aus synthetischen Garmin-Antworten.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { importiereKrafttrainings } from "../import";
import { ladeGymUebersicht, ladeGymWorkout } from "../ansicht";
import { alsGymDb, antwort, migrierteDb, pause, satz } from "../../__tests__/hilfen";

let basis: PGlite;
beforeAll(async () => {
  basis = await migrierteDb();
}, 60_000);

async function neueDb() {
  const pg = (await basis.clone()) as PGlite;
  return { pg, db: alsGymDb(pg) };
}

async function training(pg: PGlite, id: number, start: string, daten: unknown, o: { typ?: string; name?: string } = {}) {
  await pg.query(`insert into activities (id, typ, name, start_zeit, dauer_s) values ($1, $2, $3, $4, 3600)`, [
    id,
    o.typ ?? "strength_training",
    o.name ?? "Krafttraining",
    start,
  ]);
  await pg.query(`insert into gym_garmin_roh (activity_id, hash, antwort) values ($1, 'h', $2::jsonb)`, [id, JSON.stringify(daten)]);
}

const brustSchulter = antwort(
  satz({ kat: "CHEST_PRESS", kg: 55, wdh: 10 }),
  pause(120),
  satz({ kat: "CHEST_PRESS", kg: 55, wdh: 8 }),
  pause(240),
  satz({ kat: "SHOULDER_PRESS", name: "DUMBBELL_SHOULDER_PRESS", kg: 20, wdh: 10 })
);

describe("Gym-Übersicht", () => {
  it("zählt sichtbare Workouts, diese Woche, zu prüfen; neueste zuerst mit Übungen, Sätzen und Volumen", async () => {
    const { pg, db } = await neueDb();
    await training(pg, 1, "2026-12-01T17:00:00Z", brustSchulter, { name: "Fullbody A" }); // Di dieser Woche
    await training(pg, 2, "2026-11-24T17:00:00Z", antwort(satz({ kat: "CURL", kg: 12, wdh: 10 }))); // Vorwoche
    await training(pg, 3, "2026-12-02T17:00:00Z", antwort(satz({ kat: "ROW", kg: 40 }))); // wird verworfen
    await training(pg, 4, "2026-12-03T17:00:00Z", antwort(satz({ kat: "ROW", kg: 40 }))); // Aktivität gelöscht
    await importiereKrafttrainings(db);
    await pg.query(`update gym_workouts set status = 'verworfen' where activity_id = 3`);
    await pg.query(`update activities set deleted_at = now() where id = 4`);

    const u = await ladeGymUebersicht(db, "2026-12-04");
    expect(u).toMatchObject({ anzahl: 2, dieseWoche: 1, zuPruefen: 2, letztesDatum: "2026-12-01" });
    expect(u.workouts.map((w) => [w.name, w.datum, w.uebungen, w.saetze, w.volumenKg])).toEqual([
      ["Fullbody A", "2026-12-01", 2, 3, 55 * 10 + 55 * 8 + 20 * 10],
      ["Krafttraining", "2026-11-24", 1, 1, 120],
    ]);
  });

  it("Volumen null, wenn kein Satz Wiederholungen UND Gewicht hat (nie 0)", async () => {
    const { pg, db } = await neueDb();
    await training(pg, 5, "2026-12-01T17:00:00Z", antwort(satz({ kat: "PULL_UP", kg: null, wdh: 8 })));
    await importiereKrafttrainings(db);
    expect((await ladeGymUebersicht(db, "2026-12-04")).workouts[0]).toMatchObject({ saetze: 1, volumenKg: null });
  });

  it("Garmin-Historie: wie viele Krafttrainings schon Rohdaten haben", async () => {
    const { pg, db } = await neueDb();
    await training(pg, 6, "2026-12-01T17:00:00Z", brustSchulter);
    await pg.query(`insert into activities (id, typ, start_zeit, dauer_s) values (7, 'strength_training', '2026-11-01T17:00:00Z', 3000)`);
    await pg.query(`insert into activities (id, typ, start_zeit, dauer_s) values (8, 'running', '2026-11-02T17:00:00Z', 3000)`);
    expect((await ladeGymUebersicht(db, "2026-12-04")).historie).toEqual({ geladen: 1, gesamt: 2 });
  });

  it("zeigt Import- und Abruffehler (ohne Trainingswerte)", async () => {
    const { pg, db } = await neueDb();
    await pg.query(
      `insert into sync_state (key, value) values ('gym_import', '{"zeit":"2026-12-04T06:00:00Z","fehler":[{"activityId":1,"meldung":"kaputt"}]}'),
       ('kraft', '{"letzterFehler":{"activityId":2,"fehler":"TimeoutError"}}')`
    );
    const u = await ladeGymUebersicht(db, "2026-12-04");
    expect(u.import).toEqual({ zeit: "2026-12-04T06:00:00Z", fehler: ["Import: kaputt", "Garmin-Abruf: TimeoutError"] });
    expect(u.workouts).toEqual([]);
    expect(u.letztesDatum).toBeNull();
  });
});

describe("Workout-Detail", () => {
  it("Übungen mit lesbarer Garmin-Erkennung, Sätze in Reihenfolge, Volumen je Übung und gesamt", async () => {
    const { pg, db } = await neueDb();
    await training(pg, 10, "2026-12-01T17:00:00Z", brustSchulter, { name: "Fullbody A" });
    await importiereKrafttrainings(db);
    const id = (await pg.query<{ id: string }>(`select id from gym_workouts`)).rows[0].id;

    const d = (await ladeGymWorkout(db, id))!;
    expect(d).toMatchObject({ name: "Fullbody A", datum: "2026-12-01", status: "pruefen", saetze: 3, volumenKg: 1190 });
    expect(d.uebungen.map((u) => [u.name, u.zuordnung, u.saetze.map((s) => [s.wdh, s.gewichtKg]), u.volumenKg])).toEqual([
      ["Chest Press", "offen", [[10, 55], [8, 55]], 990],
      ["Dumbbell Shoulder Press", "offen", [[10, 20]], 200],
    ]);
  });

  it("unbekanntes Workout oder gelöschte Aktivität → null", async () => {
    const { pg, db } = await neueDb();
    await training(pg, 11, "2026-12-01T17:00:00Z", brustSchulter);
    await importiereKrafttrainings(db);
    const id = (await pg.query<{ id: string }>(`select id from gym_workouts`)).rows[0].id;
    expect(await ladeGymWorkout(db, "00000000-0000-0000-0000-000000000000")).toBeNull();
    await pg.query(`update activities set deleted_at = now() where id = 11`);
    expect(await ladeGymWorkout(db, id)).toBeNull();
  });
});
