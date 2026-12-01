import { NextRequest, NextResponse } from "next/server";
import { rsZugang } from "@/lib/feature-route";
import { and, desc, gte, isNull, lte } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb, tables } from "@/lib/db";
import { istMigrationsFehler, migrationAusstehend, parseBody } from "@/lib/api";
import { addTage, heuteIso, lokalDatum, montagVon } from "@/lib/format";
import { BeschwerdeSchema } from "@/lib/engine/rs/beschwerden";
import { ladeVertraeglichkeit } from "@/lib/server/rs-plan-service";

/** Beschwerden treten bei Joël typischerweise 1–3 Tage nach dem Lauf auf */
const RUECKBLICK_H = 72;

/**
 * GET /api/rs/beschwerden?tage=90 — Beschwerden, neueste zuerst. Jede Beschwerde
 * bekommt die Trainings der vorangegangenen 72 Stunden angehängt (berechnet,
 * nicht gespeichert), dazu die aktuelle Verträglichkeits-Einschätzung.
 */
export async function GET(req: NextRequest) {
  const kein = await rsZugang();
  if (kein) return kein;
  const tage = Math.min(365, Math.max(7, Number(req.nextUrl.searchParams.get("tage")) || 90));
  const db = getDb();
  const heute = heuteIso();
  const von = new Date(addTage(heute, -tage) + "T00:00:00Z");

  try {
    const rows = await db
      .select()
      .from(tables.beschwerden)
      .where(gte(tables.beschwerden.zeitpunkt, von))
      .orderBy(desc(tables.beschwerden.zeitpunkt));

    let akts: { id: number; typ: string; name: string | null; startZeit: Date; dauerS: number }[] = [];
    let plan: { id: string; typ: string; titel: string; datum: string; matchedActivityId: number | null }[] = [];
    if (rows.length > 0) {
      const fruehestes = new Date(rows[rows.length - 1].zeitpunkt.getTime() - RUECKBLICK_H * 3_600_000);
      [akts, plan] = await Promise.all([
        db
          .select({
            id: tables.activities.id,
            typ: tables.activities.typ,
            name: tables.activities.name,
            startZeit: tables.activities.startZeit,
            dauerS: tables.activities.dauerS,
          })
          .from(tables.activities)
          .where(and(gte(tables.activities.startZeit, fruehestes), isNull(tables.activities.deletedAt))),
        db
          .select({
            id: tables.plannedWorkouts.id,
            typ: tables.plannedWorkouts.typ,
            titel: tables.plannedWorkouts.titel,
            datum: tables.plannedWorkouts.datum,
            matchedActivityId: tables.plannedWorkouts.matchedActivityId,
            status: tables.plannedWorkouts.status,
          })
          .from(tables.plannedWorkouts)
          .where(
            and(
              gte(tables.plannedWorkouts.datum, lokalDatum(fruehestes)),
              lte(tables.plannedWorkouts.datum, heute)
            )
          )
          .then((r) => r.filter((p) => p.status === "absolviert")),
      ]);
    }

    const beschwerden = rows.map((b) => {
      const bis = b.zeitpunkt.getTime();
      const ab = bis - RUECKBLICK_H * 3_600_000;
      const aktVorher = akts
        .filter((a) => a.startZeit.getTime() >= ab && a.startZeit.getTime() <= bis)
        .sort((x, y) => y.startZeit.getTime() - x.startZeit.getTime());
      const aktIds = new Set(aktVorher.map((a) => a.id));
      // Manuell abgehakte Einheiten ohne Garmin-Aktivität (z. B. Mobility) zusätzlich
      const tagAb = lokalDatum(new Date(ab));
      const tagBis = lokalDatum(b.zeitpunkt);
      const planVorher = plan.filter(
        (p) => p.datum >= tagAb && p.datum <= tagBis && (p.matchedActivityId == null || !aktIds.has(p.matchedActivityId))
      );
      return {
        ...b,
        vorher: [
          ...aktVorher.map((a) => ({
            art: "aktivitaet" as const,
            id: String(a.id),
            titel: a.name ?? a.typ,
            typ: a.typ,
            zeitpunkt: a.startZeit.toISOString(),
            stundenDavor: Math.round((bis - a.startZeit.getTime()) / 3_600_000),
          })),
          ...planVorher.map((p) => ({
            art: "plan" as const,
            id: p.id,
            titel: p.titel,
            typ: p.typ,
            zeitpunkt: p.datum + "T12:00:00",
            stundenDavor: null,
          })),
        ],
      };
    });

    const vertraeglichkeit = await ladeVertraeglichkeit(heute, montagVon(heute));
    return NextResponse.json({ beschwerden, vertraeglichkeit });
  } catch (e) {
    if (istMigrationsFehler(e)) return NextResponse.json({ beschwerden: [], vertraeglichkeit: null, migration: true });
    throw e;
  }
}

/** POST /api/rs/beschwerden — Beschwerde erfassen (unabhängig von Garmin) */
export async function POST(req: NextRequest) {
  const kein = await rsZugang();
  if (kein) return kein;
  const { data, error } = await parseBody(req, BeschwerdeSchema);
  if (error) return error;
  const zeitpunkt = new Date(data.zeitpunkt);
  if (zeitpunkt.getTime() > Date.now() + 5 * 60_000) {
    return NextResponse.json({ error: "Zeitpunkt liegt in der Zukunft" }, { status: 400 });
  }
  const db = getDb();
  try {
    const id = randomUUID();
    await db.insert(tables.beschwerden).values({
      id,
      zeitpunkt,
      intensitaet: data.intensitaet,
      lokalisation: data.lokalisation,
      seite: data.seite,
      art: data.art,
      dauerTage: data.dauerTage ?? null,
      alltag: data.alltag,
      trainingAuswirkung: data.trainingAuswirkung,
      warnsignale: data.warnsignale,
      notiz: data.notiz?.trim() || null,
    });
    return NextResponse.json({ ok: true, id });
  } catch (e) {
    if (istMigrationsFehler(e)) return migrationAusstehend();
    throw e;
  }
}
