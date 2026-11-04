import { NextResponse } from "next/server";
import { asc, isNull, sql } from "drizzle-orm";
import { getDb, tables } from "@/lib/db";
import { addTage, heuteIso, isoDatum, montagVon } from "@/lib/format";
import { berechneFitnessSerie } from "@/lib/engine/fitness";
import { fasseZusammen } from "@/lib/engine/pace-bei-hr";
import { ladePaceKonfiguration } from "@/lib/server/pace-config";

export const dynamic = "force-dynamic";

export interface VerlaufsPacePunkt {
  woche: string;
  paceSKm: number | null;
  /** Gleitender 4-Wochen-Schnitt (nur aus vorhandenen Wochen) */
  mittel: number | null;
}

/**
 * GET /api/progress — komplette Verlaufsdaten vom ersten Trainingstag bis
 * heute. Wird bei jedem Laden und nach jedem Sync neu gelesen; es gibt
 * keine feste 90-Tage-Grenze und keine gecachten Altwerte.
 */
export async function GET() {
  try {
    const db = getDb();
    const heute = heuteIso();

    const [erste, computedRows, konfig, actMeta, syncMeta] = await Promise.all([
      db
        .select({ start: sql<string | null>`min(${tables.activities.startZeit})` })
        .from(tables.activities)
        .where(isNull(tables.activities.deletedAt)),
      db
        .select()
        .from(tables.computedDaily)
        .orderBy(asc(tables.computedDaily.datum)),
      ladePaceKonfiguration(),
      db
        .select({ ts: sql<string | null>`max(${tables.activities.syncedAt})` })
        .from(tables.activities)
        .where(isNull(tables.activities.deletedAt)),
      db
        .select({ ts: sql<string | null>`max(${tables.syncState.aktualisiert})` })
        .from(tables.syncState),
    ]);

    const startRoh = erste[0]?.start;
    const start = startRoh ? isoDatum(new Date(startRoh)) : null;
    if (!start) {
      return NextResponse.json({
        fitness: [],
        pace: [],
        refHr: konfig.refHr,
        toleranzBpm: konfig.toleranzBpm,
        quelle: konfig.quelle,
        start: null,
        heute,
        zuletztAktualisiert: null,
      });
    }

    const proTag = new Map(computedRows.map((r) => [r.datum, r]));

    /* Lückenlose Tagesserie bis heute — fehlende Tage zählen als Ruhetag,
       nicht als Nullwert in der Anzeige. */
    const tage: { datum: string; trimp: number }[] = [];
    for (let d = start; d <= heute; d = addTage(d, 1)) {
      tage.push({ datum: d, trimp: proTag.get(d)?.trimpGesamt ?? 0 });
    }
    const fitness = berechneFitnessSerie(tage).map((f) => ({
      datum: f.datum,
      ctl: Math.round(f.ctl * 10) / 10,
      atl: Math.round(f.atl * 10) / 10,
      tsb: Math.round(f.tsb * 10) / 10,
    }));

    /* Pace-Wochen vom ersten Trainingsmontag bis zur aktuellen Woche.
       Wochen ohne gültige Pace bleiben `null` — die Zeitachse bleibt
       vollständig, ohne falsche Null-Werte zu zeichnen. */
    const paceWochen: VerlaufsPacePunkt[] = [];
    const gueltigePace: number[] = [];
    const letzteWoche = montagVon(heute);
    for (let woche = montagVon(start); woche <= letzteWoche; woche = addTage(woche, 7)) {
      const werte = [];
      for (let i = 0; i < 7; i++) {
        const r = proTag.get(addTage(woche, i));
        if (r?.paceRefHrSKm != null && (r.paceRefHrSekunden ?? 0) > 0) {
          werte.push({
            paceSKm: r.paceRefHrSKm,
            sekunden: r.paceRefHrSekunden ?? 60,
          });
        }
      }
      const zusammen = werte.length > 0 ? fasseZusammen(werte) : null;
      const paceSKm = zusammen ? Math.round(zusammen.paceSKm) : null;
      if (paceSKm != null) {
        gueltigePace.push(paceSKm);
        if (gueltigePace.length > 4) gueltigePace.shift();
      }
      paceWochen.push({
        woche,
        paceSKm,
        mittel:
          paceSKm != null && gueltigePace.length >= 2
            ? Math.round(gueltigePace.reduce((s, v) => s + v, 0) / gueltigePace.length)
            : null,
      });
    }

    const zeiten = [actMeta[0]?.ts, syncMeta[0]?.ts]
      .filter((v): v is string => !!v)
      .map((v) => new Date(v).getTime())
      .filter((v) => Number.isFinite(v));
    const zuletztAktualisiert =
      zeiten.length > 0 ? new Date(Math.max(...zeiten)).toISOString() : null;

    return NextResponse.json({
      fitness,
      pace: paceWochen,
      refHr: konfig.refHr,
      toleranzBpm: konfig.toleranzBpm,
      quelle: konfig.quelle,
      start,
      heute,
      zuletztAktualisiert,
    });
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof Error
            ? e.message
            : "Verlaufsdaten konnten nicht geladen werden.",
      },
      { status: 500 }
    );
  }
}
