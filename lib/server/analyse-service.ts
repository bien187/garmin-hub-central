import { and, asc, desc, gte, isNull, lte } from "drizzle-orm";
import { getDb, tables } from "@/lib/db";
import { ladeProfil } from "@/lib/profile";
import { ladeLaufModell, lastlaufModellSekunden } from "./ep-service";
import { analysiereLeistung, type Leistungsanalyse } from "@/lib/engine/leistungsanalyse";
import { addTage, heuteIso, isoDatum, tageDiff } from "@/lib/format";
import { EP_DATUM } from "@/lib/ep/konstanten";
import type { DisziplinId } from "@/lib/ep/disziplinen";
import { istLauf } from "./compute";

function istLastmarsch(name: string | null): boolean {
  const n = (name ?? "").toLowerCase();
  return n.includes("lastlauf") || n.includes("lastmarsch") || n.includes("ruck") || n.includes("weste");
}

/** Leistungsanalyse aus der eigenen DB (Garmin-Daten + Benchmarks) */
export async function ladeLeistungsanalyse(): Promise<Leistungsanalyse> {
  const db = getDb();
  const heute = heuteIso();
  const profil = await ladeProfil();

  const acts = await db
    .select({
      typ: tables.activities.typ,
      name: tables.activities.name,
      startZeit: tables.activities.startZeit,
      dauerS: tables.activities.dauerS,
      distanzM: tables.activities.distanzM,
      avgHr: tables.activities.avgHr,
      vo2max: tables.activities.vo2maxWert,
    })
    .from(tables.activities)
    .where(and(gte(tables.activities.startZeit, new Date(addTage(heute, -90) + "T00:00:00")), isNull(tables.activities.deletedAt)))
    .orderBy(asc(tables.activities.startZeit));
  const laeufe = acts
    .filter((a) => istLauf(a.typ) && !istLastmarsch(a.name))
    .map((a) => ({ datum: isoDatum(new Date(a.startZeit)), distanzM: a.distanzM, dauerS: a.dauerS, avgHr: a.avgHr, vo2max: a.vo2max }));

  const gesundheit = await db
    .select()
    .from(tables.dailyHealth)
    .where(and(gte(tables.dailyHealth.datum, addTage(heute, -27)), lte(tables.dailyHealth.datum, heute)));

  const fit = await db.select().from(tables.computedDaily).orderBy(desc(tables.computedDaily.datum)).limit(29);
  const jetzt = fit[0];
  const vor28 = fit.find((f) => tageDiff(f.datum, jetzt?.datum ?? heute) >= 28);

  const bench = await db.select().from(tables.epBenchmarks).orderBy(desc(tables.epBenchmarks.datum));
  const benchmarks: Partial<Record<DisziplinId, { wert: number; datum: string }>> = {};
  for (const b of bench) {
    const id = b.disziplin as DisziplinId;
    if (!benchmarks[id]) benchmarks[id] = { wert: b.wert, datum: b.datum };
  }

  const modell = await ladeLaufModell();
  return analysiereLeistung({
    heute,
    tageBisEp: Math.max(0, tageDiff(heute, EP_DATUM)),
    laeufe,
    fuenfKmS: modell?.fuenfKmS ?? null,
    anzahlEfforts: modell?.anzahlEfforts ?? 0,
    marschSchaetzungS: lastlaufModellSekunden(modell, profil),
    gesundheit: gesundheit.map((h) => ({
      datum: h.datum,
      ruhepuls: h.ruhepuls,
      hrvLetzteNacht: h.hrvLetzteNacht,
      hrvStatus: h.hrvStatus,
      schlafScore: h.schlafScore,
      schlafDauerS: h.schlafDauerS,
      stressAvg: h.stressAvg,
      bodyBatteryMax: h.bodyBatteryMax,
      trainingReadiness: h.trainingReadiness,
      raw: h.raw,
    })),
    fitness: {
      ctl: jetzt?.ctl ?? null,
      ctlVor28: vor28?.ctl ?? null,
      atl: jetzt?.atl ?? null,
      tsb: jetzt?.tsb ?? null,
      acwr: jetzt?.acwr ?? null,
    },
    benchmarks,
    ausgangswerte: profil.ausgangswerte,
    ausruestung: profil.ausruestung,
  });
}
