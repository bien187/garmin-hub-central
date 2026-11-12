import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gte, inArray, isNull } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getDb, tables } from "@/lib/db";
import { istMigrationsFehler, migrationAusstehend, parseBody, requireSession } from "@/lib/api";
import { addTage, heuteIso, lokalDatum } from "@/lib/format";
import {
  antwortenSchema,
  tagebuchTypFuerAktivitaet,
  tagebuchTypFuerPlan,
  TagebuchTyp,
} from "@/lib/engine/tagebuch";

const TYPEN = ["lauf", "kraft", "marsch", "mobility", "ausdauer"] as const;

export interface OffenerEintrag {
  plannedWorkoutId: string | null;
  activityId: number | null;
  datum: string;
  titel: string;
  typ: TagebuchTyp;
}

/**
 * GET /api/tagebuch
 *   ?plannedWorkoutId=…                   → { eintrag }
 *   ?activityId=…                         → { eintrag, kontexte } (ein Kontext pro zugeordneter Plan-Einheit)
 *   ?offen=1                              → { offen: OffenerEintrag[] } (letzte 7 Tage)
 *   sonst                                 → { eintraege } (letzte 60 Tage)
 */
export async function GET(req: NextRequest) {
  const nichtAuth = await requireSession();
  if (nichtAuth) return nichtAuth;
  const p = req.nextUrl.searchParams;
  const db = getDb();
  const T = tables.trainingsTagebuch;

  try {
    const pid = p.get("plannedWorkoutId");
    const aid = p.get("activityId");
    if (pid) {
      const [eintrag] = await db.select().from(T).where(eq(T.plannedWorkoutId, pid));
      return NextResponse.json({ eintrag: eintrag ?? null });
    }
    if (aid) {
      const id = Number(aid);
      if (!Number.isFinite(id)) return NextResponse.json({ error: "Ungültige ID" }, { status: 400 });
      const eintraege = await db.select().from(T).where(eq(T.activityId, id));
      const [akt] = await db
        .select({ typ: tables.activities.typ, startZeit: tables.activities.startZeit, name: tables.activities.name })
        .from(tables.activities)
        .where(eq(tables.activities.id, id));
      const plan = await db
        .select({ id: tables.plannedWorkouts.id, typ: tables.plannedWorkouts.typ, titel: tables.plannedWorkouts.titel })
        .from(tables.plannedWorkouts)
        .where(eq(tables.plannedWorkouts.matchedActivityId, id));
      // Einträge, die über die Plan-Einheit gespeichert wurden, bevor die Aktivität zugeordnet war
      const ueberPlan = plan.length
        ? await db.select().from(T).where(inArray(T.plannedWorkoutId, plan.map((x) => x.id)))
        : [];
      const alle = [...eintraege, ...ueberPlan.filter((u) => !eintraege.some((e) => e.id === u.id))];
      const datum = akt ? lokalDatum(new Date(akt.startZeit)) : null;
      // Eine Garmin-Aktivität kann mehrere Plan-Einheiten abdecken (Mo: Oberkörper + Beine):
      // jede bekommt ihr eigenes Tagebuch. Ohne Plan-Einheit gibt es eines für die Aktivität.
      const kontexte = !akt
        ? []
        : plan.length > 0
          ? plan.map((x) => ({
              plannedWorkoutId: x.id as string | null,
              activityId: id,
              datum: datum as string,
              typ: tagebuchTypFuerPlan(x.typ),
              titel: x.titel,
              ausgefuellt: alle.some((e) => e.plannedWorkoutId === x.id),
            }))
          : [
              {
                plannedWorkoutId: null as string | null,
                activityId: id,
                datum: datum as string,
                typ: tagebuchTypFuerAktivitaet(akt.typ),
                titel: akt.name ?? "Aktivität",
                ausgefuellt: alle.some((e) => e.plannedWorkoutId == null),
              },
            ];
      return NextResponse.json({
        eintrag: eintraege.find((e) => e.plannedWorkoutId == null) ?? eintraege[0] ?? null,
        kontexte,
      });
    }

    if (p.get("offen")) {
      const heute = heuteIso();
      const von = addTage(heute, -7);
      const [plan, akts, eintraege] = await Promise.all([
        db
          .select()
          .from(tables.plannedWorkouts)
          .where(and(gte(tables.plannedWorkouts.datum, von), eq(tables.plannedWorkouts.status, "absolviert"))),
        db
          .select({
            id: tables.activities.id,
            typ: tables.activities.typ,
            name: tables.activities.name,
            startZeit: tables.activities.startZeit,
          })
          .from(tables.activities)
          .where(and(gte(tables.activities.startZeit, new Date(von + "T00:00:00Z")), isNull(tables.activities.deletedAt))),
        db.select({ pid: T.plannedWorkoutId, aid: T.activityId }).from(T).where(gte(T.datum, addTage(von, -1))),
      ]);
      const mitPlan = new Set(eintraege.map((e) => e.pid).filter(Boolean));
      const mitAkt = new Set(eintraege.map((e) => e.aid).filter((x) => x != null));
      const offen: OffenerEintrag[] = [];
      const abgedeckteAkt = new Set<number>();
      for (const e of plan) {
        if (e.typ === "ruhe") continue;
        if (e.matchedActivityId != null) abgedeckteAkt.add(e.matchedActivityId);
        if (mitPlan.has(e.id)) continue;
        // Eine Garmin-Aktivität deckt mehrere Plan-Einheiten ab (Mo: Oberkörper + Beine) —
        // jede Plan-Einheit bekommt trotzdem ihr eigenes Tagebuch.
        offen.push({
          plannedWorkoutId: e.id,
          activityId: e.matchedActivityId,
          datum: e.datum,
          titel: e.titel,
          typ: tagebuchTypFuerPlan(e.typ),
        });
      }
      for (const a of akts) {
        if (abgedeckteAkt.has(a.id) || mitAkt.has(a.id)) continue;
        offen.push({
          plannedWorkoutId: null,
          activityId: a.id,
          datum: lokalDatum(new Date(a.startZeit)),
          titel: a.name ?? "Aktivität",
          typ: tagebuchTypFuerAktivitaet(a.typ),
        });
      }
      offen.sort((a, b) => b.datum.localeCompare(a.datum));
      return NextResponse.json({ offen });
    }

    const roh = await db
      .select()
      .from(T)
      .where(gte(T.datum, addTage(heuteIso(), -60)))
      .orderBy(desc(T.datum), desc(T.erstelltAm));
    const planIds = roh.map((e) => e.plannedWorkoutId).filter((x): x is string => x != null);
    const aktIds = roh.map((e) => e.activityId).filter((x): x is number => x != null);
    const [planTitel, aktTitel] = await Promise.all([
      planIds.length
        ? db
            .select({ id: tables.plannedWorkouts.id, titel: tables.plannedWorkouts.titel })
            .from(tables.plannedWorkouts)
            .where(inArray(tables.plannedWorkouts.id, planIds))
        : [],
      aktIds.length
        ? db
            .select({ id: tables.activities.id, name: tables.activities.name })
            .from(tables.activities)
            .where(inArray(tables.activities.id, aktIds))
        : [],
    ]);
    const eintraege = roh.map((e) => ({
      ...e,
      // Der Eintrag bleibt bestehen, auch wenn die Plan-Einheit später neu generiert wurde
      titel:
        planTitel.find((x) => x.id === e.plannedWorkoutId)?.titel ??
        aktTitel.find((x) => x.id === e.activityId)?.name ??
        "Training",
    }));
    return NextResponse.json({ eintraege });
  } catch (e) {
    if (istMigrationsFehler(e)) {
      return NextResponse.json({ eintrag: null, kontexte: [], offen: [], eintraege: [], migration: true });
    }
    throw e;
  }
}

const PostSchema = z
  .object({
    plannedWorkoutId: z.string().min(1).max(64).nullable().optional(),
    activityId: z.number().int().positive().nullable().optional(),
    datum: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    typ: z.enum(TYPEN),
    antworten: z.record(z.string(), z.unknown()),
  })
  .strict()
  .refine((d) => d.plannedWorkoutId || d.activityId, { message: "Einheit oder Aktivität fehlt" });

/**
 * POST /api/tagebuch — Tagebuch speichern (Upsert pro Plan-Einheit bzw.
 * Aktivität). Verknüpft Plan-Einheit und Garmin-Aktivität gegenseitig,
 * soweit bekannt.
 */
export async function POST(req: NextRequest) {
  const nichtAuth = await requireSession();
  if (nichtAuth) return nichtAuth;
  const { data, error } = await parseBody(req, PostSchema);
  if (error) return error;

  const antworten = antwortenSchema(data.typ).safeParse(data.antworten);
  if (!antworten.success) {
    return NextResponse.json(
      { error: "Bitte alle Pflichtfragen beantworten", details: antworten.error.flatten() },
      { status: 400 }
    );
  }

  const db = getDb();
  const T = tables.trainingsTagebuch;
  try {
    let plannedWorkoutId = data.plannedWorkoutId ?? null;
    let activityId = data.activityId ?? null;

    // Gegenseitige Verknüpfung ergänzen
    if (plannedWorkoutId && activityId == null) {
      const [pw] = await db
        .select({ aid: tables.plannedWorkouts.matchedActivityId })
        .from(tables.plannedWorkouts)
        .where(eq(tables.plannedWorkouts.id, plannedWorkoutId));
      activityId = pw?.aid ?? null;
    } else if (!plannedWorkoutId && activityId != null) {
      const kandidaten = await db
        .select({ id: tables.plannedWorkouts.id })
        .from(tables.plannedWorkouts)
        .where(eq(tables.plannedWorkouts.matchedActivityId, activityId));
      if (kandidaten.length > 0) {
        const belegt = await db
          .select({ pid: T.plannedWorkoutId })
          .from(T)
          .where(inArray(T.plannedWorkoutId, kandidaten.map((k) => k.id)));
        const frei = kandidaten.find((k) => !belegt.some((b) => b.pid === k.id));
        plannedWorkoutId = frei?.id ?? null;
      }
    }

    const [bestehend] = plannedWorkoutId
      ? await db.select().from(T).where(eq(T.plannedWorkoutId, plannedWorkoutId))
      : await db.select().from(T).where(and(eq(T.activityId, activityId!), isNull(T.plannedWorkoutId)));

    if (bestehend) {
      await db
        .update(T)
        .set({ antworten: antworten.data, typ: data.typ, activityId: activityId ?? bestehend.activityId, aktualisiertAm: new Date() })
        .where(eq(T.id, bestehend.id));
      return NextResponse.json({ ok: true, id: bestehend.id, aktualisiert: true });
    }

    const id = randomUUID();
    await db.insert(T).values({
      id,
      plannedWorkoutId,
      activityId,
      datum: data.datum,
      typ: data.typ,
      antworten: antworten.data,
    });
    return NextResponse.json({ ok: true, id, aktualisiert: false });
  } catch (e) {
    if (istMigrationsFehler(e)) return migrationAusstehend();
    throw e;
  }
}
