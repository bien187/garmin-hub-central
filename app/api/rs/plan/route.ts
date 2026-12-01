import { NextRequest, NextResponse } from "next/server";
import { rsZugang } from "@/lib/feature-route";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { getDb, tables } from "@/lib/db";
import { istMigrationsFehler, migrationAusstehend } from "@/lib/api";
import { addTage, heuteIso, montagVon } from "@/lib/format";
import { hrZonen, ladeProfil } from "@/lib/profile";
import { PHASEN, phaseFuer } from "@/lib/engine/rs/phasen";

/** GET /api/rs/plan?woche=2026-11-16 — Einheiten, Phase, Hinweise und offene Tagebücher der Woche */
export async function GET(req: NextRequest) {
  const kein = await rsZugang();
  if (kein) return kein;
  const db = getDb();
  const wocheParam = req.nextUrl.searchParams.get("woche");
  const montag = montagVon(wocheParam ?? heuteIso());
  const sonntag = addTage(montag, 6);

  let einheiten: (typeof tables.plannedWorkouts.$inferSelect)[];
  try {
    einheiten = await db
      .select()
      .from(tables.plannedWorkouts)
      .where(and(gte(tables.plannedWorkouts.datum, montag), lte(tables.plannedWorkouts.datum, sonntag)))
      .orderBy(asc(tables.plannedWorkouts.datum));
  } catch (e) {
    // Neue Spalten (fest, verschoben_von) fehlen bis zur Migration
    if (istMigrationsFehler(e)) return migrationAusstehend();
    throw e;
  }

  const hinweisRows = await db
    .select()
    .from(tables.appSettings)
    .where(eq(tables.appSettings.key, `plan_hinweise_${montag}`));

  // Tagebuch-Status pro Einheit (Tabelle kann vor der Migration fehlen)
  let tagebuchIds = new Set<string>();
  try {
    const tb = await db
      .select({ pid: tables.trainingsTagebuch.plannedWorkoutId })
      .from(tables.trainingsTagebuch)
      .where(and(gte(tables.trainingsTagebuch.datum, montag), lte(tables.trainingsTagebuch.datum, sonntag)));
    tagebuchIds = new Set(tb.map((t) => t.pid).filter((x): x is string => !!x));
  } catch {
    /* Migration ausstehend */
  }

  const profil = await ladeProfil();
  const phase = phaseFuer(montag);
  const zonen = hrZonen(profil);

  return NextResponse.json({
    montag,
    phase: { nr: phase.nr, name: phase.name, fokus: phase.fokus, von: phase.von, bis: phase.bis },
    einheiten: einheiten.map((e) => ({ ...e, tagebuch: tagebuchIds.has(e.id) })),
    hinweise: (hinweisRows[0]?.value as string[] | undefined) ?? [],
    geplanteMin: einheiten.filter((e) => e.status !== "ersetzt").reduce((s, e) => s + (e.dauerMin ?? 0), 0),
    budgetMin: Math.round(profil.wochenBudgetH * 60),
    phasen: PHASEN.map((p) => ({ nr: p.nr, name: p.name, von: p.von, bis: p.bis })),
    zonen: { z1: zonen.z1, z2: zonen.z2, z3: zonen.z3 },
  });
}
