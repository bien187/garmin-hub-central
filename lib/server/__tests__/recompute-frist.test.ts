/**
 * Neuberechnung mit Frist (Fehlerseite nach dem Sync): Das Dashboard rechnet
 * nie im Seitenaufbau, sondern stösst höchstens EINE Neuberechnung im
 * Hintergrund an (Sperre in sync_state["recompute"]); die Schlaf-Aufbereitung
 * hält ihr Zeitbudget ein und macht beim nächsten Mal weiter.
 * Gegen echtes Postgres (PGlite) mit dem gleichen Migrationsplan wie migrate.mjs.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@/lib/db/schema";
import { migrationsplan } from "@/scripts/db/migrationsplan.mjs";
import { fuehreAus } from "@/scripts/db/schema-werkzeug.mjs";

let pg: PGlite;
const fixture = (datum: string, name: string) =>
  JSON.parse(readFileSync(path.join(process.cwd(), "tests/fixtures/garmin", datum, `${name}.json`), "utf8"));

beforeAll(async () => {
  pg = new PGlite();
  for (const f of migrationsplan(false) as string[]) await fuehreAus(pg, path.resolve(__dirname, "../../../drizzle", f));
  const db = drizzle(pg, { schema });
  // PGlite hat genau eine Verbindung (wie in der Demo-Aufnahme): Transaktionsblock direkt ausführen
  const dbOhneTx = Object.create(db, { transaction: { value: (fn: (tx: unknown) => unknown) => fn(dbOhneTx) } });
  (globalThis as { __ghqDb?: unknown }).__ghqDb = dbOhneTx;
}, 60_000);

const stand = async () =>
  (await pg.query<{ value: Record<string, string> }>(`select value from sync_state where key = 'recompute'`)).rows[0]?.value;

describe("Hintergrund-Neuberechnung: Sperre", () => {
  it("nur eine gleichzeitig; nach dem Ende wieder frei", async () => {
    const { recomputeImHintergrundBeanspruchen, recomputeAll } = await import("../compute");
    expect(await recomputeImHintergrundBeanspruchen()).toBe(true);
    // parallele Seitenaufrufe stossen keine zweite an
    expect(await recomputeImHintergrundBeanspruchen()).toBe(false);
    expect(await recomputeImHintergrundBeanspruchen()).toBe(false);

    await recomputeAll({ fristMs: 20_000 }); // leere Datenbank: darf nicht werfen
    expect((await stand())?.laeuftSeit).toBeUndefined();
    expect((await stand())?.fertigAm).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(await recomputeImHintergrundBeanspruchen()).toBe(true);
  }, 60_000);

  it("abgebrochene Function hinterlässt keine Dauersperre (verfällt nach 90 s)", async () => {
    const { recomputeImHintergrundBeanspruchen } = await import("../compute");
    await pg.query(
      `update sync_state set value = jsonb_build_object('laeuftSeit', now() - interval '60 seconds') where key = 'recompute'`
    );
    expect(await recomputeImHintergrundBeanspruchen()).toBe(false);
    await pg.query(
      `update sync_state set value = jsonb_build_object('laeuftSeit', now() - interval '120 seconds') where key = 'recompute'`
    );
    expect(await recomputeImHintergrundBeanspruchen()).toBe(true);
  });
});

describe("Schlaf-Aufbereitung mit Zeitbudget", () => {
  it("hält das Budget ein und holt den Rest beim nächsten Aufruf nach", async () => {
    const { bereiteSchlafAuf } = await import("../sleep-service");
    for (const datum of ["2026-10-28", "2026-11-04"]) {
      await pg.query(`insert into sleep_nights (datum, raw, hrv_baseline) values ($1, $2, $3)`, [
        datum,
        fixture(datum, "get_sleep_data"),
        fixture(datum, "get_hrv_data").hrvSummary ?? null,
      ]);
    }
    const offen = async () =>
      (await pg.query(`select datum from sleep_nights where aufbereitet_am is null or aufbereitet_am < zuletzt_synchronisiert`)).rows.length;

    // Budget schon aufgebraucht: nichts angefasst, nichts als fehlgeschlagen markiert
    expect(await bereiteSchlafAuf(undefined, 30, -1)).toEqual({ aufbereitet: 0, fehlgeschlagen: [] });
    expect(await offen()).toBe(2);

    // Nacht für Nacht, Limit greift
    expect((await bereiteSchlafAuf(undefined, 1)).aufbereitet).toBe(1);
    expect(await offen()).toBe(1);

    // Rest beim nächsten Mal
    expect(await bereiteSchlafAuf()).toEqual({ aufbereitet: 1, fehlgeschlagen: [] });
    expect(await offen()).toBe(0);
  }, 30_000);
});
