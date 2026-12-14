import { NextResponse } from "next/server";
import { desc, gte } from "drizzle-orm";
import { getDb, tables } from "@/lib/db";
import { MUSKELGRUPPEN } from "@/lib/engine/muscle";
import { muskelStatusJetzt } from "@/lib/server/muscle-service";
import { requireSession } from "@/lib/api";
import { addTage, heuteIso } from "@/lib/format";

/** GET /api/body — Muskelstatus jetzt (live) + Verlauf + Beiträge + Systemik */
export async function GET() {
  const nichtAuth = await requireSession();
  if (nichtAuth) return nichtAuth;
  const db = getDb();
  const heute = heuteIso();

  // Live aus den Einheiten der letzten 14 Tage (muscle_state fehlt „heute" bis zur ersten Neuberechnung)
  const status = await muskelStatusJetzt();
  const heuteStand: Record<string, number> = {};
  for (const m of MUSKELGRUPPEN) heuteStand[m.id] = Math.round(status.rest[m.id] * 10) / 10;

  const verlauf = await db
    .select()
    .from(tables.muscleState)
    .where(gte(tables.muscleState.datum, addTage(heute, -14)));

  const sparklines: Record<string, { datum: string; wert: number }[]> = {};
  for (const m of MUSKELGRUPPEN) {
    sparklines[m.id] = [
      ...verlauf
        .filter((r) => r.muskelId === m.id && r.datum < heute)
        .sort((a, b) => a.datum.localeCompare(b.datum))
        .map((r) => ({ datum: r.datum, wert: r.restbelastungProzent })),
      { datum: heute, wert: heuteStand[m.id] },
    ];
  }

  // Beiträge der letzten 7 Tage (Muskel-Sheet)
  const seit7 = Date.now() - 7 * 86_400_000;
  const beitraege = status.beitraege.filter((b) => b.zeitpunktMs >= seit7);
  const belastbarInH = status.belastbarInH;

  const [fitness] = await db
    .select()
    .from(tables.computedDaily)
    .orderBy(desc(tables.computedDaily.datum))
    .limit(1);

  const hrvTrend = await db
    .select({
      datum: tables.dailyHealth.datum,
      hrv: tables.dailyHealth.hrvLetzteNacht,
    })
    .from(tables.dailyHealth)
    .where(gte(tables.dailyHealth.datum, addTage(heute, -7)))
    .orderBy(tables.dailyHealth.datum);

  return NextResponse.json({
    heute: heuteStand,
    belastbarInH,
    sparklines,
    beitraege: beitraege.map((b) => ({
      activityId: b.activityId,
      name: b.name,
      typ: b.typ,
      startZeit: b.startZeit.toISOString(),
      lasten: b.lasten,
    })),
    systemisch: {
      tsb: fitness?.tsb ?? null,
      acwr: fitness?.acwr ?? null,
      hrvTrend,
    },
  });
}
