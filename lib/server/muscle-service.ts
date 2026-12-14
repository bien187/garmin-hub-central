import { and, eq, gte, inArray, isNotNull, isNull } from "drizzle-orm";
import { getDb, tables } from "@/lib/db";
import { ladeProfil } from "@/lib/profile";
import { trimpFuerEinheit } from "@/lib/engine/trimp";
import {
  belastbarInStunden,
  kraftSatzAusZeile,
  restErschoepfung,
  type LastEreignis,
  type Lasten,
  type MuskelId,
  type MuskelQuelle,
  type PlanUebung,
} from "@/lib/engine/muscle";
import { muskelLastenAktivitaet } from "@/lib/engine/muskel-aktivitaet";
import { MUSKEL_KALIBRIERUNG } from "@/lib/engine/muskel-athlet";
import { istKraft } from "@/lib/engine/sport";
import { BODYWEIGHT, RS_PLAN, ZIELPLAN } from "@/lib/engine/variante";
import { planUebungenBodyweight } from "@/lib/engine/bodyweight";
import { planUebungenRs } from "@/lib/engine/rs/muskelkarte";
import type { WorkoutStruktur } from "@/lib/garmin/workout-types";

export interface MuskelBeitrag {
  activityId: number;
  name: string | null;
  typ: string;
  startZeit: Date;
  /** Ende der Einheit (ms) — ab hier zählt die Erholung */
  zeitpunktMs: number;
  lasten: Lasten;
  quelle: MuskelQuelle;
}

/**
 * Muskel-Lastereignisse der letzten `tage` Tage — EINE Quelle für die
 * Neuberechnung (muscle_state), den Muskelstatus „jetzt" und die Pläne.
 * Regeln je Aktivität: lib/engine/muskel-aktivitaet.ts.
 */
export async function ladeMuskelBeitraege(tage = 14): Promise<MuskelBeitrag[]> {
  const seit = new Date(Date.now() - tage * 86_400_000);
  const acts = await getDb()
    .select(AKTIVITAET_SPALTEN)
    .from(tables.activities)
    .where(and(gte(tables.activities.startZeit, seit), isNull(tables.activities.deletedAt)));
  return beitraegeFuer(acts);
}

/** Muskel-Last einer einzelnen Aktivität (Detailseite) — gleiche Regel wie die Karte */
export async function muskelLastenDerAktivitaet(id: number): Promise<{ lasten: Lasten; quelle: MuskelQuelle } | null> {
  const acts = await getDb().select(AKTIVITAET_SPALTEN).from(tables.activities).where(eq(tables.activities.id, id));
  const b = (await beitraegeFuer(acts, true))[0];
  return b ? { lasten: b.lasten, quelle: b.quelle } : null;
}

const AKTIVITAET_SPALTEN = {
  id: tables.activities.id,
  typ: tables.activities.typ,
  name: tables.activities.name,
  startZeit: tables.activities.startZeit,
  dauerS: tables.activities.dauerS,
  distanzM: tables.activities.distanzM,
  hmAuf: tables.activities.hmAuf,
  hmAb: tables.activities.hmAb,
  avgHr: tables.activities.avgHr,
  manualMuscleTemplate: tables.activities.manualMuscleTemplate,
};

type AktivitaetZeile = {
  id: number;
  typ: string;
  name: string | null;
  startZeit: Date;
  dauerS: number;
  distanzM: number | null;
  hmAuf: number | null;
  hmAb: number | null;
  avgHr: number | null;
  manualMuscleTemplate: string | null;
};

async function beitraegeFuer(acts: AktivitaetZeile[], einzeln = false): Promise<MuskelBeitrag[]> {
  if (acts.length === 0) return [];
  const db = getDb();
  const profil = await ladeProfil();

  const kraftIds = acts.filter((a) => istKraft(a.typ)).map((a) => a.id);
  const saetze = kraftIds.length
    ? await db.select().from(tables.strengthSets).where(inArray(tables.strengthSets.activityId, kraftIds))
    : [];
  const saetzeProAktivitaet = new Map<number, typeof saetze>();
  for (const s of saetze) {
    const liste = saetzeProAktivitaet.get(s.activityId) ?? [];
    liste.push(s);
    saetzeProAktivitaet.set(s.activityId, liste);
  }

  const planProAktivitaet = ZIELPLAN ? await ladePlanUebungen(acts.map((a) => a.id)) : new Map<number, PlanUebung[]>();

  const beitraege: MuskelBeitrag[] = [];
  for (const a of acts) {
    const eigene = saetzeProAktivitaet.get(a.id) ?? [];
    // TRIMP wie in der Neuberechnung (Kraft: Volumen als Schätzer, wenn der Puls nichts taugt)
    const volumenKg = istKraft(a.typ)
      ? eigene.reduce((v, s) => v + (s.saetze || 1) * (s.wdh ?? 8) * (s.gewichtKg ?? profil.gewichtKg * 0.55), 0)
      : undefined;
    const trimp = trimpFuerEinheit({
      dauerS: a.dauerS,
      avgHr: a.avgHr,
      istKraft: istKraft(a.typ),
      volumenKg,
      hrRuhe: profil.ruhepuls,
      hrMax: profil.hfMax,
    });
    const { lasten, quelle } = muskelLastenAktivitaet(
      {
        typ: a.typ,
        name: a.name,
        distanzM: a.distanzM,
        hmAuf: a.hmAuf,
        hmAb: a.hmAb,
        manualMuscleTemplate: a.manualMuscleTemplate,
        trimp,
        saetze: eigene.map(kraftSatzAusZeile),
        plan: planProAktivitaet.get(a.id) ?? null,
      },
      { koerpergewichtKg: profil.gewichtKg, kal: MUSKEL_KALIBRIERUNG }
    );
    if (Object.keys(lasten).length > 0 || einzeln) {
      beitraege.push({
        activityId: a.id,
        name: a.name,
        typ: a.typ,
        startZeit: a.startZeit,
        zeitpunktMs: new Date(a.startZeit).getTime() + a.dauerS * 1000,
        lasten,
        quelle,
      });
    }
  }
  return beitraege;
}

/**
 * Zielplan: Übungen der geplanten Einheiten, denen die Aktivitäten
 * zugeordnet sind. Mehrere Einheiten an einer Aktivität (Montag:
 * Oberkörper + Beinmodul) zählen zusammen.
 */
async function ladePlanUebungen(aktivitaetIds: number[]): Promise<Map<number, PlanUebung[]>> {
  const ergebnis = new Map<number, PlanUebung[]>();
  if (aktivitaetIds.length === 0) return ergebnis;
  const zugeordnet = await getDb()
    .select({ aktivitaet: tables.plannedWorkouts.matchedActivityId, struktur: tables.plannedWorkouts.struktur })
    .from(tables.plannedWorkouts)
    .where(
      and(isNotNull(tables.plannedWorkouts.matchedActivityId), inArray(tables.plannedWorkouts.matchedActivityId, aktivitaetIds))
    );
  for (const z of zugeordnet) {
    const st = z.struktur as WorkoutStruktur | null;
    if (z.aktivitaet == null || !st?.uebungen?.length) continue;
    let uebungen: PlanUebung[] = [];
    if (RS_PLAN) uebungen = planUebungenRs(st);
    // Bodyweight (Jere): nur Kraft-Einheiten aus der eigenen Übungsbibliothek
    else if (BODYWEIGHT && st.sport === "kraft") uebungen = planUebungenBodyweight(st);
    if (uebungen.length === 0) continue;
    ergebnis.set(z.aktivitaet, [...(ergebnis.get(z.aktivitaet) ?? []), ...uebungen]);
  }
  return ergebnis;
}

/** Als Erholungs-Ereignisse */
export function alsEreignisse(beitraege: MuskelBeitrag[]): LastEreignis[] {
  return beitraege.map((b) => ({ zeitpunktMs: b.zeitpunktMs, lasten: b.lasten }));
}

/**
 * Muskelstatus JETZT, live aus den Einheiten der letzten 14 Tage — nicht aus
 * muscle_state: Dort fehlt „heute" bis zur ersten Neuberechnung des Tages
 * (am Morgen war die Karte dann ganz grün), und der Abbau seit der letzten
 * Neuberechnung fehlte.
 */
export async function muskelStatusJetzt(jetztMs = Date.now()): Promise<{
  rest: Record<MuskelId, number>;
  belastbarInH: Record<MuskelId, number>;
  beitraege: MuskelBeitrag[];
}> {
  const beitraege = await ladeMuskelBeitraege(14);
  const ereignisse = alsEreignisse(beitraege).filter((e) => e.zeitpunktMs <= jetztMs);
  return {
    rest: restErschoepfung(ereignisse, jetztMs, MUSKEL_KALIBRIERUNG),
    belastbarInH: belastbarInStunden(ereignisse, jetztMs, MUSKEL_KALIBRIERUNG),
    beitraege,
  };
}

/** Muskelstatus jetzt für die Pläne (live, wie die Körper-Seite) */
export async function muskelStatusHeute(): Promise<Partial<Record<MuskelId, number>>> {
  return (await muskelStatusJetzt()).rest;
}
