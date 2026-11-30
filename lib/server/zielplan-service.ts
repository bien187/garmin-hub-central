import { and, desc, eq, gt, gte, isNull, like, lt, lte, ne, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb, tables } from "@/lib/db";
import { ladeProfil } from "@/lib/profile";
import { ladeZonen } from "./zonen-service";
import { aktuellePhase, istEntlastungswoche, restwochen } from "@/lib/ep/phasen";
import { erzwingeTaperGrenzen, generiereWochenplan, MIN_SLOT_MIN, Wochenplan, z2Lauf } from "@/lib/engine/generatoren/zielplan";
import { belegteTage, planeBestand } from "@/lib/engine/generatoren/zielplan-bestand";
import { EP_TAG_2, istEpTag, PLAN_START, REGENERATION_BIS, TAPER_START } from "@/lib/ep/konstanten";
import { trainingsPaces } from "@/lib/engine/paces";
import { MuskelId } from "@/lib/engine/muscle";
import { trimpFuerEinheit } from "@/lib/engine/trimp";
import { bewerteReadiness } from "@/lib/engine/readiness";
import { normalisiereZeitfenster, type Zeitfenster } from "@/lib/engine/generatoren/zielplan-verfuegbarkeit";
import {
  berechneAnpassungen,
  type AnpassungsAktivitaet,
} from "@/lib/engine/generatoren/zielplan-anpassung";
import { addTage, heuteIso, isoDatum, montagVon, tageDiff } from "@/lib/format";
import { ladeLaufModell, lastlaufModellSekunden } from "./ep-service";
import type { DisziplinId } from "@/lib/ep/disziplinen";
import { erkenneRennradMuster, istRennrad, type RennradMuster } from "@/lib/engine/rennrad";
import { generiereRadWoche, radBlock } from "@/lib/engine/generatoren/rad-plan";

import { istKraft, istLauf } from "./compute";
import { standardSyncToGarmin } from "./zielplan-sync";
import { generiereWocheRs } from "./zielplan-woche-rs";
import { BODYWEIGHT } from "@/lib/engine/variante";
import { feature } from "@/config/athlet";

export { standardSyncToGarmin } from "./zielplan-sync";

const zeitfensterKey = (montag: string) => "plan_zeitfenster_" + montag;
const RENNRAD_KEY = "plan_rennrad";

export interface RennradEinstellung {
  /** Schalter „Rennrad einplanen" (Standard: an) */
  aktiv: boolean;
  /** aus den vergangenen Fahrten erkanntes Muster, null = keins */
  muster: RennradMuster | null;
}

/** Schalter + erkanntes Muster aus den Garmin-Fahrten der letzten 26 Wochen */
export async function ladeRennrad(): Promise<RennradEinstellung> {
  // Feature nur für Athleten mit features.rennrad (Jere)
  if (!feature("rennrad")) return { aktiv: false, muster: null };
  const db = getDb();
  const heute = heuteIso();
  const [einstellung] = await db.select().from(tables.appSettings).where(eq(tables.appSettings.key, RENNRAD_KEY));
  const aktiv = (einstellung?.value as { aktiv?: boolean } | undefined)?.aktiv ?? true;
  const fahrten = await db
    .select({ typ: tables.activities.typ, startZeit: tables.activities.startZeit, dauerS: tables.activities.dauerS })
    .from(tables.activities)
    .where(
      and(
        gte(tables.activities.startZeit, new Date(addTage(heute, -7 * 27) + "T00:00:00")),
        isNull(tables.activities.deletedAt)
      )
    );
  const muster = erkenneRennradMuster(
    fahrten.filter((f) => istRennrad(f.typ)).map((f) => ({ datum: isoDatum(new Date(f.startZeit)), dauerS: f.dauerS })),
    heute
  );
  return { aktiv, muster };
}

export async function speichereRennradAktiv(aktiv: boolean): Promise<void> {
  await getDb()
    .insert(tables.appSettings)
    .values({ key: RENNRAD_KEY, value: { aktiv } })
    .onConflictDoUpdate({ target: tables.appSettings.key, set: { value: { aktiv } } });
}
const altSperrKey = (montag: string) => "plan_verfuegbarkeit_" + montag;

/**
 * Verfügbare Minuten je Tag der Woche. Neu: `plan_zeitfenster_<montag>`
 * ({datum: minuten}); ältere Wochen mit gesperrten Tagen
 * (`plan_verfuegbarkeit_<montag>`, string[]) werden als 0 Min gelesen.
 */
export async function ladeZeitfenster(montag: string): Promise<Zeitfenster> {
  const db = getDb();
  const [neu] = await db.select().from(tables.appSettings).where(eq(tables.appSettings.key, zeitfensterKey(montag)));
  if (neu?.value && typeof neu.value === "object" && !Array.isArray(neu.value)) {
    return normalisiereZeitfenster(neu.value as Record<string, unknown>, montag);
  }
  const [alt] = await db.select().from(tables.appSettings).where(eq(tables.appSettings.key, altSperrKey(montag)));
  const gesperrt = Array.isArray(alt?.value) ? (alt.value as string[]) : [];
  return normalisiereZeitfenster(Object.fromEntries(gesperrt.map((d) => [d, 0])), montag);
}

/**
 * Generiert die Woche (bzw. ab heute den Rest der Woche) und speichert sie.
 * @param zeitfenster  verfügbare Minuten je Datum (überschreibt die gespeicherten)
 * @param nichtVerfuegbar  ältere API: gesperrte Tage (= 0 Min)
 */
export async function generiereUndSpeichereWoche(
  wochenstart?: string,
  nichtVerfuegbar?: string[],
  zeitfensterNeu?: Zeitfenster
): Promise<Wochenplan> {
  // Gym-Varianten planen mit festen Gym-Tagen und gesperrten Tagen
  // (Original-Logik, ./plan-woche-gym.ts); Zeitfenster werden dort als
  // „gesperrt, wenn < MIN_SLOT_MIN" gelesen.
  if (!BODYWEIGHT) {
    const gesperrt =
      nichtVerfuegbar ??
      (zeitfensterNeu
        ? Object.entries(zeitfensterNeu)
            .filter(([, min]) => min < MIN_SLOT_MIN)
            .map(([d]) => d)
        : undefined);
    return generiereWocheRs(wochenstart, gesperrt);
  }
  return generiereWocheBodyweight(wochenstart, nichtVerfuegbar, zeitfensterNeu);
}

/** Bodyweight-Variante: Zeitfenster je Tag, Restwoche ab heute neu verteilen */
async function generiereWocheBodyweight(
  wochenstart?: string,
  nichtVerfuegbar?: string[],
  zeitfensterNeu?: Zeitfenster
): Promise<Wochenplan> {
  return getDb().transaction(async (db) => {
    const heute = heuteIso();
    // Standard: aktuelle Woche; sonntags wird bereits die Folgewoche geplant
    const istSonntag = new Date(heute + "T12:00:00").getDay() === 0;
    const start = wochenstart ?? (istSonntag ? addTage(montagVon(heute), 7) : montagVon(heute));
    const montag = montagVon(start);
    const profil = await ladeProfil();

    await db.execute(sql`select pg_advisory_xact_lock(hashtext(${montag}))`);

    /* Zeitfenster: explizit übergeben > alte Sperr-API > gespeichert */
    let zeitfenster: Zeitfenster;
    if (zeitfensterNeu) {
      zeitfenster = normalisiereZeitfenster(zeitfensterNeu, montag);
    } else if (nichtVerfuegbar) {
      zeitfenster = normalisiereZeitfenster(Object.fromEntries(nichtVerfuegbar.map((d) => [d, 0])), montag);
    } else {
      zeitfenster = await ladeZeitfenster(montag);
    }
    // EP-Tage sind fix und lassen sich nicht sperren
    for (const d of Object.keys(zeitfenster)) if (istEpTag(d)) delete zeitfenster[d];
    const gesperrt = Object.entries(zeitfenster)
      .filter(([, min]) => min < MIN_SLOT_MIN)
      .map(([d]) => d);
    const phase = aktuellePhase(montag, profil.niveau);

    /* Vorwochen-Laufminuten aus Aktivitäten */
    const vorwocheVon = addTage(montag, -7);
    const acts = await db
      .select({
        id: tables.activities.id,
        typ: tables.activities.typ,
        startZeit: tables.activities.startZeit,
        dauerS: tables.activities.dauerS,
      })
      .from(tables.activities)
      .where(
        and(
          gte(tables.activities.startZeit, new Date(vorwocheVon + "T00:00:00")),
          lte(tables.activities.startZeit, new Date(addTage(montag, 7) + "T00:00:00")),
          isNull(tables.activities.deletedAt)
        )
      );
    const vorwocheLaufMin = Math.round(
      acts
        .filter((a) => istLauf(a.typ) && isoDatum(new Date(a.startZeit)) < montag)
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

    /* Muskelzustand heute (Body-Map) */
    const muskelRows = await db
      .select()
      .from(tables.muscleState)
      .where(eq(tables.muscleState.datum, heute));
    const muscleState: Partial<Record<MuskelId, number>> = {};
    for (const r of muskelRows) {
      muscleState[r.muskelId as MuskelId] = r.restbelastungProzent;
    }

    /* Letzte Benchmarks (nur echte Messungen) inkl. Alter */
    const benchRows = await db
      .select()
      .from(tables.epBenchmarks)
      .orderBy(desc(tables.epBenchmarks.datum));
    const letzterEintrag = (d: DisziplinId) => benchRows.find((b) => b.disziplin === d);
    const letzter = (d: DisziplinId) => letzterEintrag(d)?.wert;
    const alterTage: Partial<Record<DisziplinId, number>> = {};
    for (const d of ["klimmzuege", "liegestuetze", "rumpf_seitlich", "rumpf_dorsal", "lastlauf"] as DisziplinId[]) {
      const b = letzterEintrag(d);
      if (b) alterTage[d] = tageDiff(b.datum, heute);
    }

    /* Bereitschaft heute (gleiche Ampel wie im Dashboard) */
    const [health] = await db.select().from(tables.dailyHealth).where(eq(tables.dailyHealth.datum, heute));
    const ampel = bewerteReadiness({
      trainingReadiness: health?.trainingReadiness ?? null,
      bodyBatteryMax: health?.bodyBatteryMax ?? null,
      hrvStatus: health?.hrvStatus ?? null,
      hrvLetzteNacht: health?.hrvLetzteNacht ?? null,
      schlafScore: health?.schlafScore ?? null,
      ruhepuls: health?.ruhepuls ?? null,
    }).gesamt;

    /* Paces aus Lauf-Modell, Marsch-Schätzung nur zur Priorisierung */
    const modell = await ladeLaufModell();
    const paces = modell?.fuenfKmS ? trainingsPaces(modell.fuenfKmS) : null;
    const marschSchaetzungS = lastlaufModellSekunden(modell, profil);

    /* Letztes Marschgewicht aus geplanten Lastmärschen */
    const lastlaeufe = await db
      .select()
      .from(tables.plannedWorkouts)
      .where(and(eq(tables.plannedWorkouts.typ, "lastlauf"), lt(tables.plannedWorkouts.datum, montag)))
      .orderBy(desc(tables.plannedWorkouts.datum))
      .limit(1);
    const kgMatch = lastlaeufe[0]?.titel.match(/(\d{1,2})\s*kg/i);
    const letztesLastKg = kgMatch ? parseInt(kgMatch[1], 10) : 6;

    /* Bestehende Einträge der Woche */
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
    if (
      (zeitfensterNeu || nichtVerfuegbar) &&
      bestehende.some(
        (b) =>
          gesperrt.includes(b.datum) &&
          b.datum >= heute &&
          (b.status === "gepusht" || b.garminWorkoutId != null) &&
          b.status !== "absolviert"
      )
    ) {
      throw new Error('Bitte die Einheiten dieses Tages zuerst mit «Von der Uhr entfernen» zurückholen, danach den Tag sperren.');
    }
    const ab = montag > heute ? montag : heute;
    const bisher = bestehende
      .filter((b) => b.datum < ab || belegt.includes(b.datum))
      .map((b) => ({ datum: b.datum, typ: b.typ, titel: b.titel, status: b.status }));
    const zugeordnet = new Set(bestehende.map((b) => b.matchedActivityId).filter((x): x is number => x != null));
    const ungeplant = acts
      .filter((a) => {
        const d = isoDatum(new Date(a.startZeit));
        return d >= montag && d < ab && !zugeordnet.has(a.id);
      })
      .map((a) => ({ datum: isoDatum(new Date(a.startZeit)), istLauf: istLauf(a.typ), istKraft: istKraft(a.typ) }));

    // Laufzonen wie auf der Uhr: nur so trifft ein „Zone 2"-Plan auch die
    // Zone 2, die die Uhr später in der Aktivität ausweist.
    const zonen = await ladeZonen("running");
    const rennrad = await ladeRennrad();
    const radModus = profil.planModus !== "ep";
    const radZonen = radModus || (rennrad.aktiv && rennrad.muster) ? await ladeZonen("road_biking") : null;
    const generator = radModus ? generiereRadWoche : generiereWochenplan;
    let plan = generator({
      wochenstart: montag,
      phaseNr: phase.nr,
      restwochen: restwochen(montag),
      wochenIndex: Math.max(0, Math.floor(tageDiff(PLAN_START, montag) / 7)),
      vorwocheLaufMin,
      tsb,
      acwr,
      muscleState,
      benchmarks: {
        klimmzuege: letzter("klimmzuege"),
        liegestuetze: letzter("liegestuetze"),
        rumpfSeitlichS: letzter("rumpf_seitlich"),
        rumpfDorsalS: letzter("rumpf_dorsal"),
        lastlaufS: letzter("lastlauf"),
        alterTage,
      },
      readiness: health?.trainingReadiness ?? null,
      paces,
      zonen: { z2: zonen.z2, z4: zonen.z4, z5: zonen.z5 },
      letztesLastKg,
      heute: ab,
      verfuegbarMin: zeitfenster,
      ausruestung: profil.ausruestung,
      ausgangswerte: profil.ausgangswerte,
      bisher,
      belegt,
      ungeplant,
      readinessAmpel: montag <= heute ? ampel : "unbekannt",
      entlastung: istEntlastungswoche(montag, profil.niveau),
      marschSchaetzungS,
      rennrad: rennrad.aktiv && rennrad.muster && radZonen ? { muster: rennrad.muster, z2: radZonen.z2 } : null,
      radZonen: radZonen ?? undefined,
      ftpW: profil.ftpW,
    });

    // Vollständige, Taper-konforme Woche (auch für belegte Tage) — Quelle für
    // Ersatz, wenn auf einem belegten Tag ein regelwidriger Eintrag wegfällt.
    const generiert = plan.einheiten;
    const fix = new Set(belegt);
    plan = { ...plan, einheiten: plan.einheiten.filter((e) => e.datum >= ab && !fix.has(e.datum)) };
    // Taper-Tagesregeln erneut durchsetzen (idempotent) — nur EP-Ausrichtung
    if (!radModus) {
      plan = { ...plan, einheiten: erzwingeTaperGrenzen(plan.einheiten, { z2: zonen.z2, z4: zonen.z4, z5: zonen.z5 }) };
    }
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
      generiert,
      heute: ab,
      gesperrt,
      belegt,
      taper: !radModus,
    });
    plan = { ...plan, einheiten: bestand.einfuegen, hinweise: [...plan.hinweise, ...bestand.hinweise] };
    for (const id of bestand.loeschen) {
      // Doppelte Absicherung: EP-Einträge werden nie gelöscht
      await db
        .delete(tables.plannedWorkouts)
        .where(and(eq(tables.plannedWorkouts.id, id), ne(tables.plannedWorkouts.typ, "ep")));
    }
    await db
      .insert(tables.appSettings)
      .values({ key: zeitfensterKey(montag), value: zeitfenster })
      .onConflictDoUpdate({ target: tables.appSettings.key, set: { value: zeitfenster } });
    for (const e of plan.einheiten) {
      await db.insert(tables.plannedWorkouts).values({
        id: randomUUID(),
        datum: e.datum,
        phase: radModus
          ? radBlock(montagVon(e.datum)).woche
          : e.datum >= TAPER_START ? 4 : aktuellePhase(e.datum, profil.niveau).nr,
        typ: e.typ,
        titel: e.titel,
        beschreibung: e.beschreibung,
        struktur: e.struktur ?? null,
        erwarteterTrimp: e.erwarteterTrimp ?? null,
        syncToGarmin: standardSyncToGarmin(e.typ),
        status: "geplant",
      });
    }

    /* Nach der EP gibt es keinen Plan (RS): Wird die EP-Woche (oder später)
       neu generiert, verschwinden auch veraltete, nie übertragene Einheiten
       nach der Regeneration samt ihren Wochenhinweisen. */
    if (!radModus && wochenende >= EP_TAG_2) {
      const bis = wochenende > REGENERATION_BIS ? wochenende : REGENERATION_BIS;
      await db
        .delete(tables.plannedWorkouts)
        .where(
          and(
            gt(tables.plannedWorkouts.datum, bis),
            gte(tables.plannedWorkouts.datum, heute),
            eq(tables.plannedWorkouts.status, "geplant"),
            isNull(tables.plannedWorkouts.garminWorkoutId),
            ne(tables.plannedWorkouts.typ, "ep")
          )
        );
      for (const prefix of ["plan_hinweise_", "plan_anpassungen_"]) {
        await db
          .delete(tables.appSettings)
          .where(
            and(
              like(tables.appSettings.key, `${prefix}%`),
              gt(tables.appSettings.key, `${prefix}${bis}`)
            )
          );
      }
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

/**
 * Neubewertung nach jedem Garmin-Sync: Existiert für die laufende Woche
 * schon ein Plan, wird der Rest der Woche (ab heute) mit den neuen Daten
 * (Readiness, Erledigtes, Verpasstes, Ermüdung) neu verteilt. Übertragene,
 * erledigte und vergangene Einträge bleiben unangetastet. Ohne Plan passiert
 * nichts — der Plan entsteht erst auf Wunsch bzw. durch den Wochen-Cron.
 */
export async function bewerteWocheNeu(): Promise<boolean> {
  // Nur mit features.wocheNachSyncNeuBewerten (flexible Planung)
  if (!feature("wocheNachSyncNeuBewerten")) return false;
  const db = getDb();
  const heute = heuteIso();
  const montag = montagVon(heute);
  const vorhanden = await db
    .select({ id: tables.plannedWorkouts.id })
    .from(tables.plannedWorkouts)
    .where(and(gte(tables.plannedWorkouts.datum, montag), lte(tables.plannedWorkouts.datum, addTage(montag, 6))))
    .limit(1);
  if (vorhanden.length === 0) return false;
  // EP-Ausrichtung: nach der Regeneration gibt es keinen Plan mehr
  if ((await ladeProfil()).planModus === "ep" && heute > REGENERATION_BIS) return false;
  await generiereUndSpeichereWoche(montag);
  return true;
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
      // EP-Einträge nie anfassen (berechneAnpassungen überspringt sie ohnehin)
      .where(and(eq(tables.plannedWorkouts.id, a.einheitId), ne(tables.plannedWorkouts.typ, "ep")));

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
