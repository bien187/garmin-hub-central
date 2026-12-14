import { NextRequest, NextResponse } from "next/server";
import { rsZugang } from "@/lib/feature-route";
import { and, desc, eq, gte, inArray, lt, lte } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb, tables } from "@/lib/db";
import { istMigrationsFehler } from "@/lib/api";
import { hrZonen, ladeProfil } from "@/lib/profile";
import { addTage, heuteIso, montagVon } from "@/lib/format";
import { empfehle, Empfehlung, GARMIN_HINWEIS, GesundheitHeute, median } from "@/lib/engine/rs/empfehlung";
import { WorkoutStruktur } from "@/lib/garmin/workout-types";
import { ladeVertraeglichkeit } from "@/lib/server/rs-plan-service";
import { muskelStatusHeute } from "@/lib/server/muscle-service";

const BEIN_MUSKELN = ["quadrizeps", "hamstrings", "gesaess", "waden", "schienbeine", "adduktoren"];

interface VorschlagDto {
  id: string;
  status: string;
  art: string;
  ersatz: { typ: string; titel: string; beschreibung: string; dauerMin: number };
}

/**
 * GET /api/rs/empfehlung[?datum=] — Tagesempfehlung für die offenen Einheiten
 * des Tages. Abweichungen vom Plan werden als Vorschlag (Status `offen`)
 * gespeichert; ersetzt wird erst nach Bestätigung über
 * POST /api/rs/vorschlaege/[id]. Abgelehnte Vorschläge kommen am selben Tag
 * nicht wieder.
 */
export async function GET(req: NextRequest) {
  const kein = await rsZugang();
  if (kein) return kein;

  const heute = heuteIso();
  const param = req.nextUrl.searchParams.get("datum");
  const datum = param && /^\d{4}-\d{2}-\d{2}$/.test(param) ? param : heute;
  const db = getDb();

  let einheiten: (typeof tables.plannedWorkouts.$inferSelect)[];
  try {
    einheiten = await db
      .select()
      .from(tables.plannedWorkouts)
      .where(
        and(eq(tables.plannedWorkouts.datum, datum), inArray(tables.plannedWorkouts.status, ["geplant", "gepusht"]))
      );
  } catch (e) {
    if (istMigrationsFehler(e)) {
      return NextResponse.json({
        datum,
        istHeute: datum === heute,
        einheiten: [],
        signale: [],
        garminStufe: null,
        medizinischAbklaeren: false,
        beschwerdeHinweise: [],
        hinweis: GARMIN_HINWEIS,
        migration: true,
      });
    }
    throw e;
  }
  // Bereits gewählte Ersatz-Einheiten und Ruhetage werden nicht erneut beurteilt
  einheiten = einheiten.filter((e) => e.verschobenVon !== e.datum && e.typ !== "ruhe");

  const [profil, vertraeglichkeit, healthRows, basisRows, lastRows, muskelRows] = await Promise.all([
    ladeProfil(),
    ladeVertraeglichkeit(datum, montagVon(datum)),
    db.select().from(tables.dailyHealth).where(eq(tables.dailyHealth.datum, datum)),
    db
      .select({ ruhepuls: tables.dailyHealth.ruhepuls })
      .from(tables.dailyHealth)
      .where(and(gte(tables.dailyHealth.datum, addTage(datum, -7)), lt(tables.dailyHealth.datum, datum))),
    db
      .select({ acwr: tables.computedDaily.acwr, tsb: tables.computedDaily.tsb })
      .from(tables.computedDaily)
      .where(and(lte(tables.computedDaily.datum, datum), gte(tables.computedDaily.datum, addTage(datum, -2))))
      .orderBy(desc(tables.computedDaily.datum))
      .limit(1),
    db
      .select()
      .from(tables.muscleState)
      .where(and(eq(tables.muscleState.datum, datum), inArray(tables.muscleState.muskelId, BEIN_MUSKELN))),
  ]);

  const h = healthRows[0];
  const gesundheit: GesundheitHeute | null = h
    ? {
        trainingReadiness: h.trainingReadiness,
        bodyBatteryMax: h.bodyBatteryMax,
        hrvStatus: h.hrvStatus,
        schlafScore: h.schlafScore,
        ruhepuls: h.ruhepuls,
        ruhepulsBasis: median(
          basisRows.map((r) => r.ruhepuls).filter((x): x is number => x != null),
          4
        ),
      }
    : null;
  const last = { acwr: lastRows[0]?.acwr ?? null, tsb: lastRows[0]?.tsb ?? null };
  // Heute live (muscle_state fehlt „heute" bis zur ersten Neuberechnung des Tages)
  const beinWerte =
    datum === heute
      ? Object.entries(await muskelStatusHeute())
          .filter(([m]) => BEIN_MUSKELN.includes(m))
          .map(([, w]) => w ?? 0)
      : muskelRows.map((m) => m.restbelastungProzent);
  const beinRestbelastung = beinWerte.length ? Math.max(...beinWerte) : null;
  const z = hrZonen(profil);
  const zonen = { z1: z.z1, z2: z.z2, z3: z.z3 };

  const berechnet = einheiten.map((e) => ({
    e,
    emp: empfehle({
      einheit: {
        datum: e.datum,
        typ: e.typ,
        titel: e.titel,
        dauerMin: e.dauerMin,
        fest: e.fest,
        struktur: e.struktur as WorkoutStruktur | null,
      },
      gesundheit,
      last,
      vertraeglichkeit,
      beinRestbelastung,
      zonen,
    }),
  }));

  /* ---- Vorschläge speichern (nur Vorschlag — ersetzt wird nichts) ---- */
  let migration = false;
  const vorschlaege = new Map<string, VorschlagDto | null>();
  try {
    const vorhandene = einheiten.length
      ? await db
          .select()
          .from(tables.planVorschlaege)
          .where(
            and(
              eq(tables.planVorschlaege.datum, datum),
              inArray(
                tables.planVorschlaege.plannedWorkoutId,
                einheiten.map((e) => e.id)
              )
            )
          )
      : [];
    for (const { e, emp } of berechnet) {
      const alt = vorhandene.filter((v) => v.plannedWorkoutId === e.id);
      const offen = alt.find((v) => v.status === "offen");
      const abgelehnt = alt.find((v) => v.status === "abgelehnt");

      if (emp.art === "wie_geplant" || !emp.ersatz) {
        // Lage hat sich gebessert → offener Vorschlag entfällt
        if (offen) await db.delete(tables.planVorschlaege).where(eq(tables.planVorschlaege.id, offen.id));
        vorschlaege.set(e.id, null);
        continue;
      }
      const ersatzKurz = {
        typ: emp.ersatz.typ,
        titel: emp.ersatz.titel,
        beschreibung: emp.ersatz.beschreibung,
        dauerMin: emp.ersatz.dauerMin,
      };
      if (abgelehnt && !offen) {
        vorschlaege.set(e.id, { id: abgelehnt.id, status: "abgelehnt", art: emp.art, ersatz: ersatzKurz });
        continue;
      }
      if (offen) {
        if (offen.art !== emp.art || JSON.stringify(offen.begruendung) !== JSON.stringify(emp.gruende)) {
          await db
            .update(tables.planVorschlaege)
            .set({ art: emp.art, begruendung: emp.gruende, ersatz: emp.ersatz })
            .where(eq(tables.planVorschlaege.id, offen.id));
        }
        vorschlaege.set(e.id, { id: offen.id, status: "offen", art: emp.art, ersatz: ersatzKurz });
        continue;
      }
      const id = randomUUID();
      await db.insert(tables.planVorschlaege).values({
        id,
        datum,
        plannedWorkoutId: e.id,
        art: emp.art,
        begruendung: emp.gruende,
        ersatz: emp.ersatz,
      });
      vorschlaege.set(e.id, { id, status: "offen", art: emp.art, ersatz: ersatzKurz });
    }
  } catch (err) {
    if (!istMigrationsFehler(err)) throw err;
    migration = true;
  }

  const erste: Empfehlung | undefined = berechnet[0]?.emp;
  return NextResponse.json({
    datum,
    istHeute: datum === heute,
    einheiten: berechnet.map(({ e, emp }) => ({
      einheit: { id: e.id, titel: e.titel, typ: e.typ, dauerMin: e.dauerMin, fest: e.fest },
      art: emp.art,
      gruende: emp.gruende,
      ausschlag: emp.ausschlag,
      vorschlag: vorschlaege.get(e.id) ?? null,
    })),
    signale: erste?.signale ?? [],
    garminStufe: erste?.garminStufe ?? null,
    medizinischAbklaeren: vertraeglichkeit.medizinischAbklaeren,
    beschwerdeHinweise: vertraeglichkeit.stufe === "gruen" ? [] : vertraeglichkeit.hinweise,
    hinweis: GARMIN_HINWEIS,
    migration,
  });
}
