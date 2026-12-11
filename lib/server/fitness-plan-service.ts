import { and, desc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb, tables } from "@/lib/db";
import { planeVerfuegbarkeit, istSperrbar } from '@/lib/engine/verfuegbarkeit';
import { ladeProfil } from "@/lib/profile";
import { ladeZonen } from "./zonen-service";
import { trainingsblock } from "@/lib/engine/block";
import { generiereWochenplan, klimmzugMaxAusSaetzen, Wochenplan, z2Lauf } from "@/lib/engine/plan";
import { belegteTage, planeBestand } from "@/lib/engine/plan-bestand";
import { trainingsPaces } from "@/lib/engine/paces";
import { MuskelId } from "@/lib/engine/muscle";
import { trimpFuerEinheit } from "@/lib/engine/trimp";
import {
  berechneAnpassungen,
  type AnpassungsAktivitaet,
} from "@/lib/engine/plan-anpassung";
import { addTage, heuteIso, isoDatum, montagVon } from "@/lib/format";
import { ladeLaufModell } from "./lauf-modell-service";

import { istKraft, istLauf } from "./compute";
import { standardSyncToGarmin } from "./fitness-plan-sync";

export { standardSyncToGarmin } from "./fitness-plan-sync";

export async function generiereUndSpeichereWoche(
  wochenstart?: string,
  nichtVerfuegbar?: string[]
): Promise<Wochenplan> {
  return getDb().transaction(async (db) => {
    const heute = heuteIso();
    // Standard: aktuelle Woche; sonntags wird bereits die Folgewoche geplant
    const istSonntag = new Date(heute + "T12:00:00").getDay() === 0;
    const start = wochenstart ?? (istSonntag ? addTage(montagVon(heute), 7) : montagVon(heute));
    const montag = montagVon(start);

    await db.execute(sql`select pg_advisory_xact_lock(hashtext(${montag}))`);
    const key = 'plan_verfuegbarkeit_' + montag;
    const [settings] = await db.select().from(tables.appSettings).where(eq(tables.appSettings.key, key));
    // Sperren lassen sich nur die Lauftage (Di/Mi); alles andere ist fix
    const gesperrt = (nichtVerfuegbar ?? (settings?.value as string[] | undefined) ?? []).filter(istSperrbar);
    const block = trainingsblock(montag);

    /* Vorwochen-Laufminuten aus Aktivitäten (Mo–Fr): Die geplanten Läufe
       steigern sich an ihrem eigenen Umfang. Freiwillige Wochenend-Läufe
       zählen nicht als Basis — sie fliessen über ACWR/TSB in die Steuerung. */
    const vorwocheVon = addTage(montag, -7);
    const vorwocheBis = addTage(montag, -3); // Freitag der Vorwoche
    const acts = await db
      .select({
        typ: tables.activities.typ,
        startZeit: tables.activities.startZeit,
        dauerS: tables.activities.dauerS,
      })
      .from(tables.activities)
      .where(
        and(
          gte(tables.activities.startZeit, new Date(vorwocheVon + "T00:00:00")),
          lte(tables.activities.startZeit, new Date(montag + "T00:00:00")),
          isNull(tables.activities.deletedAt)
        )
      );
    const vorwocheLaufMin = Math.round(
      acts
        .filter((a) => istLauf(a.typ) && isoDatum(new Date(a.startZeit)) <= vorwocheBis)
        .reduce((s, a) => s + a.dauerS / 60, 0)
    );

    /* TSB/ACWR von heute */
    const fitnessRows = await db
      .select()
      .from(tables.computedDaily)
      .orderBy(desc(tables.computedDaily.datum))
      .limit(1);
    const tsb = fitnessRows[0]?.tsb ?? null;
    const acwr = fitnessRows[0]?.acwr ?? null;

    /* Muskelzustand heute */
    const muskelRows = await db
      .select()
      .from(tables.muscleState)
      .where(eq(tables.muscleState.datum, heute));
    const muscleState: Partial<Record<MuskelId, number>> = {};
    for (const r of muskelRows) {
      muscleState[r.muskelId as MuskelId] = r.restbelastungProzent;
    }

    /* Klimmzug-Kennwert aus den Garmin-Kraftsätzen der letzten 8 Wochen */
    const kraftActs = await db
      .select({ id: tables.activities.id })
      .from(tables.activities)
      .where(
        and(
          gte(tables.activities.startZeit, new Date(addTage(heute, -56) + "T00:00:00")),
          isNull(tables.activities.deletedAt)
        )
      );
    const saetze = kraftActs.length
      ? await db
          .select({
            uebungName: tables.strengthSets.uebungName,
            wdh: tables.strengthSets.wdh,
            gewichtKg: tables.strengthSets.gewichtKg,
          })
          .from(tables.strengthSets)
          .where(inArray(tables.strengthSets.activityId, kraftActs.map((a) => a.id)))
      : [];

    /* Readiness heute */
    const healthRows = await db
      .select({ readiness: tables.dailyHealth.trainingReadiness })
      .from(tables.dailyHealth)
      .where(eq(tables.dailyHealth.datum, heute));

    /* Paces aus Lauf-Modell */
    const modell = await ladeLaufModell();
    const paces = modell?.fuenfKmS ? trainingsPaces(modell.fuenfKmS) : null;

    // Laufzonen wie auf der Uhr: nur so trifft ein „Zone 2"-Plan auch die
    // Zone 2, die die FR 265 später in der Aktivität ausweist.
    const zonen = await ladeZonen("running");
    let plan = generiereWochenplan({
      wochenstart: montag,
      blockWoche: block.woche,
      intervallForm: block.intervall,
      vorwocheLaufMin,
      tsb,
      acwr,
      muscleState,
      klimmzugMax: klimmzugMaxAusSaetzen(saetze),
      readiness: healthRows[0]?.readiness ?? null,
      paces,
      zonen: { z2: zonen.z2, z4: zonen.z4, z5: zonen.z5 },
    });

    /* Persistieren: bestehende, noch nicht absolvierte Einheiten der Woche ersetzen */
    const wochenende = addTage(montag, 6);
    const bestehende = await db
      .select()
      .from(tables.plannedWorkouts)
      .where(
        and(
          gte(tables.plannedWorkouts.datum, montag),
          lte(tables.plannedWorkouts.datum, wochenende)
        )
      );
    // Erledigte, verpasste und bereits übertragene Tage bleiben erhalten.
    const belegt = belegteTage(bestehende);
    if (nichtVerfuegbar && bestehende.some(b => gesperrt.includes(b.datum) && b.datum >= heute && (b.status === 'gepusht' || b.garminWorkoutId != null) && b.status !== 'absolviert')) {
      throw new Error('Bitte die Einheiten dieses Tages zuerst mit «Von der Uhr entfernen» zurückholen, danach den Tag sperren.');
    }
    const festeHarteTage = bestehende.filter(b => belegt.includes(b.datum) && ['intervalle', 'huegel_intervalle'].includes(b.typ)).map(b => b.datum);
    const harteTageAb = addTage(montag, Math.max(muscleState.quadrizeps ?? 0, muscleState.waden ?? 0) >= 60 ? 2 : 1);
    plan = planeVerfuegbarkeit(plan, gesperrt, heute, belegt, festeHarteTage, harteTageAb);
    const bestand = planeBestand({
      bestehende: bestehende.map((b) => ({
        id: b.id,
        datum: b.datum,
        typ: b.typ,
        titel: b.titel,
        status: b.status,
        garminWorkoutId: b.garminWorkoutId,
        beschreibung: b.beschreibung,
      })),
      neu: plan.einheiten,
      heute,
      gesperrt,
      belegt,
    });
    plan = { ...plan, einheiten: bestand.einfuegen };
    for (const id of bestand.loeschen) {
      await db.delete(tables.plannedWorkouts).where(eq(tables.plannedWorkouts.id, id));
    }
    await db.insert(tables.appSettings).values({key, value:gesperrt})
      .onConflictDoUpdate({target:tables.appSettings.key, set:{value:gesperrt}});
    for (const e of plan.einheiten) {
      await db.insert(tables.plannedWorkouts).values({
        id: randomUUID(),
        datum: e.datum,
        phase: plan.phaseNr,
        typ: e.typ,
        titel: e.titel,
        beschreibung: e.beschreibung,
        struktur: e.struktur ?? null,
        erwarteterTrimp: e.erwarteterTrimp ?? null,
        syncToGarmin: standardSyncToGarmin(e.typ),
        status: "geplant",
      });
    }

    /* Hinweise der Woche ablegen */
    await db
      .insert(tables.appSettings)
      .values({ key: `plan_hinweise_${montag}`, value: plan.hinweise })
      .onConflictDoUpdate({
        target: tables.appSettings.key,
        set: { value: plan.hinweise },
      });

    /* Frisch generierte Woche: alte Anpassungs-Protokolle gelten nicht mehr,
       ihre Einheiten-IDs existieren nicht einmal mehr. */
    await db
      .delete(tables.appSettings)
      .where(eq(tables.appSettings.key, anpassungsKey(montag)));

    return plan;
  });
}

/* ------------------------------------------------------------------ */
/* Laufende Anpassung nach jedem Sync                                  */
/* ------------------------------------------------------------------ */

const anpassungsKey = (montag: string) => `plan_anpassungen_${montag}`;

/** Ein protokollierter Eingriff, wie ihn die Plan-Seite anzeigt */
export interface ProtokollEintrag {
  einheitId: string;
  datum: string;
  alterTitel: string;
  neuerTitel: string;
  grund: string;
  bereitsGepusht: boolean;
  zeitpunkt: string;
}

export async function ladeAnpassungen(montag: string): Promise<ProtokollEintrag[]> {
  try {
    const db = getDb();
    const rows = await db
      .select()
      .from(tables.appSettings)
      .where(eq(tables.appSettings.key, anpassungsKey(montag)));
    return (rows[0]?.value as ProtokollEintrag[] | undefined) ?? [];
  } catch {
    return [];
  }
}

/**
 * Geht die laufende Woche durch und passt noch offene Einheiten an die
 * tatsächliche Belastung an. Läuft nach jedem Sync (aus `recomputeAll`).
 *
 * Bereits an die Uhr gesendete Einheiten werden hier zwar lokal angepasst,
 * aber bewusst NICHT stillschweigend bei Garmin überschrieben — sonst
 * stimmt das, was auf der Uhr liegt, nicht mehr mit dem überein, was die
 * App zeigt. Stattdessen wird das im Protokoll vermerkt, damit man sie
 * bewusst neu senden kann.
 */
export async function passePlanAn(): Promise<ProtokollEintrag[]> {
  const db = getDb();
  const heute = heuteIso();
  const montag = montagVon(heute);
  const sonntag = addTage(montag, 6);

  const einheiten = await db
    .select()
    .from(tables.plannedWorkouts)
    .where(
      and(
        gte(tables.plannedWorkouts.datum, montag),
        lte(tables.plannedWorkouts.datum, sonntag)
      )
    );
  if (einheiten.length === 0) return [];

  const profil = await ladeProfil();

  /* Aktivitäten der letzten 10 Tage inkl. TRIMP und Zuordnung zum Plan */
  const seit = new Date(addTage(heute, -10) + "T00:00:00");
  const acts = await db
    .select({
      id: tables.activities.id,
      typ: tables.activities.typ,
      startZeit: tables.activities.startZeit,
      dauerS: tables.activities.dauerS,
      avgHr: tables.activities.avgHr,
    })
    .from(tables.activities)
    .where(and(gte(tables.activities.startZeit, seit), isNull(tables.activities.deletedAt)));

  const zugeordnet = new Set(
    einheiten.map((e) => e.matchedActivityId).filter((id): id is number => id != null)
  );

  const aktivitaeten: AnpassungsAktivitaet[] = acts.map((a) => ({
    id: a.id,
    datum: isoDatum(new Date(a.startZeit)),
    istLauf: istLauf(a.typ),
    istKraft: istKraft(a.typ),
    trimp: trimpFuerEinheit({
      dauerS: a.dauerS,
      avgHr: a.avgHr,
      istKraft: istKraft(a.typ),
      hrRuhe: profil.ruhepuls,
      hrMax: profil.hfMax,
    }),
    eingeplant: zugeordnet.has(a.id),
  }));

  const [letzterTag] = await db
    .select()
    .from(tables.computedDaily)
    .orderBy(desc(tables.computedDaily.datum))
    .limit(1);

  const muskelRows = await db
    .select()
    .from(tables.muscleState)
    .where(eq(tables.muscleState.datum, heute));
  const muskeln: Partial<Record<MuskelId, number>> = {};
  for (const r of muskelRows) muskeln[r.muskelId as MuskelId] = r.restbelastungProzent;

  const protokoll = await ladeAnpassungen(montag);

  const anpassungen = berechneAnpassungen({
    heute,
    einheiten: einheiten.map((e) => ({
      id: e.id,
      datum: e.datum,
      typ: e.typ,
      titel: e.titel,
      status: e.status,
      erwarteterTrimp: e.erwarteterTrimp,
    })),
    aktivitaeten,
    tsb: letzterTag?.tsb ?? null,
    acwr: letzterTag?.acwr ?? null,
    muskeln,
    bereitsAngepasst: protokoll.map((p) => p.einheitId),
  });

  if (anpassungen.length === 0) return protokoll;

  const zonen = await ladeZonen("running");
  const neueEintraege: ProtokollEintrag[] = [];

  for (const a of anpassungen) {
    const minuten = parseInt(a.neuerTitel.match(/(\d{2,3})\s*Min/i)?.[1] ?? "40", 10);
    const struktur =
      a.neuerTyp === "lauf_z2"
        ? z2Lauf(minuten, { z2: zonen.z2, z4: zonen.z4, z5: zonen.z5 }, a.neuerTitel)
        : null;
    await db
      .update(tables.plannedWorkouts)
      .set({
        typ: a.neuerTyp,
        titel: a.neuerTitel,
        beschreibung: a.neueBeschreibung,
        struktur,
        erwarteterTrimp: a.neuerTyp === "ruhe" ? 0 : Math.round(minuten * 1.1),
        syncToGarmin: a.neuerTyp !== "ruhe",
      })
      .where(eq(tables.plannedWorkouts.id, a.einheitId));

    neueEintraege.push({
      einheitId: a.einheitId,
      datum: a.datum,
      alterTitel: a.alterTitel,
      neuerTitel: a.neuerTitel,
      grund: a.grund,
      bereitsGepusht: a.bereitsGepusht,
      zeitpunkt: new Date().toISOString(),
    });
  }

  const gesamt = [...protokoll, ...neueEintraege].slice(-6);
  await db
    .insert(tables.appSettings)
    .values({ key: anpassungsKey(montag), value: gesamt })
    .onConflictDoUpdate({
      target: tables.appSettings.key,
      set: { value: gesamt },
    });

  return gesamt;
}
