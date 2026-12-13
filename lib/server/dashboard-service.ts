import { feature } from "@/config/athlet";
import { ladeEpPrognose } from "./ep-service";
import type { EpPrognose } from "@/lib/ep/prognose";
import { and, asc, desc, eq, gte, inArray, isNull, lte, ne, sql } from "drizzle-orm";
import { getDb, tables } from "@/lib/db";
import { ladeProfil, PROFIL_DEFAULTS, Profil } from "@/lib/profile";
import { addTage, heuteIso, isoDatum, montagVon } from "@/lib/format";
import { PROGRAMM_START, trainingsblock, type Trainingsblock } from "@/lib/engine/block";
import {
  wochenFortschritt,
  wochenTage,
  wochenVerlauf,
  wochenwerte,
  type StatAktivitaet,
  type VerlaufWoche,
  type WochenTag,
  type Wochenwerte,
} from "@/lib/engine/wochenstatistik";
import { MuskelId } from "@/lib/engine/muscle";
import { verlaufSeitTrainingsstart } from '@/lib/engine/fortschritt';
import type { AerobeLeistung } from '@/lib/engine/aerobe-leistung';
import { recomputeAll, recomputeImHintergrundBeanspruchen } from './compute';
import { after } from 'next/server';
import { ladeAerobeLeistung } from './aerob-service';
import { berechneKonsistenz, type Konsistenz } from '@/lib/engine/konsistenz';
import { gewichtKurzAus, ladeGewicht, type GewichtKurz } from './gewicht-service';
import type { TagesGesundheit } from '@/lib/engine/gesundheit';

export interface DashboardDaten {
  dbBereit: boolean;
  profil: Profil;
  heuteHealth: {
    trainingReadiness: number | null;
    bodyBatteryMax: number | null;
    hrvStatus: string | null;
    hrvLetzteNacht: number | null;
    schlafScore: number | null;
    ruhepuls: number | null;
  };
  /** Erster Tag mit Trainingsdaten: min(datum) computed_daily, nie vor der ersten nicht gelöschten Aktivität (trainingsstartAus) */
  trainingsstart: string | null;
  /** CTL/ATL/TSB je Tag seit Trainingsstart bis heute */
  fitness: { datum: string; ctl: number; atl: number; tsb: number }[];
  tsbHeute: number | null;
  acwrHeute: number | null;
  muskelnHeute: Partial<Record<MuskelId, number>>;
  /** die letzten Aktivitäten, neueste zuerst */
  letzteAktivitaeten: DashboardAktivitaet[];
  /** nächste geplante Trainingseinheit ab heute (ohne Ruhetage) */
  naechsteEinheit: NaechsteEinheit | null;
  /** Blockwoche der laufenden Woche */
  block: Trainingsblock;
  /** Kennzahlen der laufenden Woche (bis heute) und der ganzen Vorwoche */
  woche: Wochenwerte;
  vorwoche: Wochenwerte;
  /** Mo–So der laufenden Woche: Plan + Aktivitäten */
  wochenTage: WochenTag[];
  /** erledigte von geplanten Trainingseinheiten der laufenden Woche */
  wochenFortschritt: { erledigt: number; geplant: number };
  /** Wochenverlauf der letzten 12 Wochen */
  verlauf: VerlaufWoche[];
  allTime: AllTimeStats;
  /** Aerobic Performance: normierte Pace je Lauf (Referenzpuls und Zone 2); null = nicht verfügbar */
  aerobeLeistung: AerobeLeistung | null;
  /** Trainingsstunden der letzten 12 Wochen + Serie (fehlt in älteren Demo-Daten) */
  konsistenz?: Konsistenz;
  /** Gewichtskarte (Smart Weight Tracking); null ohne Messungen oder ohne features.gewicht */
  gewicht: GewichtKurz | null;
  /** EP-Noten nach aktuellem Stand (nur mit features.epModul) */
  epPrognose?: EpPrognose | null;
  /** Gesundheitswerte der letzten 15 Tage inkl. heute (Trends gegen 7 Tage) */
  gesundheitVerlauf: TagesGesundheit[];
  /** Zeitpunkt (ISO) des letzten erfolgreichen Aktivitäten-/Gesundheits-Syncs, manuell oder per Cron; fehlt in der Demo */
  letzterSync?: string | null;
}

export interface DashboardAktivitaet {
  id: number;
  name: string | null;
  typ: string;
  startZeit: string;
  dauerS: number;
  distanzM: number | null;
  hmAuf: number | null;
  avgHr: number | null;
  avgPace: number | null;
}

export interface NaechsteEinheit {
  id: string;
  datum: string;
  titel: string;
  typ: string;
  beschreibung: string | null;
  struktur: unknown;
  erwarteterTrimp: number | null;
  status: string;
}

/** Summenwerte über die gesamte Historie */
export interface AllTimeStats {
  aktivitaeten: number;
  distanzKm: number;
  laufKm: number;
  hm: number;
  stunden: number;
  kalorien: number;
  laengsterLaufKm: number;
  seit: string | null;
}

const ALL_TIME_LEER: AllTimeStats = {
  aktivitaeten: 0,
  distanzKm: 0,
  laufKm: 0,
  hm: 0,
  stunden: 0,
  kalorien: 0,
  laengsterLaufKm: 0,
  seit: null,
};

const WOCHE_LEER: Wochenwerte = {
  einheiten: 0,
  dauerS: 0,
  laeufe: 0,
  laufKm: 0,
  laufDauerS: 0,
  laufPaceSKm: null,
  avgHr: null,
};

const LEER: DashboardDaten = {
  dbBereit: false,
  profil: PROFIL_DEFAULTS,
  heuteHealth: {
    trainingReadiness: null,
    bodyBatteryMax: null,
    hrvStatus: null,
    hrvLetzteNacht: null,
    schlafScore: null,
    ruhepuls: null,
  },
  trainingsstart: null,
  fitness: [],
  tsbHeute: null,
  acwrHeute: null,
  muskelnHeute: {},
  letzteAktivitaeten: [],
  naechsteEinheit: null,
  block: trainingsblock(heuteIso()),
  woche: WOCHE_LEER,
  vorwoche: WOCHE_LEER,
  wochenTage: [],
  wochenFortschritt: { erledigt: 0, geplant: 0 },
  verlauf: [],
  allTime: ALL_TIME_LEER,
  aerobeLeistung: null,
  gewicht: null,
  epPrognose: null,
  gesundheitVerlauf: [],
};

/**
 * Diagnose (Timeouts der Startseite seit dem 11.12.2026): Schritte, die
 * länger als 3 s brauchen, mit Namen und Dauer ins Log — nie Werte. Hängt
 * ein Schritt, meldet er sich nach 10 s, bevor Vercel bei 60 s abbricht.
 */
const LANGSAM_SCHRITT_MS = 3_000;
async function gemessen<T>(name: string, p: PromiseLike<T>): Promise<T> {
  const start = Date.now();
  const haenger = setTimeout(() => console.warn(`Dashboard-Schritt ${name}: nach 10 s noch nicht fertig`), 10_000);
  try {
    return await p;
  } finally {
    clearTimeout(haenger);
    const ms = Date.now() - start;
    if (ms > LANGSAM_SCHRITT_MS) console.warn(`Dashboard-Schritt ${name}: ${ms} ms`);
  }
}

/** Zusatzauswertung mit Zeitgrenze: lieber „nicht verfügbar" als eine hängende Startseite */
const AEROB_FRIST_MS = 8_000;
function mitFrist<T>(p: Promise<T>, ms: number, name: string): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    p,
    new Promise<null>((r) => {
      timer = setTimeout(() => {
        console.warn(`Dashboard-Schritt ${name}: nach ${ms} ms abgebrochen`);
        r(null);
      }, ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

export async function ladeDashboard(): Promise<DashboardDaten> {
  try {
    const db = getDb();
    const heute = heuteIso();
    // Nach einem Tageswechsel ohne neuen Sync bis heute nachrechnen — aber NIE
    // im Seitenaufbau (die Neuberechnung kann die 60-s-Grenze sprengen, dann
    // scheitert das Neuladen nach dem Sync): jetzt den letzten Stand zeigen,
    // danach im Hintergrund rechnen (nur eine gleichzeitig, siehe Sperre).
    const [stand] = await gemessen("stand", db.select({datum:tables.computedDaily.datum}).from(tables.computedDaily)
      .where(lte(tables.computedDaily.datum, heute)).orderBy(desc(tables.computedDaily.datum)).limit(1));
    if (!stand || stand.datum < heute) {
      if (await gemessen("sperre", recomputeImHintergrundBeanspruchen().catch(() => false))) {
        try {
          after(() => recomputeAll().catch(() => {}));
        } catch {
          // ausserhalb einer Anfrage (z. B. Demo-Aufnahme): nichts im Hintergrund
        }
      }
    }
    const profil = await gemessen("profil", ladeProfil());

    const montag = montagVon(heute);
    const [
      healthRows,
      fitnessRows,
      muskelRows,
      letzteActs,
      naechste,
      summenRows,
      dauerRows,
      wochenPlan,
      syncRows,
    ] = await Promise.all([
        gemessen("gesundheit", db
          .select()
          .from(tables.dailyHealth)
          .where(and(gte(tables.dailyHealth.datum, addTage(heute, -14)), lte(tables.dailyHealth.datum, heute)))
          .orderBy(asc(tables.dailyHealth.datum))),
        /* Gesamte Historie bis heute: computed_daily beginnt am ersten
           Trainingstag (lückenlose Tagesserie aus compute.ts). Bei ~130–400
           Zeilen ist das unkritisch und wird nicht ausgedünnt. */
        gemessen("fitness", db
          .select()
          .from(tables.computedDaily)
          .where(lte(tables.computedDaily.datum, heute))
          .orderBy(asc(tables.computedDaily.datum))),
        gemessen("muskeln", db.select().from(tables.muscleState).where(eq(tables.muscleState.datum, heute))),
        gemessen("letzte", db
          .select({
            id: tables.activities.id,
            name: tables.activities.name,
            typ: tables.activities.typ,
            startZeit: tables.activities.startZeit,
            dauerS: tables.activities.dauerS,
            distanzM: tables.activities.distanzM,
            hmAuf: tables.activities.hmAuf,
            avgHr: tables.activities.avgHr,
            avgPace: tables.activities.avgPace,
          })
          .from(tables.activities)
          .where(isNull(tables.activities.deletedAt))
          .orderBy(desc(tables.activities.startZeit))
          .limit(5)),
        gemessen("naechste", db
          .select({
            id: tables.plannedWorkouts.id,
            datum: tables.plannedWorkouts.datum,
            titel: tables.plannedWorkouts.titel,
            typ: tables.plannedWorkouts.typ,
            beschreibung: tables.plannedWorkouts.beschreibung,
            struktur: tables.plannedWorkouts.struktur,
            erwarteterTrimp: tables.plannedWorkouts.erwarteterTrimp,
            status: tables.plannedWorkouts.status,
          })
          .from(tables.plannedWorkouts)
          .where(
            and(
              gte(tables.plannedWorkouts.datum, heute),
              // Erst ab Programmstart: frühere Einträge gehören zum Archiv
              gte(tables.plannedWorkouts.datum, PROGRAMM_START),
              inArray(tables.plannedWorkouts.status, ["geplant", "gepusht"]),
              ne(tables.plannedWorkouts.typ, "ruhe")
            )
          )
          .orderBy(asc(tables.plannedWorkouts.datum))
          .limit(1)),
        /* All-Time-Summen — eine Aggregation in der DB statt aller Zeilen
           im Speicher. FILTER trennt die Lauf-Anteile ab. */
        gemessen("summen", db
          .select({
            anzahl: sql<number>`count(*)::int`,
            dauerS: sql<number>`coalesce(sum(${tables.activities.dauerS}), 0)`,
            distanzM: sql<number>`coalesce(sum(${tables.activities.distanzM}), 0)`,
            hm: sql<number>`coalesce(sum(${tables.activities.hmAuf}), 0)`,
            kalorien: sql<number>`coalesce(sum(${tables.activities.kalorien}), 0)`,
            laufDistanzM: sql<number>`coalesce(sum(${tables.activities.distanzM}) filter (where ${tables.activities.typ} like '%running%'), 0)`,
            laengsterLaufM: sql<number>`coalesce(max(${tables.activities.distanzM}) filter (where ${tables.activities.typ} like '%running%'), 0)`,
            seit: sql<string | null>`min(${tables.activities.startZeit})`,
          })
          .from(tables.activities)
          .where(isNull(tables.activities.deletedAt))),
        /* Kennwerte je Aktivität für Konsistenz, Wochenstatistik und Verlauf
           (ganze Historie, damit die Serie über 12 Wochen hinaus zählt) */
        gemessen("aktivitaeten", db
          .select({
            startZeit: tables.activities.startZeit,
            typ: tables.activities.typ,
            dauerS: tables.activities.dauerS,
            distanzM: tables.activities.distanzM,
            avgHr: tables.activities.avgHr,
          })
          .from(tables.activities)
          .where(isNull(tables.activities.deletedAt))),
        /* Plan der laufenden Woche (Wochenstreifen + Fortschritt) */
        gemessen("wochenplan", montag >= PROGRAMM_START
          ? db
              .select({
                datum: tables.plannedWorkouts.datum,
                typ: tables.plannedWorkouts.typ,
                titel: tables.plannedWorkouts.titel,
                status: tables.plannedWorkouts.status,
              })
              .from(tables.plannedWorkouts)
              .where(
                and(
                  gte(tables.plannedWorkouts.datum, montag),
                  lte(tables.plannedWorkouts.datum, addTage(montag, 6))
                )
              )
          : Promise.resolve([] as { datum: string; typ: string; titel: string; status: string }[])),
        /* Datenstand: wann zuletzt Aktivitäten/Gesundheit geholt wurden */
        gemessen("sync", db
          .select({ aktualisiert: tables.syncState.aktualisiert })
          .from(tables.syncState)
          .where(inArray(tables.syncState.key, ["activities", "health"]))),
      ]);

    // Smart Weight Tracking nur mit features.gewicht (Ben)
    const gewicht = feature("gewicht") ? gewichtKurzAus(await gemessen("gewicht", ladeGewicht()), heute) : null;
    // Zusatzauswertung: ein Fehler darf das übrige Dashboard nicht leeren
    const aerobeLeistung = await gemessen("aerob", mitFrist(ladeAerobeLeistung(heute).catch(() => null), AEROB_FRIST_MS, "aerob"));

    const h = healthRows.find((r) => r.datum === heute);
    const letzterSyncMs = Math.max(0, ...syncRows.map((r) => new Date(r.aktualisiert).getTime() || 0));
    const letzterTag = fitnessRows[fitnessRows.length - 1];

    const vorMontag = addTage(montag, -7);
    const statAkts: StatAktivitaet[] = dauerRows.map((a) => ({
      datum: isoDatum(new Date(a.startZeit)),
      typ: a.typ,
      dauerS: a.dauerS,
      distanzM: a.distanzM,
      avgHr: a.avgHr,
    }));

    const muskelnHeute: Partial<Record<MuskelId, number>> = {};
    for (const m of muskelRows) {
      muskelnHeute[m.muskelId as MuskelId] = m.restbelastungProzent;
    }

    const s = summenRows[0];
    const allTime: AllTimeStats = {
      aktivitaeten: Number(s?.anzahl ?? 0),
      distanzKm: Math.round(Number(s?.distanzM ?? 0) / 1000),
      laufKm: Math.round(Number(s?.laufDistanzM ?? 0) / 1000),
      hm: Math.round(Number(s?.hm ?? 0)),
      stunden: Math.round(Number(s?.dauerS ?? 0) / 3600),
      kalorien: Math.round(Number(s?.kalorien ?? 0)),
      laengsterLaufKm: Math.round(Number(s?.laengsterLaufM ?? 0) / 100) / 10,
      seit: s?.seit ? new Date(s.seit).toISOString().slice(0, 10) : null,
    };

    // Kalendertag wie in compute.ts (isoDatum), damit Start und Serie übereinstimmen
    const ersteAktivitaet = s?.seit ? isoDatum(new Date(s.seit)) : null;
    const { trainingsstart, verlauf } = verlaufSeitTrainingsstart(fitnessRows, heute, ersteAktivitaet);

    return {
      dbBereit: true,
      profil,
      heuteHealth: {
        trainingReadiness: h?.trainingReadiness ?? null,
        bodyBatteryMax: h?.bodyBatteryMax ?? null,
        hrvStatus: h?.hrvStatus ?? null,
        hrvLetzteNacht: h?.hrvLetzteNacht ?? null,
        schlafScore: h?.schlafScore ?? null,
        ruhepuls: h?.ruhepuls ?? null,
      },
      trainingsstart,
      fitness: verlauf.map((r) => ({
        datum: r.datum,
        ctl: Math.round(r.ctl * 10) / 10,
        atl: Math.round(r.atl * 10) / 10,
        tsb: Math.round(r.tsb * 10) / 10,
      })),
      tsbHeute: letzterTag ? Math.round(letzterTag.tsb) : null,
      acwrHeute: letzterTag?.acwr != null ? Math.round(letzterTag.acwr * 100) / 100 : null,
      muskelnHeute,
      letzteAktivitaeten: letzteActs.map((a) => ({ ...a, startZeit: a.startZeit.toISOString() })),
      naechsteEinheit: naechste[0] ?? null,
      block: trainingsblock(heute),
      woche: wochenwerte(statAkts, montag, heute),
      vorwoche: wochenwerte(statAkts, vorMontag, addTage(montag, -1)),
      wochenTage: wochenTage(montag, wochenPlan, statAkts),
      wochenFortschritt: wochenFortschritt(wochenPlan),
      verlauf: wochenVerlauf(statAkts, heute),
      allTime,
      konsistenz: berechneKonsistenz(statAkts, heute, profil.wochenBudgetH ?? null),
      aerobeLeistung,
      gewicht,
      epPrognose: feature("epModul") ? await ladeEpPrognose().then((p) => p.prognose).catch(() => null) : null,
      gesundheitVerlauf: healthRows.map((r) => ({
        datum: r.datum,
        readiness: r.trainingReadiness,
        bodyBatteryMax: r.bodyBatteryMax,
        bodyBatteryMin: r.bodyBatteryMin,
        ruhepuls: r.ruhepuls,
        hrv: r.hrvLetzteNacht,
        hrvStatus: r.hrvStatus,
        stress: r.stressAvg,
        schlafScore: r.schlafScore,
      })),
      letzterSync: letzterSyncMs > 0 ? new Date(letzterSyncMs).toISOString() : null,
    };
  } catch {
    return LEER;
  }
}
