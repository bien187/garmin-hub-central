import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { getDb, tables } from "@/lib/db";
import { ladeZonen } from "@/lib/server/zonen-service";
import { gapAusStreams } from "@/lib/engine/gap";
import {
  aerobeEntkopplung,
  effizienzIndex,
  zonenVerteilung,
} from "@/lib/engine/efficiency";
import { mappeGarminUebung, MUSKEL_TEMPLATES } from "@/lib/engine/muscle";
import { requireSession } from "@/lib/api";
import { recomputeAll } from "@/lib/server/compute";
import { muskelLastenDerAktivitaet } from "@/lib/server/muscle-service";
import { analysiereRadfahrt, istRadTyp } from "@/lib/engine/rad-analyse";
import { analysiereSkitag, istSkiTyp } from "@/lib/engine/ski-analyse";
import { feature } from "@/config/athlet";

/** GET /api/activities/[id] — Detail inkl. Streams + berechneter Metriken */
export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  const activityId = Number(id);
  if (!Number.isFinite(activityId)) {
    return NextResponse.json({ error: "Ungültige ID" }, { status: 400 });
  }

  const db = getDb();
  const [aktivitaet] = await db
    .select()
    .from(tables.activities)
    .where(
      and(eq(tables.activities.id, activityId), isNull(tables.activities.deletedAt))
    );
  if (!aktivitaet) {
    return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
  }

  const [streams] = await db
    .select()
    .from(tables.activityStreams)
    .where(eq(tables.activityStreams.activityId, activityId));

  const saetze = await db
    .select()
    .from(tables.strengthSets)
    .where(eq(tables.strengthSets.activityId, activityId));

  // Zonen sportspezifisch wie auf der Uhr — sonst weicht die hier
  // angezeigte Zonenverteilung von der in Garmin Connect ab.
  const zonen = await ladeZonen(aktivitaet.typ);

  // Radfahrten: radspezifische Analyse statt Laufmetriken (GAP, km-Pace)
  const istRad = feature("radAnalyse") && istRadTyp(aktivitaet.typ);
  const rad = istRad
    ? analysiereRadfahrt(
        streams ? { zeitS: streams.zeitS, distanzM: streams.distanzM, ele: streams.ele, hr: streams.hr } : null,
        { dauerS: aktivitaet.dauerS, distanzM: aktivitaet.distanzM, hmAuf: aktivitaet.hmAuf, raw: aktivitaet.raw }
      )
    : null;

  // Skitage: Abfahrten, Lift, km/h statt Laufmetriken (Pace, GAP, Splits, EF)
  const istSki = istSkiTyp(aktivitaet.typ);
  const ski = istSki
    ? analysiereSkitag(
        streams ? { zeitS: streams.zeitS, ele: streams.ele, distanzM: streams.distanzM, hr: streams.hr } : null,
        { typ: aktivitaet.typ }
      )
    : null;
  const ohneLaufMetriken = istRad || istSki;

  let gap = null;
  let entkopplung: number | null = null;
  let zonenZeit = null;
  if (streams?.zeitS) {
    if (streams.distanzM && streams.ele && !ohneLaufMetriken) {
      gap = gapAusStreams(streams.zeitS, streams.distanzM, streams.ele);
    }
    if (streams.distanzM && streams.hr && !ohneLaufMetriken) {
      entkopplung = aerobeEntkopplung(streams.zeitS, streams.distanzM, streams.hr);
    }
    if (streams.hr) {
      zonenZeit = zonenVerteilung(streams.zeitS, streams.hr, zonen);
    }
  }

  const ef = ohneLaufMetriken ? null : effizienzIndex({
    dauerS: aktivitaet.dauerS,
    distanzM: aktivitaet.distanzM ?? 0,
    avgHr: aktivitaet.avgHr,
    hmAuf: aktivitaet.hmAuf,
  });

  /* Splits pro km aus Streams */
  const splits: { km: number; zeitS: number; paceSKm: number; hmAuf: number }[] = [];
  if (streams?.zeitS && streams.distanzM && !ohneLaufMetriken) {
    let kmGrenze = 1000;
    let letzteZeit = streams.zeitS[0] ?? 0;
    let letzteEle: number | null = null;
    let hmAuf = 0;
    for (let i = 0; i < streams.zeitS.length; i++) {
      const d = streams.distanzM[i];
      const e = streams.ele?.[i] ?? null;
      if (e != null && letzteEle != null && e > letzteEle) hmAuf += e - letzteEle;
      if (e != null) letzteEle = e;
      if (d != null && d >= kmGrenze) {
        const zeit = streams.zeitS[i] - letzteZeit;
        splits.push({
          km: kmGrenze / 1000,
          zeitS: zeit,
          paceSKm: zeit,
          hmAuf: Math.round(hmAuf),
        });
        letzteZeit = streams.zeitS[i];
        hmAuf = 0;
        kmGrenze += 1000;
      }
    }
  }

  // Belastete Muskeln — gleiche Regel wie Karte und Neuberechnung (inkl. Plan-Ersatz, Kalibrierung)
  const muskel = await muskelLastenDerAktivitaet(aktivitaet.id).catch(() => null);

  return NextResponse.json({
    aktivitaet,
    streams: streams ?? null,
    muskelLasten: muskel?.lasten ?? null,
    muskelQuelle: muskel?.quelle ?? null,
    saetze: saetze.map((s) => ({
      ...s,
      muskelgruppen: s.muskelgruppen ?? mappeGarminUebung(s.garminName, s.uebungName).haupt,
    })),
    metriken: {
      gapPaceSKm: gap?.gapPaceSKm ?? null,
      istPaceSKm: ohneLaufMetriken ? null : (gap?.istPaceSKm ?? aktivitaet.avgPace),
      entkopplung,
      effizienzIndex: ef,
      zonenZeit,
      splits,
      zonen,
      rad,
      istSki,
      ski,
    },
  });
}

/**
 * PATCH /api/activities/[id] — manuelles Muskel-Template setzen/entfernen.
 * Body: { manualMuscleTemplate: string | null }. Gilt nur für Kraft-Einheiten
 * ohne erkannte Garmin-Übungen; mit erkannten Sätzen zählen immer die Sätze
 * (lastenKrafteinheit in lib/engine/muscle.ts). Danach Neuberechnung.
 */
export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const nichtAuth = await requireSession();
  if (nichtAuth) return nichtAuth;

  const { id } = await ctx.params;
  const activityId = Number(id);
  if (!Number.isFinite(activityId)) {
    return NextResponse.json({ error: "Ungültige ID" }, { status: 400 });
  }
  const body = await req.json().catch(() => ({}));
  const template = body?.manualMuscleTemplate ?? null;
  const gueltig =
    template === null || MUSKEL_TEMPLATES.some((t) => t.id === template);
  if (!gueltig) {
    return NextResponse.json({ error: "Unbekanntes Template" }, { status: 400 });
  }

  const db = getDb();
  await db
    .update(tables.activities)
    .set({ manualMuscleTemplate: template })
    .where(
      and(eq(tables.activities.id, activityId), isNull(tables.activities.deletedAt))
    );
  await recomputeAll();
  return NextResponse.json({ ok: true });
}

/**
 * DELETE /api/activities/[id] — lokaler Soft-Delete (Aktivität bleibt bei
 * Garmin). Setzt deleted_at; die Zeile bleibt als Ausschluss bestehen, damit
 * der Sync sie nicht wieder einblendet. Idempotent. Danach Neuberechnung,
 * damit Statistiken und Muskelstatus die Einheit sofort ausklammern.
 */
export async function DELETE(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const nichtAuth = await requireSession();
  if (nichtAuth) return nichtAuth;

  const { id } = await ctx.params;
  const activityId = Number(id);
  if (!Number.isFinite(activityId)) {
    return NextResponse.json({ error: "Ungültige ID" }, { status: 400 });
  }

  const db = getDb();
  await db
    .update(tables.activities)
    .set({ deletedAt: new Date() })
    .where(
      and(eq(tables.activities.id, activityId), isNull(tables.activities.deletedAt))
    );
  await recomputeAll();
  return NextResponse.json({ ok: true });
}
