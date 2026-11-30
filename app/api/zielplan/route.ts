import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { getDb, tables } from "@/lib/db";
import { addTage, heuteIso, montagVon } from "@/lib/format";
import { aktuellePhase } from "@/lib/ep/phasen";
import { requireSession } from "@/lib/api";
import { nurZielplan } from "@/lib/feature-route";
import { ladeAnpassungen, ladeRennrad, ladeZeitfenster } from "@/lib/server/plan-service";
import { ladeProfil } from "@/lib/profile";
import { MIN_SLOT_MIN, STANDARD_VERFUEGBAR_MIN } from "@/lib/engine/generatoren/zielplan";
import { radBlock, standardZeit } from "@/lib/engine/generatoren/rad-plan";
import { BODYWEIGHT } from "@/lib/engine/variante";
import { feature } from "@/config/athlet";

/**
 * GET /api/zielplan?woche=2027-01-04 — Woche der Zielplan-Familie (Jere,
 * Joël): Einheiten, Hinweise, Anpassungen, Phase, Zeitfenster bzw.
 * gesperrte Tage, Rennrad. Bens Plan nutzt /api/plan.
 */
export async function GET(req: NextRequest) {
  const aus = nurZielplan();
  if (aus) return aus;
  const nichtAuth = await requireSession();
  if (nichtAuth) return nichtAuth;

  const db = getDb();
  const montag = montagVon(req.nextUrl.searchParams.get("woche") ?? heuteIso());
  const einheiten = await db
    .select()
    .from(tables.plannedWorkouts)
    .where(and(gte(tables.plannedWorkouts.datum, montag), lte(tables.plannedWorkouts.datum, addTage(montag, 6))))
    .orderBy(asc(tables.plannedWorkouts.datum));
  const [hinweise] = await db
    .select()
    .from(tables.appSettings)
    .where(eq(tables.appSettings.key, `plan_hinweise_${montag}`));

  const profil = await ladeProfil();
  // Rennrad-Ausrichtung (Jere, Standard): Block-Woche statt EP-Phase
  const radModus = BODYWEIGHT && feature("rennrad") && profil.planModus !== "ep";
  const block = radBlock(montag);
  const phase = radModus
    ? { nr: block.woche, name: `Block-Woche ${block.woche}/4 · ${block.name}`, fokus: [block.fokus].flat() }
    : aktuellePhase(montag, profil.niveau);
  const zeitfenster = await ladeZeitfenster(montag);
  // Zeitfenster, die gelten, wenn ein Tag nicht eingetragen ist
  const standardZeitfenster = Object.fromEntries(
    Array.from({ length: 7 }, (_, i) => {
      const d = addTage(montag, i);
      return [d, radModus ? standardZeit(d) : STANDARD_VERFUEGBAR_MIN];
    })
  );

  return NextResponse.json({
    montag,
    phase: { nr: phase.nr, name: phase.name, fokus: phase.fokus },
    einheiten,
    hinweise: (hinweise?.value as string[] | undefined) ?? [],
    anpassungen: await ladeAnpassungen(montag),
    zeitfenster,
    standardZeitfenster,
    modus: radModus ? "rad" : "ep",
    // Rennrad-Schalter nur für Athleten mit features.rennrad
    rennrad: feature("rennrad") ? await ladeRennrad().catch(() => null) : null,
    // gesperrte Tage = Tage mit zu wenig Zeit
    nichtVerfuegbar: Object.entries(zeitfenster)
      .filter(([, min]) => min < MIN_SLOT_MIN)
      .map(([d]) => d),
  });
}
