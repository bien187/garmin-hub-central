/**
 * Wochenplanung der rs-gym-Familie — Joëls RS-Trainingssystem
 * (features.rsTrainingssystem). Übernommen aus bien187/garmin-hub-joel
 * (lib/server/plan-service.ts, Stand 2b0cf79), inhaltlich unverändert.
 * Angepasst an die gemeinsame Codebasis:
 *  - Gym-Tage aus der Athletenkonfiguration (training.trainingstage.feste),
 *    Wochenbudget aus dem Profil (wochenBudgetH × 60)
 *  - Pace bei Referenzpuls aus der Aerobic-Performance-Analyse
 *    (lib/server/aerob-service.ts) statt der früheren Tabelle activity_metrics
 *  - Phase (1–5) wird in planned_workouts.phase mitgespeichert
 * Einstieg über ./plan-service.ts bzw. die Routen unter /api/rs/.
 */
import { and, desc, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb, tables } from "@/lib/db";
import { ladeProfil, hrZonen } from "@/lib/profile";
import { generiereWochenplan, PlanEinheit, Wochenplan, WochentagIndex } from "@/lib/engine/generatoren/rs-gym";
import { phaseFuer } from "@/lib/engine/rs/phasen";
import { pruefeVertraeglichkeit, Vertraeglichkeit } from "@/lib/engine/rs/vertraeglichkeit";
import { schmerzMaxAusAntworten } from "@/lib/engine/rs/tagebuch";
import { MuskelId } from "@/lib/engine/muscle";
import { istGehen, istLauf } from "@/lib/engine/sport";
import { addTage, formatDatum, heuteIso, montagVon } from "@/lib/format";
import { athlet } from "@/config/athlet";
import { ladeAerobeLeistung } from "./aerob-service";
import { standardSyncToGarmin } from "./zielplan-sync";

const LAUF_PLAN_TYPEN = ["lauf_z2", "run_walk", "langer_lauf", "intervalle"];
const GEH_PLAN_TYPEN = ["wandern", "marsch"];

/**
 * Verträglichkeit aus Beschwerden + Tagebuch + Vorwoche. Fehlen die Tabellen
 * noch (Migration offen), gilt grün mit Hinweis — der Plan bleibt nutzbar.
 */
export async function ladeVertraeglichkeit(heute: string, montag: string): Promise<Vertraeglichkeit> {
  const db = getDb();
  const vor14 = new Date(addTage(heute, -14) + "T00:00:00");
  try {
    const [beschw, tagebuch, vorwochePlan] = await Promise.all([
      db.select().from(tables.beschwerden).where(gte(tables.beschwerden.zeitpunkt, vor14)),
      db.select().from(tables.trainingsTagebuch).where(gte(tables.trainingsTagebuch.datum, addTage(heute, -14))),
      db
        .select({ typ: tables.plannedWorkouts.typ, status: tables.plannedWorkouts.status })
        .from(tables.plannedWorkouts)
        .where(
          and(
            gte(tables.plannedWorkouts.datum, addTage(montag, -7)),
            lte(tables.plannedWorkouts.datum, addTage(montag, -1)),
            inArray(tables.plannedWorkouts.typ, [...LAUF_PLAN_TYPEN, ...GEH_PLAN_TYPEN])
          )
        ),
    ]);
    const relevante = vorwochePlan.filter((p) => p.status !== "ersetzt");
    return pruefeVertraeglichkeit({
      heute,
      beschwerden: beschw.map((b) => ({
        zeitpunkt: b.zeitpunkt.toISOString(),
        intensitaet: b.intensitaet,
        lokalisation: b.lokalisation,
        warnsignale: b.warnsignale ?? [],
        trainingAuswirkung: b.trainingAuswirkung,
      })),
      tagebuch: tagebuch.map((t) => ({
        datum: t.datum,
        schmerzMax: schmerzMaxAusAntworten(t.antworten as Record<string, unknown>),
      })),
      vorwoche: {
        geplant: relevante.length,
        absolviert: relevante.filter((p) => p.status === "absolviert").length,
      },
    });
  } catch {
    return {
      stufe: "gruen",
      steigernErlaubt: true,
      laufenErlaubt: true,
      medizinischAbklaeren: false,
      hinweise: ["Beschwerde- und Tagebuchdaten noch nicht verfügbar (Migration ausstehend) — Plan ohne Verträglichkeitsprüfung."],
      maxIntensitaet7: 0,
    };
  }
}

/**
 * Median der gemessenen Pace bei Referenzpuls über die letzten 42 Tage —
 * aus der Aerobic-Performance-Analyse (normierte Pace je Lauf). Keine Daten
 * oder weniger als zwei Läufe → null (dann nur Herzfrequenz-Steuerung).
 */
async function ladePaceRef(heute: string): Promise<number | null> {
  let werte: number[];
  try {
    const leistung = await ladeAerobeLeistung(heute);
    const ab = addTage(heute, -42);
    werte = (leistung?.hauptreihe.punkte ?? [])
      .filter((p) => p.datum >= ab)
      .map((p) => p.paceSKm)
      .filter((p) => Number.isFinite(p) && p > 180 && p < 1200)
      .sort((a, b) => a - b);
  } catch {
    return null;
  }
  if (werte.length < 2) return null;
  return werte[Math.floor(werte.length / 2)];
}

export async function generiereUndSpeichereWoche(wochenstart?: string): Promise<Wochenplan> {
  const db = getDb();
  const heute = heuteIso();
  // Standard: aktuelle Woche; sonntags wird bereits die Folgewoche geplant
  const istSonntag = new Date(heute + "T12:00:00").getDay() === 0;
  const start = wochenstart ?? (istSonntag ? addTage(montagVon(heute), 7) : montagVon(heute));
  const montag = montagVon(start);

  const profil = await ladeProfil();

  /* Vorwoche: Lauf- und Geh-Minuten aus Aktivitäten */
  const vorwocheVon = addTage(montag, -7);
  const acts = await db
    .select({
      typ: tables.activities.typ,
      name: tables.activities.name,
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
  const vorwocheLaufMin = Math.round(acts.filter((a) => istLauf(a.typ)).reduce((s, a) => s + a.dauerS / 60, 0));
  const vorwocheGehMin = Math.round(acts.filter((a) => istGehen(a.typ)).reduce((s, a) => s + a.dauerS / 60, 0));

  /* Rucksack der Vorwoche: aus der absolvierten Wander-Einheit */
  const vorwochePlan = await db
    .select()
    .from(tables.plannedWorkouts)
    .where(
      and(
        gte(tables.plannedWorkouts.datum, addTage(montag, -28)),
        lte(tables.plannedWorkouts.datum, addTage(montag, -1))
      )
    );
  const letzteWanderung = vorwochePlan
    .filter((p) => GEH_PLAN_TYPEN.includes(p.typ) && p.status === "absolviert" && p.datum >= vorwocheVon)
    .sort((a, b) => b.datum.localeCompare(a.datum))[0];
  const vorwocheRucksackKg = Number((letzteWanderung?.titel ?? "").match(/(\d+)\s*kg/)?.[1] ?? 0);

  /* Wie viele Wochen in Folge wurde der Lauf absolviert (bis Vorwoche)? */
  let laufVertragenWochen = 0;
  for (let w = 1; w <= 4; w++) {
    const von = addTage(montag, -7 * w);
    const bis = addTage(von, 6);
    const laeufe = vorwochePlan.filter((p) => LAUF_PLAN_TYPEN.includes(p.typ) && p.datum >= von && p.datum <= bis);
    if (laeufe.length > 0 && laeufe.every((p) => p.status === "absolviert")) laufVertragenWochen++;
    else break;
  }

  /* TSB/ACWR von heute */
  const fitnessRows = await db.select().from(tables.computedDaily).orderBy(desc(tables.computedDaily.datum)).limit(1);
  const tsb = fitnessRows[0]?.tsb ?? null;
  const acwr = fitnessRows[0]?.acwr ?? null;

  /* Muskelzustand heute */
  const muskelRows = await db.select().from(tables.muscleState).where(eq(tables.muscleState.datum, heute));
  const muscleState: Partial<Record<MuskelId, number>> = {};
  for (const r of muskelRows) muscleState[r.muskelId as MuskelId] = r.restbelastungProzent;

  /* Readiness heute */
  const healthRows = await db
    .select({ readiness: tables.dailyHealth.trainingReadiness })
    .from(tables.dailyHealth)
    .where(eq(tables.dailyHealth.datum, heute));

  const [vertraeglichkeit, paceRefSKm] = await Promise.all([ladeVertraeglichkeit(heute, montag), ladePaceRef(heute)]);

  const zonen = hrZonen(profil);
  const gymTage = [...athlet.training.trainingstage.feste].sort((a, b) => a - b) as WochentagIndex[];
  // Verträglichkeit mit laufVertragenWochen anreichern: nur Wochen ohne Beschwerden zählen
  const laufVertragen = vertraeglichkeit.stufe === "gruen" ? laufVertragenWochen : 0;

  const plan = generiereWochenplan({
    wochenstart: montag,
    vorwocheLaufMin,
    vorwocheGehMin,
    vorwocheRucksackKg,
    laufVertragenWochen: laufVertragen,
    tsb,
    acwr,
    muscleState,
    readiness: healthRows[0]?.readiness ?? null,
    zonen: { z1: zonen.z1, z2: zonen.z2, z3: zonen.z3 },
    paceRefSKm,
    vertraeglichkeit,
    gymTage,
    wochenBudgetMin: Math.round(profil.wochenBudgetH * 60),
  });

  /* Persistieren: noch nicht absolvierte Einheiten der Woche ersetzen.
     Absolvierte, gepushte, ersetzte und manuell verschobene bleiben. */
  const wochenende = addTage(montag, 6);
  const bestehende = await db
    .select()
    .from(tables.plannedWorkouts)
    .where(and(gte(tables.plannedWorkouts.datum, montag), lte(tables.plannedWorkouts.datum, wochenende)));
  const behalten = new Set<string>(); // Typ+Titel-Schlüssel verschobener/abgeschlossener Einheiten
  for (const b of bestehende) {
    if (b.status === "geplant" && !b.verschobenVon) {
      await db.delete(tables.plannedWorkouts).where(eq(tables.plannedWorkouts.id, b.id));
    } else {
      behalten.add(`${b.typ}|${b.titel}`);
    }
  }
  for (const e of plan.einheiten) {
    if (behalten.has(`${e.typ}|${e.titel}`)) continue;
    await db.insert(tables.plannedWorkouts).values({
      id: randomUUID(),
      datum: e.datum,
      phase: plan.phase.nr,
      typ: e.typ,
      titel: e.titel,
      beschreibung: e.beschreibung,
      struktur: e.struktur ?? null,
      erwarteterTrimp: e.erwarteterTrimp ?? null,
      dauerMin: e.dauerMin,
      syncToGarmin: standardSyncToGarmin(e.typ),
      status: "geplant",
      fest: e.fest ?? false,
    });
  }

  /* Hinweise der Woche ablegen */
  await db
    .insert(tables.appSettings)
    .values({ key: `plan_hinweise_${montag}`, value: plan.hinweise })
    .onConflictDoUpdate({ target: tables.appSettings.key, set: { value: plan.hinweise } });

  return plan;
}

/** Datum einer Einheit manuell verschieben; warnt bei Bein-/Kraftkollision am Folgetag */
export async function verschiebeEinheit(id: string, neuesDatum: string): Promise<{ ok: true; warnung: string | null }> {
  const db = getDb();
  const [e] = await db.select().from(tables.plannedWorkouts).where(eq(tables.plannedWorkouts.id, id));
  if (!e) throw new Error("Einheit nicht gefunden");
  const nachbarn = await db
    .select({ typ: tables.plannedWorkouts.typ, datum: tables.plannedWorkouts.datum, titel: tables.plannedWorkouts.titel })
    .from(tables.plannedWorkouts)
    .where(
      and(
        gte(tables.plannedWorkouts.datum, addTage(neuesDatum, -1)),
        lte(tables.plannedWorkouts.datum, addTage(neuesDatum, 1)),
        inArray(tables.plannedWorkouts.status, ["geplant", "gepusht"])
      )
    );
  let warnung: string | null = null;
  const kraft = ["kraft_gym", "beine", "kraft_core"];
  if (kraft.includes(e.typ)) {
    const kollision = nachbarn.find((n) => n.datum !== neuesDatum && kraft.includes(n.typ));
    if (kollision) warnung = `Achtung: «${kollision.titel}» liegt am Nachbartag (${formatDatum(kollision.datum)}) — zwei Krafteinheiten hintereinander vermeiden.`;
  }
  if (["lauf_z2", "run_walk", "wandern"].includes(e.typ)) {
    const kollision = nachbarn.find((n) => n.datum !== neuesDatum && ["lauf_z2", "run_walk", "wandern", "beine"].includes(n.typ));
    if (kollision) warnung = `Achtung: «${kollision.titel}» liegt am Nachbartag (${formatDatum(kollision.datum)}) — Füsse und Beine bekommen so keine Pause.`;
  }
  await db
    .update(tables.plannedWorkouts)
    // zurück auf den ursprünglichen Tag → Markierung „verschoben" entfällt
    .set({ datum: neuesDatum, verschobenVon: (e.verschobenVon ?? e.datum) === neuesDatum ? null : (e.verschobenVon ?? e.datum) })
    .where(eq(tables.plannedWorkouts.id, id));
  return { ok: true, warnung };
}

/**
 * Geplante Einheit durch eine Alternative ersetzen. Das Original bleibt mit
 * Status `ersetzt` erhalten (Historie wird nie überschrieben), der Ersatz
 * wird als neue Einheit am selben Tag angelegt. Nur nach ausdrücklicher
 * Bestätigung durch den Benutzer aufrufen — nie automatisch.
 */
export async function ersetzeEinheit(id: string, ersatz: PlanEinheit): Promise<{ ok: true; neuId: string }> {
  const db = getDb();
  const [e] = await db.select().from(tables.plannedWorkouts).where(eq(tables.plannedWorkouts.id, id));
  if (!e) throw new Error("Einheit nicht gefunden");
  if (e.status === "absolviert") throw new Error("Absolvierte Einheiten werden nicht ersetzt");
  if (e.status === "ersetzt") throw new Error("Einheit wurde bereits ersetzt");
  const neuId = randomUUID();
  await db.update(tables.plannedWorkouts).set({ status: "ersetzt" }).where(eq(tables.plannedWorkouts.id, id));
  await db.insert(tables.plannedWorkouts).values({
    id: neuId,
    datum: e.datum,
    phase: e.phase ?? phaseFuer(e.datum).nr,
    typ: ersatz.typ,
    titel: ersatz.titel,
    beschreibung: ersatz.beschreibung,
    struktur: ersatz.struktur ?? null,
    erwarteterTrimp: ersatz.erwarteterTrimp ?? null,
    dauerMin: ersatz.dauerMin,
    syncToGarmin: false,
    status: "geplant",
    fest: ersatz.fest ?? false,
    // markiert die Einheit als manuell gesetzt → übersteht „Woche neu generieren"
    verschobenVon: e.datum,
  });
  return { ok: true, neuId };
}
