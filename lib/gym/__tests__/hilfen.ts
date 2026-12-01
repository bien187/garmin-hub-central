/**
 * Testhilfen für den Gym-Bereich: SYNTHETISCHE Garmin-Antworten im Format
 * von `get_activity_exercise_sets` (Feldnamen wie im produktiven Parser von
 * api/_lib/sync_logic.py). Ersetzen keine echten Fixtures
 * (tests/fixtures/garmin/kraft/, docs/GYM.md).
 */
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrationsplan } from "@/scripts/db/migrationsplan.mjs";
import { fuehreAus } from "@/scripts/db/schema-werkzeug.mjs";
import type { GymDb } from "../server/import";

interface SatzOpt {
  kat?: string | null;
  name?: string | null;
  p?: number;
  /** weitere Kandidaten */
  alt?: { kat: string; name?: string; p: number }[];
  wdh?: number | null;
  /** Kilogramm (wird wie bei Garmin in Gramm abgelegt) */
  kg?: number | null;
  dauer?: number;
  start?: string;
}

export function satz(o: SatzOpt = {}) {
  const exercises = [
    ...(o.kat !== null || o.name !== null
      ? [{ category: o.kat ?? "BENCH_PRESS", name: o.name ?? null, probability: o.p ?? 90 }]
      : []),
    ...(o.alt ?? []).map((a) => ({ category: a.kat, name: a.name ?? null, probability: a.p })),
  ];
  return {
    setType: "ACTIVE",
    exercises,
    repetitionCount: o.wdh === undefined ? 8 : o.wdh,
    weight: o.kg === undefined ? 50_000 : o.kg == null ? null : o.kg * 1000,
    duration: o.dauer ?? 40,
    ...(o.start ? { startTime: o.start } : {}),
  };
}

export const pause = (s: number) => ({ setType: "REST", exercises: [], repetitionCount: null, weight: null, duration: s });

export const antwort = (...exerciseSets: object[]) => ({ activityId: 900000001, exerciseSets });

/** Leere Postgres-Datenbank mit allen Migrationen (gemeinsam + Gym) */
export async function migrierteDb(): Promise<PGlite> {
  const db = new PGlite();
  for (const f of migrationsplan(false) as string[]) await fuehreAus(db, path.resolve(__dirname, "../../../drizzle", f));
  return db;
}

export function alsGymDb(pg: PGlite): GymDb {
  return drizzle(pg) as unknown as GymDb;
}
