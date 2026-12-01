import { and, gte, isNull, lte } from "drizzle-orm";
import { getDb, tables } from "@/lib/db";
import { addTage, heuteIso } from "@/lib/format";
import {
  gesundheitsTrends,
  laufBestwerte,
  radBestwerte,
  summen,
  vo2maxVerlauf,
  wochenUmfang,
  type Bestwert,
  type Sportart,
  type Summe,
  type Trend,
  type Vo2Punkt,
  type WochenUmfang,
} from "@/lib/engine/daten";
import { ladeLaufModell } from "./ep-service";

export interface DatenSeite {
  heute: string;
  umfang: WochenUmfang[];
  summen: { tage: number; werte: Record<Sportart, Summe> }[];
  radBestwerte: Bestwert[];
  laufBestwerte: Bestwert[];
  vo2max: Vo2Punkt[];
  trends: Trend[];
  /** 5-km-Schätzung aus dem Laufmodell (s), null = keine Grundlage */
  fuenfKmS: number | null;
  aktivitaetenGesamt: number;
}

/** Alle Werte der Datenseite aus der eigenen DB (Garmin-Sync) */
export async function ladeDatenSeite(): Promise<DatenSeite> {
  const db = getDb();
  const heute = heuteIso();
  const acts = await db
    .select({
      id: tables.activities.id,
      typ: tables.activities.typ,
      name: tables.activities.name,
      startZeit: tables.activities.startZeit,
      dauerS: tables.activities.dauerS,
      distanzM: tables.activities.distanzM,
      hmAuf: tables.activities.hmAuf,
      vo2max: tables.activities.vo2maxWert,
      raw: tables.activities.raw,
    })
    .from(tables.activities)
    .where(isNull(tables.activities.deletedAt));
  const health = await db
    .select({
      datum: tables.dailyHealth.datum,
      ruhepuls: tables.dailyHealth.ruhepuls,
      hrvLetzteNacht: tables.dailyHealth.hrvLetzteNacht,
      schlafScore: tables.dailyHealth.schlafScore,
      bodyBatteryMax: tables.dailyHealth.bodyBatteryMax,
      stressAvg: tables.dailyHealth.stressAvg,
      schritte: tables.dailyHealth.schritte,
    })
    .from(tables.dailyHealth)
    .where(and(gte(tables.dailyHealth.datum, addTage(heute, -27)), lte(tables.dailyHealth.datum, heute)));
  const modell = await ladeLaufModell();
  return {
    heute,
    umfang: wochenUmfang(acts, heute, 12),
    summen: [30, 90, 365].map((tage) => ({ tage, werte: summen(acts, heute, tage) })),
    radBestwerte: radBestwerte(acts),
    laufBestwerte: laufBestwerte(acts),
    vo2max: vo2maxVerlauf(acts, heute, 26),
    trends: gesundheitsTrends(health, heute, 28),
    fuenfKmS: modell?.fuenfKmS ?? null,
    aktivitaetenGesamt: acts.length,
  };
}
