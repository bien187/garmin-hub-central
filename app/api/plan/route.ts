import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { getDb, tables } from "@/lib/db";
import { addTage, heuteIso, montagVon } from "@/lib/format";
import { ladeProfil } from "@/lib/profile";
import { aktuellePhase } from "@/lib/ep/phasen";
import { EP_PRUEFUNG } from "@/lib/ep/termine";
import { ladeAnpassungen } from "@/lib/server/plan-service";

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
  const phase = aktuellePhase(montag, profil.epDatum);

  /* Die EP ist ein fixer Termin. Liegt sie in dieser Woche, wird sie auch
     dann angezeigt, wenn noch kein Plan generiert wurde. Andere Einheiten
     am EP-Tag werden ausgeblendet — dort ist kein Training vorgesehen. */
  const epInWoche =
    EP_PRUEFUNG.datum >= montag && EP_PRUEFUNG.datum <= sonntag;
  const epVorhanden = einheiten.some((e) => e.typ === EP_PRUEFUNG.typ);
  const sichtbar = epInWoche
    ? einheiten.filter(
        (e) => e.datum !== EP_PRUEFUNG.datum || e.typ === EP_PRUEFUNG.typ
      )
    : einheiten;

  if (epInWoche && !epVorhanden) {
    sichtbar.push({
      id: `ep-fix-${EP_PRUEFUNG.datum}`,
      datum: EP_PRUEFUNG.datum,
      phase: phase.nr,
      typ: EP_PRUEFUNG.typ,
      titel: EP_PRUEFUNG.titel,
      beschreibung:
        "Fixer Prüfungstermin. Kein Training davor — höchstens leichtes Aufwärmen. Checkliste im Eintrag öffnen.",
      struktur: null,
      erwarteterTrimp: 0,
      garminWorkoutId: null,
      garminScheduleId: null,
      syncToGarmin: false,
      status: "geplant",
      matchedActivityId: null,
      anpassungsGrund: "EP-Tag: kein Training, keine Zusatzbelastung.",
    } as (typeof sichtbar)[number]);
    sichtbar.sort((a, b) => a.datum.localeCompare(b.datum));
  }

  return NextResponse.json({
    montag,
    phase,
    epDatum: EP_PRUEFUNG.datum,
    einheiten: sichtbar,
    hinweise: (hinweisRows[0]?.value as string[] | undefined) ?? [],
    anpassungen: await ladeAnpassungen(montag),
  });
}
