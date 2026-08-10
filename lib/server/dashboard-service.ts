import { and, asc, desc, eq, gte, inArray, isNull } from "drizzle-orm";
import { getDb, tables } from "@/lib/db";
import { ladeProfil, PROFIL_DEFAULTS, Profil } from "@/lib/profile";
import { addTage, heuteIso, isoDatum, montagVon } from "@/lib/format";
import { MuskelId } from "@/lib/engine/muscle";
import { paceTrend, wochenSerie, WochenPacePunkt } from "@/lib/engine/hr-pace";
import { referenzPuls } from "@/lib/profil-typen";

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
  fitness: { datum: string; ctl: number; atl: number; tsb: number }[];
  tsbHeute: number | null;
  acwrHeute: number | null;
  muskelnHeute: Partial<Record<MuskelId, number>>;
  letzteAktivitaet: {
    id: number;
    name: string | null;
    typ: string;
    startZeit: string;
    dauerS: number;
    distanzM: number | null;
  } | null;
  naechsteEinheit: { id: string; datum: string; titel: string; typ: string } | null;
  woche: { km: number; hm: number };
  vorwoche: { km: number; hm: number };
  /** Pace bei Referenzpuls je Woche — wichtigster Fortschrittsindikator */
  paceSerie: WochenPacePunkt[];
  /** Veränderung s/km zwischen erstem und letztem Drittel; negativ = besser */
  paceTrendSKm: number | null;
  referenzPuls: number;
  /** Trainingsminuten je Woche (alle Sportarten), letzte 12 Wochen */
  konsistenz: { woche: string; minuten: number }[];
  /** Wochen in Folge mit mindestens drei Einheiten, bis und mit Vorwoche */
  streakWochen: number;
  /** Trainingsminuten der laufenden Woche */
  wocheMinuten: number;
}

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
  fitness: [],
  tsbHeute: null,
  acwrHeute: null,
  muskelnHeute: {},
  letzteAktivitaet: null,
  naechsteEinheit: null,
  woche: { km: 0, hm: 0 },
  vorwoche: { km: 0, hm: 0 },
  paceSerie: [],
  paceTrendSKm: null,
  referenzPuls: referenzPuls(PROFIL_DEFAULTS),
  konsistenz: [],
  streakWochen: 0,
  wocheMinuten: 0,
};

export async function ladeDashboard(): Promise<DashboardDaten> {
  try {
    const db = getDb();
    const heute = heuteIso();
    const profil = await ladeProfil();

    const [healthRows, fitnessRows, muskelRows, letzteActs, naechste] =
      await Promise.all([
        db.select().from(tables.dailyHealth).where(eq(tables.dailyHealth.datum, heute)),
        db
          .select()
          .from(tables.computedDaily)
          .where(gte(tables.computedDaily.datum, addTage(heute, -90)))
          .orderBy(asc(tables.computedDaily.datum)),
        db.select().from(tables.muscleState).where(eq(tables.muscleState.datum, heute)),
        db
          .select({
            id: tables.activities.id,
            name: tables.activities.name,
            typ: tables.activities.typ,
            startZeit: tables.activities.startZeit,
            dauerS: tables.activities.dauerS,
            distanzM: tables.activities.distanzM,
          })
          .from(tables.activities)
          .where(isNull(tables.activities.deletedAt))
          .orderBy(desc(tables.activities.startZeit))
          .limit(1),
        db
          .select({
            id: tables.plannedWorkouts.id,
            datum: tables.plannedWorkouts.datum,
            titel: tables.plannedWorkouts.titel,
            typ: tables.plannedWorkouts.typ,
          })
          .from(tables.plannedWorkouts)
          .where(
            and(
              gte(tables.plannedWorkouts.datum, heute),
              inArray(tables.plannedWorkouts.status, ["geplant", "gepusht"])
            )
          )
          .orderBy(asc(tables.plannedWorkouts.datum))
          .limit(1),
      ]);

    const h = healthRows[0];
    const letzterTag = fitnessRows[fitnessRows.length - 1];

    const montag = montagVon(heute);
    const vorMontag = addTage(montag, -7);
    const summe = (von: string, bis: string) => {
      const rows = fitnessRows.filter((r) => r.datum >= von && r.datum <= bis);
      return {
        km: Math.round(rows.reduce((s, r) => s + r.laufKm, 0) * 10) / 10,
        hm: Math.round(rows.reduce((s, r) => s + r.hm, 0)),
      };
    };

    const muskelnHeute: Partial<Record<MuskelId, number>> = {};
    for (const m of muskelRows) {
      muskelnHeute[m.muskelId as MuskelId] = m.restbelastungProzent;
    }

    /* ---- Fortschritt & Konsistenz über die letzten 12 Wochen ---- */
    const zwoelfWochenVor = addTage(montag, -7 * 11);
    const trainingsAkts = await db
      .select({
        id: tables.activities.id,
        startZeit: tables.activities.startZeit,
        dauerS: tables.activities.dauerS,
      })
      .from(tables.activities)
      .where(
        and(
          gte(tables.activities.startZeit, new Date(zwoelfWochenVor + "T00:00:00")),
          isNull(tables.activities.deletedAt)
        )
      );

    const metriken = trainingsAkts.length
      ? await db
          .select()
          .from(tables.activityMetrics)
          .where(
            inArray(
              tables.activityMetrics.activityId,
              trainingsAkts.map((a) => a.id)
            )
          )
      : [];

    const wocheVon = (d: Date) => montagVon(isoDatum(d));

    const paceSerie = wochenSerie(
      metriken
        .filter((m) => m.paceBeiRefHf != null)
        .flatMap((m) => {
          const akt = trainingsAkts.find((a) => a.id === m.activityId);
          if (!akt) return [];
          return [{ woche: wocheVon(akt.startZeit), paceSKm: m.paceBeiRefHf as number }];
        })
    );

    const minutenProWoche = new Map<string, number>();
    const einheitenProWoche = new Map<string, number>();
    for (let i = 0; i < 12; i++) {
      const w = addTage(montag, -7 * (11 - i));
      minutenProWoche.set(w, 0);
      einheitenProWoche.set(w, 0);
    }
    for (const a of trainingsAkts) {
      const w = wocheVon(a.startZeit);
      if (!minutenProWoche.has(w)) continue;
      minutenProWoche.set(w, (minutenProWoche.get(w) ?? 0) + a.dauerS / 60);
      einheitenProWoche.set(w, (einheitenProWoche.get(w) ?? 0) + 1);
    }
    const konsistenz = [...minutenProWoche.entries()].map(([woche, minuten]) => ({
      woche,
      minuten: Math.round(minuten),
    }));

    // Streak: abgeschlossene Wochen rückwärts, solange ≥ 3 Einheiten
    let streakWochen = 0;
    for (let i = 1; i < 12; i++) {
      const w = addTage(montag, -7 * i);
      if ((einheitenProWoche.get(w) ?? 0) >= 3) streakWochen++;
      else break;
    }

    return {
      dbBereit: true,
      profil,
      heuteHealth: {
        trainingReadiness: h?.trainingReadiness ?? null,
        bodyBatteryMax: h?.bodyBatteryMax ?? null,
        hrvStatus: h?.hrvStatus ?? null,
        hrvLetzteNacht: h?.hrvLetzteNacht ?? null,
        schlafScore: h?.schlafScore ?? null,
        ruhepuls: h?.ruhepuls ?? profil.ruhepuls,
      },
      fitness: fitnessRows.map((r) => ({
        datum: r.datum,
        ctl: Math.round(r.ctl * 10) / 10,
        atl: Math.round(r.atl * 10) / 10,
        tsb: Math.round(r.tsb * 10) / 10,
      })),
      tsbHeute: letzterTag ? Math.round(letzterTag.tsb) : null,
      acwrHeute: letzterTag?.acwr != null ? Math.round(letzterTag.acwr * 100) / 100 : null,
      muskelnHeute,
      letzteAktivitaet: letzteActs[0]
        ? { ...letzteActs[0], startZeit: letzteActs[0].startZeit.toISOString() }
        : null,
      naechsteEinheit: naechste[0] ?? null,
      woche: summe(montag, heute),
      vorwoche: summe(vorMontag, addTage(montag, -1)),
      paceSerie,
      paceTrendSKm: paceTrend(paceSerie),
      referenzPuls: referenzPuls(profil),
      konsistenz,
      streakWochen,
      wocheMinuten: konsistenz[konsistenz.length - 1]?.minuten ?? 0,
    };
  } catch {
    return LEER;
  }
}
