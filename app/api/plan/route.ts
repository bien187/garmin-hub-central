import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { getDb, tables } from "@/lib/db";
import { addTage, heuteIso, montagVon } from "@/lib/format";
import { ladeProfil } from "@/lib/profile";
import { restwochen } from "@/lib/countdown";
import { phasenVorgabe } from "@/lib/engine/plan";

/** GET /api/plan?woche=2026-08-17 — Einheiten, Phase und Hinweise der Woche */
export async function GET(req: NextRequest) {
  const db = getDb();
  const wocheParam = req.nextUrl.searchParams.get("woche");
  const montag = montagVon(wocheParam ?? heuteIso());
  const sonntag = addTage(montag, 6);

  const einheiten = await db
    .select()
    .from(tables.plannedWorkouts)
    .where(
      and(
        gte(tables.plannedWorkouts.datum, montag),
        lte(tables.plannedWorkouts.datum, sonntag)
      )
    )
    .orderBy(asc(tables.plannedWorkouts.datum));

  const hinweisRows = await db
    .select()
    .from(tables.appSettings)
    .where(eq(tables.appSettings.key, `plan_hinweise_${montag}`));

  const profil = await ladeProfil();
  const v = phasenVorgabe(restwochen(montag, profil.rsDatum));

  return NextResponse.json({
    montag,
    phase: { nr: v.nr, name: v.name, fokus: v.fokus },
    einheiten,
    hinweise: (hinweisRows[0]?.value as string[] | undefined) ?? [],
    geplanteMin: einheiten.reduce((s, e) => s + (e.dauerMin ?? 0), 0),
    budgetMin: profil.wochenBudgetMin,
  });
}
