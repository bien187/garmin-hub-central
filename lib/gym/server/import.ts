/**
 * Import der Garmin-Krafttrainings: Ebene 1 (gym_garmin_roh) → Ebene 2
 * (gym_workouts, gym_workout_uebungen, gym_saetze). docs/GYM.md.
 *
 *  - Idempotent: je Garmin-Aktivität höchstens ein Workout (UNIQUE), je
 *    Rohdaten-Version (Hash) genau eine Verarbeitung.
 *  - Jedes Workout in EINER Transaktion: entweder vollständig oder gar nicht.
 *  - Geänderte Garmin-Daten bauen ein Workout nur neu auf, solange nichts
 *    bestätigt oder korrigiert wurde; sonst nur ein Hinweis. Ebene 1 bleibt
 *    in jedem Fall unverändert.
 *  - Nur Krafttrainings: Aktivitätstyp „strength…" oder (z. B.
 *    fitness_equipment) mindestens ein Satz mit Wiederholungen.
 * Die Zuordnung zu Vorlagen/Übungen folgt mit dem Matching (Phase 3); bis
 * dahin sind alle Übungen „offen" und das Workout „prüfen".
 */
import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { activities, syncState } from "@/lib/db/schema";
import { gymGarminRoh, gymKorrekturen, gymSaetze, gymWorkoutUebungen, gymWorkouts } from "@/lib/db/schema-gym";
import { lokalDatum } from "@/lib/format";
import { parseExerciseSets } from "../garmin/parser";
import { bildeBloecke } from "../engine/bloecke";
import { NEU_AUFBAUBAR, UEBUNG_STATUS, WORKOUT_HINWEIS, WORKOUT_STATUS, ZUORDNUNG, type WorkoutStatus } from "../status";

/** Postgres-Drizzle unabhängig vom Treiber (postgres.js in der App, PGlite in Tests) */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type GymDb = PgDatabase<PgQueryResultHKT, any, any>;

export interface ImportErgebnis {
  neu: number;
  neuAufgebaut: number;
  /** geänderte Garmin-Daten bei bestätigten/korrigierten Workouts (nur Hinweis) */
  markiert: number;
  /** noch nicht verarbeitet (Limit erreicht) — folgt beim nächsten Lauf */
  offen: number;
  /** je Aktivität nur Meldung, keine Trainingswerte */
  fehler: { activityId: number; meldung: string }[];
}

type Aufgabe =
  | { art: "neu"; activityId: number; hash: string }
  | { art: "neuaufbau"; activityId: number; hash: string; workoutId: string }
  | { art: "markieren"; workoutId: string };

const istKraftTyp = (typ: string) => /strength/i.test(typ);

/** Rohdaten-Versionen ohne Krafttraining (activityId → Hash), damit sie nicht jeden Lauf neu geprüft werden */
const IGNORIERT_KEY = "gym_ignoriert";
type Ignoriert = Record<string, string>;

async function ladeIgnoriert(db: GymDb): Promise<Ignoriert> {
  const [z] = await db.select({ value: syncState.value }).from(syncState).where(eq(syncState.key, IGNORIERT_KEY));
  return z?.value && typeof z.value === "object" ? (z.value as Ignoriert) : {};
}

async function speichereSyncState(db: GymDb, key: string, value: unknown): Promise<void> {
  await db
    .insert(syncState)
    .values({ key, value, aktualisiert: new Date() })
    .onConflictDoUpdate({ target: syncState.key, set: { value, aktualisiert: new Date() } });
}

/** Ermittelt, was zu tun ist (neueste Aktivitäten zuerst) */
async function aufgaben(db: GymDb, ignoriert: Ignoriert): Promise<Aufgabe[]> {
  const roh = await db
    .selectDistinctOn([gymGarminRoh.activityId], {
      activityId: gymGarminRoh.activityId,
      hash: gymGarminRoh.hash,
    })
    .from(gymGarminRoh)
    .orderBy(gymGarminRoh.activityId, desc(gymGarminRoh.abgerufenAm), gymGarminRoh.hash);
  if (roh.length === 0) return [];
  const ids = roh.map((r) => r.activityId);

  const akt = await db
    .select({ id: activities.id, startZeit: activities.startZeit, deletedAt: activities.deletedAt })
    .from(activities)
    .where(inArray(activities.id, ids));
  const aktiv = new Map(akt.filter((a) => a.deletedAt == null).map((a) => [a.id, a]));

  const workouts = await db
    .select({
      id: gymWorkouts.id,
      activityId: gymWorkouts.activityId,
      rohHash: gymWorkouts.rohHash,
      status: gymWorkouts.status,
      hinweis: gymWorkouts.hinweis,
    })
    .from(gymWorkouts)
    .where(inArray(gymWorkouts.activityId, ids));
  const workoutVon = new Map(workouts.map((w) => [w.activityId, w]));
  const korrigiert = new Set(
    workouts.length
      ? (
          await db
            .selectDistinct({ workoutId: gymKorrekturen.workoutId })
            .from(gymKorrekturen)
            .where(inArray(gymKorrekturen.workoutId, workouts.map((w) => w.id)))
        ).map((k) => k.workoutId)
      : []
  );

  const liste: (Aufgabe & { start: number })[] = [];
  for (const r of roh) {
    const a = aktiv.get(r.activityId);
    if (!a) continue; // gelöschte oder unbekannte Aktivität
    if (ignoriert[String(r.activityId)] === r.hash) continue; // kein Krafttraining (bereits geprüft)
    const start = a.startZeit.getTime();
    const w = workoutVon.get(r.activityId);
    if (!w) liste.push({ art: "neu", activityId: r.activityId, hash: r.hash, start });
    else if (w.rohHash === r.hash) continue;
    else if (NEU_AUFBAUBAR.includes(w.status as WorkoutStatus) && !korrigiert.has(w.id))
      liste.push({ art: "neuaufbau", activityId: r.activityId, hash: r.hash, workoutId: w.id, start });
    else if (w.hinweis !== WORKOUT_HINWEIS.garminGeaendert) liste.push({ art: "markieren", workoutId: w.id, start });
  }
  return liste.sort((x, y) => y.start - x.start);
}

/** Normalisiert eine Rohdaten-Version in Ebene 2 (innerhalb der Transaktion) */
async function schreibe(
  tx: GymDb,
  a: Extract<Aufgabe, { art: "neu" | "neuaufbau" }>
): Promise<"geschrieben" | "kein_kraft" | "uebersprungen"> {
  const [rohZeile] = await tx
    .select({ antwort: gymGarminRoh.antwort })
    .from(gymGarminRoh)
    .where(and(eq(gymGarminRoh.activityId, a.activityId), eq(gymGarminRoh.hash, a.hash)));
  const [akt] = await tx
    .select({ typ: activities.typ, startZeit: activities.startZeit, dauerS: activities.dauerS })
    .from(activities)
    .where(eq(activities.id, a.activityId));
  if (!rohZeile || !akt) return "uebersprungen";

  const { saetze } = parseExerciseSets(rohZeile.antwort);
  const hatWdh = saetze.some((s) => s.wdh != null);
  if (!istKraftTyp(akt.typ) && !hatWdh) return "kein_kraft"; // z. B. Ergometer ohne Sätze
  const bloecke = bildeBloecke(saetze);
  const jetzt = new Date();
  const kopf = {
    rohHash: a.hash,
    datum: lokalDatum(akt.startZeit),
    startZeit: akt.startZeit,
    dauerS: akt.dauerS,
    planId: null,
    vorlageId: null,
    vorlageSnapshot: null,
    status: WORKOUT_STATUS.pruefen,
    matchScore: null,
    matchDetails: null,
    matcherVersion: 0,
    hinweis: saetze.length === 0 ? WORKOUT_HINWEIS.keineSaetze : null,
    aktualisiertAm: jetzt,
  };

  let workoutId: string;
  if (a.art === "neu") {
    const eingefuegt = await tx
      .insert(gymWorkouts)
      .values({ id: randomUUID(), activityId: a.activityId, ...kopf })
      .onConflictDoNothing({ target: gymWorkouts.activityId })
      .returning({ id: gymWorkouts.id });
    if (eingefuegt.length === 0) return "uebersprungen"; // parallel schon importiert
    workoutId = eingefuegt[0].id;
  } else {
    workoutId = a.workoutId;
    await tx.delete(gymWorkoutUebungen).where(eq(gymWorkoutUebungen.workoutId, workoutId)); // Sätze per CASCADE
    await tx.update(gymWorkouts).set(kopf).where(eq(gymWorkouts.id, workoutId));
  }

  const uebungen = bloecke.map((b, i) => ({
    id: randomUUID(),
    workoutId,
    position: i,
    uebungId: null,
    vorlageUebungId: null,
    garminKategorie: b.erkennung?.kategorie ?? null,
    garminName: b.erkennung?.name ?? null,
    garminWahrscheinlichkeit: b.erkennung?.wahrscheinlichkeit ?? null,
    status: UEBUNG_STATUS.ungeplant,
    zuordnung: ZUORDNUNG.offen,
    score: null,
  }));
  if (uebungen.length) await tx.insert(gymWorkoutUebungen).values(uebungen);
  const zeilen = bloecke.flatMap((b, i) =>
    b.saetze.map((s, j) => ({
      id: randomUUID(),
      workoutId,
      workoutUebungId: uebungen[i].id,
      garminSatzIndex: s.aktivIndex,
      position: j,
      wdh: s.wdh,
      gewichtKg: s.gewichtKg,
      dauerS: s.dauerS,
      startZeit: s.startZeit ? new Date(s.startZeit) : null,
      korrigiert: false,
    }))
  );
  if (zeilen.length) await tx.insert(gymSaetze).values(zeilen);
  return "geschrieben";
}

/**
 * Verarbeitet bis zu `limit` offene Rohdaten-Versionen. Fehler einer
 * Aktivität brechen den Lauf nicht ab und lassen nichts halb gespeichert.
 */
export async function importiereKrafttrainings(db: GymDb, opt: { limit?: number } = {}): Promise<ImportErgebnis> {
  const limit = opt.limit ?? 40;
  const ergebnis: ImportErgebnis = { neu: 0, neuAufgebaut: 0, markiert: 0, offen: 0, fehler: [] };
  const ignoriert = await ladeIgnoriert(db);
  const ignoriertVorher = Object.keys(ignoriert).length;
  const liste = await aufgaben(db, ignoriert);
  ergebnis.offen = Math.max(0, liste.length - limit);

  for (const a of liste.slice(0, limit)) {
    try {
      if (a.art === "markieren") {
        await db
          .update(gymWorkouts)
          .set({ hinweis: WORKOUT_HINWEIS.garminGeaendert, aktualisiertAm: new Date() })
          .where(eq(gymWorkouts.id, a.workoutId));
        ergebnis.markiert++;
        continue;
      }
      const r = await db.transaction((tx) => schreibe(tx as unknown as GymDb, a));
      if (r === "geschrieben") ergebnis[a.art === "neu" ? "neu" : "neuAufgebaut"]++;
      else if (r === "kein_kraft") ignoriert[String(a.activityId)] = a.hash;
    } catch (e) {
      const activityId = "activityId" in a ? a.activityId : 0;
      ergebnis.fehler.push({ activityId, meldung: e instanceof Error ? e.message.slice(0, 160) : "Unbekannter Fehler" });
    }
  }
  if (Object.keys(ignoriert).length !== ignoriertVorher) await speichereSyncState(db, IGNORIERT_KEY, ignoriert);
  return ergebnis;
}

/** Letzter Import-Stand für die Anzeige (Gym → Einstellungen): sync_state["gym_import"] */
export async function speichereImportStand(db: GymDb, r: ImportErgebnis): Promise<void> {
  await speichereSyncState(db, "gym_import", { zeit: new Date().toISOString(), ...r });
}
