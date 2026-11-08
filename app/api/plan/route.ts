import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { getDb, tables } from "@/lib/db";
import { addTage, heuteIso, montagVon } from "@/lib/format";
import { aktuellePhase } from "@/lib/ep/phasen";
import { ladeAnpassungen, ladeRennrad, ladeZeitfenster } from "@/lib/server/plan-service";
import { ladeProfil } from "@/lib/profile";
import { MIN_SLOT_MIN, STANDARD_VERFUEGBAR_MIN } from "@/lib/engine/plan";
import { radBlock, standardZeit } from "@/lib/engine/rad-plan";

/** GET /api/plan?woche=2026-07-20 — Einheiten + Hinweise der Woche */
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
  const radModus = profil.planModus !== "ep";
  const block = radBlock(montag);
  const phase = radModus
    ? { nr: block.woche, name: `Block-Woche ${block.woche}/4 · ${block.name}`, fokus: block.fokus }
    : aktuellePhase(montag, profil.niveau);
  // Zeitfenster, die gelten, wenn ein Tag nicht eingetragen ist
  const standardZeitfenster = Object.fromEntries(
    Array.from({ length: 7 }, (_, i) => {
      const d = addTage(montag, i);
      return [d, radModus ? standardZeit(d) : STANDARD_VERFUEGBAR_MIN];
    })
  );
  const zeitfenster = await ladeZeitfenster(montag);

  return NextResponse.json({
    montag,
    phase,
    einheiten,
    hinweise: (hinweisRows[0]?.value as string[] | undefined) ?? [],
    anpassungen: await ladeAnpassungen(montag),
    zeitfenster,
    standardZeitfenster,
    modus: radModus ? "rad" : "ep",
    rennrad: await ladeRennrad().catch(() => null),
    // abgeleitet für ältere Clients/Demo: Tage mit zu wenig Zeit
    nichtVerfuegbar: Object.entries(zeitfenster)
      .filter(([, min]) => min < MIN_SLOT_MIN)
      .map(([d]) => d),
  });
}
