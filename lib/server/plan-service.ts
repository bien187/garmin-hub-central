import { and, desc, eq, gte, isNull, lte } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb, tables } from "@/lib/db";
import { ladeProfil } from "@/lib/profile";
import { ladeZonen } from "./zonen-service";
import { aktuellePhase, restwochen } from "@/lib/ep/phasen";
import {
  generiereWochenplan,
  Wochenplan,
  z2Lauf,
  type PlanEinheit,
} from "@/lib/engine/plan";
import { wendeTaperAn, type TaperEinheit } from "@/lib/engine/taper";
import { EP_PRUEFUNG } from "@/lib/ep/termine";
import { trainingsPaces } from "@/lib/engine/paces";
import { MuskelId } from "@/lib/engine/muscle";
import { trimpFuerEinheit } from "@/lib/engine/trimp";
import {
  berechneAnpassungen,
  type AnpassungsAktivitaet,
} from "@/lib/engine/plan-anpassung";
import { addTage, heuteIso, isoDatum, montagVon, tageDiff } from "@/lib/format";
import { ladeLaufModell } from "./ep-service";

/**
 * Standard, ob eine Einheit an Garmin geht — explizit über den Typ, NICHT
 * über Namens-Matching. Gym-/nicht-pushbare Einheiten werden ausgeschlossen.
 * Pro Einheit in der UI überschreibbar.
 */
export function standardSyncToGarmin(typ: string): boolean {
  return !["kraft", "klimmzuege", "gtg", "ruhe", "probe_ep", "liegestuetze"].includes(
    typ
  );
}
import { istKraft, istLauf } from "./compute";

/** Trainingsstart für den Wochenindex (Entlastungsrhythmus): fixer Anker */
const TRAININGS_START_MONTAG = "2026-07-13";

export async function generiereUndSpeichereWoche(
  wochenstart?: string
): Promise<Wochenplan> {
  const db = getDb();
  const heute = heuteIso();
  // Standard: aktuelle Woche; sonntags wird bereits die Folgewoche geplant
  const istSonntag = new Date(heute + "T12:00:00").getDay() === 0;
  const start = wochenstart ?? (istSonntag ? addTage(montagVon(heute), 7) : montagVon(heute));
  const montag = montagVon(start);

  const profil = await ladeProfil();
  const phase = aktuellePhase(montag, profil.epDatum);

  /* Vorwochen-Laufminuten aus Aktivitäten */
  const vorwocheVon = addTage(montag, -7);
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
    acts.filter((a) => istLauf(a.typ)).reduce((s, a) => s + a.dauerS / 60, 0)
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

  /* Letzte Benchmarks */
  const benchRows = await db
    .select()
    .from(tables.epBenchmarks)
    .orderBy(desc(tables.epBenchmarks.datum));
  const letzter = (d: string) => benchRows.find((b) => b.disziplin === d)?.wert;

  /* Readiness heute */
  const healthRows = await db
    .select({ readiness: tables.dailyHealth.trainingReadiness })
    .from(tables.dailyHealth)
    .where(eq(tables.dailyHealth.datum, heute));

  /* Paces aus Lauf-Modell */
  const modell = await ladeLaufModell();
  const paces = modell?.fuenfKmS ? trainingsPaces(modell.fuenfKmS) : null;

  /* Letztes Lastlauf-Gewicht aus geplanten Lastläufen */
  const lastlaeufe = await db
    .select()
    .from(tables.plannedWorkouts)
    .where(eq(tables.plannedWorkouts.typ, "lastlauf"))
    .orderBy(desc(tables.plannedWorkouts.datum))
    .limit(1);
  const kgMatch = lastlaeufe[0]?.titel.match(/(\d{1,2})\s*kg/i);
  const letztesLastKg = kgMatch ? parseInt(kgMatch[1], 10) : 4;

  // Laufzonen wie auf der Uhr: nur so trifft ein „Zone 2"-Plan auch die
  // Zone 2, die die FR 265 später in der Aktivität ausweist.
  const zonen = await ladeZonen("running");
  const plan = generiereWochenplan({
    wochenstart: montag,
    phaseNr: phase.nr,
    restwochen: restwochen(montag, profil.epDatum),
    wochenIndex: Math.max(0, Math.floor(tageDiff(TRAININGS_START_MONTAG, montag) / 7)),
    vorwocheLaufMin,
    tsb,
    acwr,
    muscleState,
    benchmarks: {
      klimmzuege: letzter("klimmzuege"),
      liegestuetze: letzter("liegestuetze"),
      rumpfSeitlichS: letzter("rumpf_seitlich"),
      rumpfDorsalS: letzter("rumpf_dorsal"),
    },
    readiness: healthRows[0]?.readiness ?? null,
    paces,
    zonen: { z2: zonen.z2, z4: zonen.z4, z5: zonen.z5 },
    letztesLastKg,
  });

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
  const bestehendeEp = bestehende.find((b) => b.typ === EP_PRUEFUNG.typ);

  /* Taper rückwärts vom fixen EP-Termin. Die bestehende EP-Einheit wird
     mitgegeben, damit ihre ID erhalten bleibt und sie nicht doppelt
     angelegt wird. */
  const basis: TaperEinheit[] = [
    ...plan.einheiten.filter((e) => e.typ !== EP_PRUEFUNG.typ),
    ...bestehendeEpAlsTaperEinheit(bestehende),
  ];
  const taper = wendeTaperAn(basis, EP_PRUEFUNG.datum, zonen);
  const angepassterPlan: Wochenplan = {
    ...plan,
    einheiten: taper.einheiten,
    hinweise: [...plan.hinweise, ...taper.hinweise],
  };

  /* Persistieren: bestehende, noch nicht absolvierte Einheiten der Woche
     ersetzen. Die EP ist fixiert und wird nie gelöscht. */
  for (const b of bestehende) {
    if (b.status === "geplant" && b.typ !== EP_PRUEFUNG.typ) {
      await db.delete(tables.plannedWorkouts).where(eq(tables.plannedWorkouts.id, b.id));
    }
  }
  for (const e of angepassterPlan.einheiten) {
    if (e.typ === EP_PRUEFUNG.typ && bestehendeEp) {
      await db
        .update(tables.plannedWorkouts)
        .set({
          datum: e.datum,
          phase: angepassterPlan.phaseNr,
          typ: e.typ,
          titel: e.titel,
          beschreibung: e.beschreibung,
          struktur: null,
          erwarteterTrimp: e.erwarteterTrimp ?? 0,
          syncToGarmin: false,
          anpassungsGrund: e.anpassungsGrund ?? null,
        })
        .where(eq(tables.plannedWorkouts.id, bestehendeEp.id));
      continue;
    }
    await db.insert(tables.plannedWorkouts).values({
      id: randomUUID(),
      datum: e.datum,
      phase: angepassterPlan.phaseNr,
      typ: e.typ,
      titel: e.titel,
      beschreibung: e.beschreibung,
      struktur: e.struktur ?? null,
      erwarteterTrimp: e.erwarteterTrimp ?? null,
      syncToGarmin: standardSyncToGarmin(e.typ),
      status: "geplant",
      anpassungsGrund: e.anpassungsGrund ?? null,
    });
  }

  /* Hinweise der Woche ablegen */
  await db
    .insert(tables.appSettings)
    .values({ key: `plan_hinweise_${montag}`, value: angepassterPlan.hinweise })
    .onConflictDoUpdate({
      target: tables.appSettings.key,
      set: { value: angepassterPlan.hinweise },
    });

  /* Frisch generierte Woche: alte Anpassungs-Protokolle gelten nicht mehr,
     ihre Einheiten-IDs existieren nicht einmal mehr. */
  await db
    .delete(tables.appSettings)
    .where(eq(tables.appSettings.key, anpassungsKey(montag)));

  return angepassterPlan;
}

function bestehendeEpAlsTaperEinheit(
  bestehende: (typeof tables.plannedWorkouts.$inferSelect)[]
): TaperEinheit[] {
  return bestehende
    .filter((b) => b.typ === EP_PRUEFUNG.typ)
    .map((b) => ({
      id: b.id,
      datum: b.datum,
      typ: EP_PRUEFUNG.typ,
      titel: b.titel,
      beschreibung: b.beschreibung ?? "",
    }));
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
  const ladeWoche = () =>
    db
      .select()
      .from(tables.plannedWorkouts)
      .where(
        and(
          gte(tables.plannedWorkouts.datum, montag),
          lte(tables.plannedWorkouts.datum, sonntag)
        )
      );

  let einheiten = await ladeWoche();
  if (einheiten.length === 0) return [];

  const profil = await ladeProfil();
  const zonen = await ladeZonen("running");
  const protokoll = await ladeAnpassungen(montag);
  const neueEintraege: ProtokollEintrag[] = [];
  const protokolliert = new Set(protokoll.map((p) => p.einheitId));

  /* ---- 1. Taper zuerst: Er ist die harte Vorgabe, alle weiteren
     Ermüdungs-Anpassungen dürfen nur noch zusätzlich abschwächen. ---- */
  const zukunft = einheiten.filter(
    (e) =>
      e.datum >= heute &&
      (e.status === "geplant" || e.status === "gepusht")
  );
  if (zukunft.length > 0) {
    const taperBasis: TaperEinheit[] = zukunft.map((e) => ({
      id: e.id,
      datum: e.datum,
      typ: e.typ as PlanEinheit["typ"],
      titel: e.titel,
      beschreibung: e.beschreibung ?? "",
      struktur: (e.struktur as PlanEinheit["struktur"]) ?? undefined,
      erwarteterTrimp: e.erwarteterTrimp ?? undefined,
      anpassungsGrund: e.anpassungsGrund ?? undefined,
    }));
    const taper = wendeTaperAn(taperBasis, EP_PRUEFUNG.datum, zonen);
    const original = new Map(einheiten.map((e) => [e.id, e]));

    for (const e of taper.einheiten) {
      const alt = e.id ? original.get(e.id) : undefined;
      const geaendert =
        !alt ||
        alt.typ !== e.typ ||
        alt.titel !== e.titel ||
        alt.beschreibung !== e.beschreibung ||
        alt.erwarteterTrimp !== (e.erwarteterTrimp ?? null) ||
        alt.anpassungsGrund !== (e.anpassungsGrund ?? null);

      if (!geaendert) continue;

      if (alt) {
        await db
          .update(tables.plannedWorkouts)
          .set({
            typ: e.typ,
            titel: e.titel,
            beschreibung: e.beschreibung,
            struktur: e.struktur ?? null,
            erwarteterTrimp: e.erwarteterTrimp ?? null,
            syncToGarmin: e.typ !== "ruhe" && standardSyncToGarmin(e.typ),
            anpassungsGrund: e.anpassungsGrund ?? null,
          })
          .where(eq(tables.plannedWorkouts.id, alt.id));

        if (!protokolliert.has(alt.id) && alt.status !== "absolviert") {
          neueEintraege.push({
            einheitId: alt.id,
            datum: e.datum,
            alterTitel: alt.titel,
            neuerTitel: e.titel,
            grund: e.anpassungsGrund ?? taper.hinweise[0] ?? "Taper",
            bereitsGepusht: alt.status === "gepusht",
            zeitpunkt: new Date().toISOString(),
          });
          protokolliert.add(alt.id);
        }
      } else {
        const id = randomUUID();
        const phase = aktuellePhase(heute, EP_PRUEFUNG.datum);
        await db.insert(tables.plannedWorkouts).values({
          id,
          datum: e.datum,
          phase: phase.nr,
          typ: e.typ,
          titel: e.titel,
          beschreibung: e.beschreibung,
          struktur: e.struktur ?? null,
          erwarteterTrimp: e.erwarteterTrimp ?? null,
          syncToGarmin: e.typ !== "ruhe" && standardSyncToGarmin(e.typ),
          status: "geplant",
          anpassungsGrund: e.anpassungsGrund ?? null,
        });
        neueEintraege.push({
          einheitId: id,
          datum: e.datum,
          alterTitel: "—",
          neuerTitel: e.titel,
          grund: e.anpassungsGrund ?? taper.hinweise[0] ?? "Taper",
          bereitsGepusht: false,
          zeitpunkt: new Date().toISOString(),
        });
      }
    }
  }

  /* Nach Taper-Änderungen frisch lesen, damit die Ermüdungslogik den
     tatsächlichen (nicht den ursprünglichen) Plan bewertet. */
  einheiten = await ladeWoche();

  /* ---- 2. Aktivitäten der letzten 10 Tage inkl. TRIMP und Zuordnung ---- */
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
    bereitsAngepasst: [...protokolliert],
  });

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
        anpassungsGrund: a.grund,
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
    protokolliert.add(a.einheitId);
  }

  if (neueEintraege.length === 0) return protokoll;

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
