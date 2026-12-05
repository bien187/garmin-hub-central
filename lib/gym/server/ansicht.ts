/**
 * Lesende Abfragen für die Gym-Seiten (Übersicht, Workout-Detail).
 * Nimmt die Datenbank als Parameter (postgres.js in der App, PGlite in Tests).
 *
 * Bis zum Matching (Phase 3) zeigen die Seiten die importierten Workouts
 * mit Garmins Erkennung. Gesamtstatistiken über mehrere Workouts folgen erst
 * mit validierten Daten (docs/GYM.md) — hier nur Zählungen und das Volumen
 * des einzelnen Workouts, so wie Garmin es geliefert hat.
 */
import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { activities, syncState } from "@/lib/db/schema";
import { gymSaetze, gymWorkoutUebungen, gymWorkouts } from "@/lib/db/schema-gym";
import { montagVon } from "@/lib/format";
import { garminAnzeigeName, summeVolumen } from "../engine/anzeige";
import { WORKOUT_STATUS } from "../status";
import type { GymDb } from "./import";

export interface GymWorkoutZeile {
  id: string;
  datum: string;
  startZeit: string;
  dauerS: number | null;
  /** Name der Garmin-Aktivität */
  name: string | null;
  status: string;
  hinweis: string | null;
  uebungen: number;
  saetze: number;
  /** Σ Wiederholungen × kg dieses Workouts; null = keine vollständigen Sätze */
  volumenKg: number | null;
}

export interface GymUebersicht {
  workouts: GymWorkoutZeile[];
  anzahl: number;
  dieseWoche: number;
  zuPruefen: number;
  letztesDatum: string | null;
  /** Garmin-Rohdaten der Krafttrainings: wie viele schon geladen sind */
  historie: { geladen: number; gesamt: number };
  /** letzter Import (Zeitpunkt, Fehlermeldungen ohne Trainingswerte) */
  import: { zeit: string | null; fehler: string[] };
}

export interface GymSatz {
  position: number;
  wdh: number | null;
  gewichtKg: number | null;
  dauerS: number | null;
}

export interface GymUebungDetail {
  id: string;
  position: number;
  /** vorerst Garmins Erkennung, lesbar gemacht; null = nicht erkannt */
  name: string | null;
  garminKategorie: string | null;
  garminName: string | null;
  garminWahrscheinlichkeit: number | null;
  zuordnung: string;
  saetze: GymSatz[];
  volumenKg: number | null;
}

export interface GymWorkoutDetail {
  id: string;
  activityId: number;
  datum: string;
  startZeit: string;
  dauerS: number | null;
  name: string | null;
  status: string;
  hinweis: string | null;
  uebungen: GymUebungDetail[];
  saetze: number;
  volumenKg: number | null;
}

const sichtbar = and(isNull(activities.deletedAt), ne(gymWorkouts.status, WORKOUT_STATUS.verworfen));
const KRAFT_TYP = sql`(${activities.typ} like '%strength%' or ${activities.typ} like '%fitness%')`;

/** Zahl aus einer Aggregat-Spalte (Treiber liefern teils Text) */
const zahl = (v: unknown): number => (v == null ? 0 : Number(v));
const zahlOderNull = (v: unknown): number | null => (v == null ? null : Number(v));

export async function ladeGymUebersicht(db: GymDb, heute: string, limit = 100): Promise<GymUebersicht> {
  const zeilen = await db
    .select({
      id: gymWorkouts.id,
      datum: gymWorkouts.datum,
      startZeit: gymWorkouts.startZeit,
      dauerS: gymWorkouts.dauerS,
      name: activities.name,
      status: gymWorkouts.status,
      hinweis: gymWorkouts.hinweis,
    })
    .from(gymWorkouts)
    .innerJoin(activities, eq(activities.id, gymWorkouts.activityId))
    .where(sichtbar)
    .orderBy(desc(gymWorkouts.startZeit))
    .limit(limit);

  const ids = zeilen.map((z) => z.id);
  const uebungen = ids.length
    ? await db
        .select({ w: gymWorkoutUebungen.workoutId, n: sql<number>`count(*)` })
        .from(gymWorkoutUebungen)
        .where(inArray(gymWorkoutUebungen.workoutId, ids))
        .groupBy(gymWorkoutUebungen.workoutId)
    : [];
  const saetze = ids.length
    ? await db
        .select({
          w: gymSaetze.workoutId,
          n: sql<number>`count(*)`,
          // Produkt ist null, sobald ein Wert fehlt; sum() überspringt null → null, wenn kein Satz vollständig
          vol: sql<number | null>`sum(${gymSaetze.wdh} * ${gymSaetze.gewichtKg})`,
        })
        .from(gymSaetze)
        .where(inArray(gymSaetze.workoutId, ids))
        .groupBy(gymSaetze.workoutId)
    : [];
  const uebungenVon = new Map(uebungen.map((u) => [u.w, zahl(u.n)]));
  const saetzeVon = new Map(saetze.map((s) => [s.w, { n: zahl(s.n), vol: zahlOderNull(s.vol) }]));

  const [z] = await db
    .select({
      anzahl: sql<number>`count(*)`,
      dieseWoche: sql<number>`count(*) filter (where ${gymWorkouts.datum} >= ${montagVon(heute)})`,
      zuPruefen: sql<number>`count(*) filter (where ${gymWorkouts.status} in (${WORKOUT_STATUS.pruefen}, ${WORKOUT_STATUS.spaeter}))`,
      letztes: sql<string | null>`max(${gymWorkouts.datum})::text`,
    })
    .from(gymWorkouts)
    .innerJoin(activities, eq(activities.id, gymWorkouts.activityId))
    .where(sichtbar);

  const [h] = await db
    .select({
      gesamt: sql<number>`count(*)`,
      geladen: sql<number>`count(*) filter (where exists (select 1 from gym_garmin_roh r where r.activity_id = ${activities.id}))`,
    })
    .from(activities)
    .where(and(isNull(activities.deletedAt), KRAFT_TYP));

  const stand = await db
    .select({ key: syncState.key, value: syncState.value })
    .from(syncState)
    .where(inArray(syncState.key, ["gym_import", "kraft"]));
  const importStand = stand.find((s) => s.key === "gym_import")?.value as
    | { zeit?: string; fehler?: { meldung?: string }[] }
    | undefined;
  const kraftStand = stand.find((s) => s.key === "kraft")?.value as { letzterFehler?: { fehler?: string } } | undefined;
  const fehler = [
    ...(importStand?.fehler ?? []).map((f) => `Import: ${f.meldung ?? "unbekannter Fehler"}`),
    ...(kraftStand?.letzterFehler?.fehler ? [`Garmin-Abruf: ${kraftStand.letzterFehler.fehler}`] : []),
  ].slice(0, 3);

  return {
    workouts: zeilen.map((w) => ({
      id: w.id,
      datum: w.datum,
      startZeit: w.startZeit.toISOString(),
      dauerS: w.dauerS,
      name: w.name,
      status: w.status,
      hinweis: w.hinweis,
      uebungen: uebungenVon.get(w.id) ?? 0,
      saetze: saetzeVon.get(w.id)?.n ?? 0,
      volumenKg: saetzeVon.get(w.id)?.vol ?? null,
    })),
    anzahl: zahl(z?.anzahl),
    dieseWoche: zahl(z?.dieseWoche),
    zuPruefen: zahl(z?.zuPruefen),
    letztesDatum: z?.letztes ?? null,
    historie: { geladen: zahl(h?.geladen), gesamt: zahl(h?.gesamt) },
    import: { zeit: importStand?.zeit ?? null, fehler },
  };
}

export async function ladeGymWorkout(db: GymDb, id: string): Promise<GymWorkoutDetail | null> {
  const [k] = await db
    .select({
      id: gymWorkouts.id,
      activityId: gymWorkouts.activityId,
      datum: gymWorkouts.datum,
      startZeit: gymWorkouts.startZeit,
      dauerS: gymWorkouts.dauerS,
      name: activities.name,
      status: gymWorkouts.status,
      hinweis: gymWorkouts.hinweis,
    })
    .from(gymWorkouts)
    .innerJoin(activities, eq(activities.id, gymWorkouts.activityId))
    .where(and(eq(gymWorkouts.id, id), isNull(activities.deletedAt)));
  if (!k) return null;

  const uebungen = await db
    .select()
    .from(gymWorkoutUebungen)
    .where(eq(gymWorkoutUebungen.workoutId, id))
    .orderBy(asc(gymWorkoutUebungen.position));
  const saetze = await db
    .select({
      uebungId: gymSaetze.workoutUebungId,
      position: gymSaetze.position,
      wdh: gymSaetze.wdh,
      gewichtKg: gymSaetze.gewichtKg,
      dauerS: gymSaetze.dauerS,
    })
    .from(gymSaetze)
    .where(eq(gymSaetze.workoutId, id))
    .orderBy(asc(gymSaetze.position));

  const details: GymUebungDetail[] = uebungen.map((u) => {
    const eigene = saetze
      .filter((s) => s.uebungId === u.id)
      .map((s) => ({ position: s.position, wdh: s.wdh, gewichtKg: s.gewichtKg, dauerS: s.dauerS }));
    return {
      id: u.id,
      position: u.position,
      name: garminAnzeigeName(u.garminKategorie, u.garminName),
      garminKategorie: u.garminKategorie,
      garminName: u.garminName,
      garminWahrscheinlichkeit: u.garminWahrscheinlichkeit,
      zuordnung: u.zuordnung,
      saetze: eigene,
      volumenKg: summeVolumen(eigene),
    };
  });
  return {
    id: k.id,
    activityId: k.activityId,
    datum: k.datum,
    startZeit: k.startZeit.toISOString(),
    dauerS: k.dauerS,
    name: k.name,
    status: k.status,
    hinweis: k.hinweis,
    uebungen: details,
    saetze: saetze.length,
    volumenKg: summeVolumen(details.flatMap((u) => u.saetze)),
  };
}
