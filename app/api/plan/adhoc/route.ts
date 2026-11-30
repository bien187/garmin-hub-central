import { NextRequest, NextResponse } from "next/server";
import { desc, gte } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb, tables } from "@/lib/db";
import { ladeProfil } from "@/lib/profile";
import { ladeZonen } from "@/lib/server/zonen-service";
import { ladeLaufModell } from "@/lib/server/lauf-modell-service";
import { trainingsPaces } from "@/lib/engine/paces";
import { banisterTrimp } from "@/lib/engine/trimp";
import { trainingsblock } from "@/lib/engine/block";
import { heuteIso } from "@/lib/format";
import { WorkoutSchritt, WorkoutStruktur } from "@/lib/garmin/workout-types";
import { requireSession } from "@/lib/api";
import { einheitDauerMin, kuerzeLauf, MAX_EINHEIT_MIN } from "@/lib/engine/dauer";
import {
  beinEinheit,
  liegestuetzEinheit,
  muskelnDerEinheit,
  rueckenEinheit,
  rumpfEinheit,
  type Phasenstufe,
} from "@/lib/engine/bodyweight";
import { rumpfZielzeit } from "@/lib/engine/generatoren/zielplan";
import { EP_DISZIPLINEN } from "@/lib/ep/disziplinen";
import { aktuellePhase, restwochen } from "@/lib/ep/phasen";
import { MUSKEL_NAME } from "@/lib/engine/muscle";
import { BODYWEIGHT, MAX_EINHEIT } from "@/lib/engine/variante";
import { radEinheit, type RadEinheitTyp } from "@/lib/engine/rad-training";

const RAD_TYPEN: RadEinheitTyp[] = ["grundlage", "lang", "erholung", "sweetspot", "schwelle", "vo2max", "sprints"];

export const maxDuration = 30;

interface AdhocWunsch {
  /** „laufen" (Standard), „bodyweight" oder „rad" */
  sport?: "laufen" | "bodyweight" | "rad";
  /** Rad-Einheitstyp */
  radTyp?: RadEinheitTyp;
  /** Bodyweight-Fokus */
  fokus?: "liegestuetze" | "rumpf" | "beine" | "ruecken";
  distanzM?: number;
  dauerMin?: number;
  anstrengung: "locker" | "mittel" | "hart";
  mitHm: boolean;
  speichern?: boolean;
}

/**
 * POST /api/plan/adhoc — Workout-Generator „Heute frei Schnauze".
 * Baut aus Wunsch (Distanz ODER Dauer, Anstrengung, Hm) ein Workout mit
 * echten Zonen-Paces, erwartetem TRIMP und TSB-Auswirkung von morgen.
 */
export async function POST(req: NextRequest) {
  const nichtAuth = await requireSession();
  if (nichtAuth) return nichtAuth;
  const wunsch = (await req.json().catch(() => null)) as AdhocWunsch | null;
  // Bodyweight- und Rad-Modus nur im Bodyweight-Generator (Jere)
  if (BODYWEIGHT && wunsch?.sport === "bodyweight") return bodyweight(wunsch);
  if (BODYWEIGHT && wunsch?.sport === "rad") return rad(wunsch);
  if (!wunsch || (!wunsch.distanzM && !wunsch.dauerMin)) {
    return NextResponse.json(
      { error: "distanzM oder dauerMin erforderlich" },
      { status: 400 }
    );
  }

  const db = getDb();
  const profil = await ladeProfil();
  const zonen = await ladeZonen("running");
  const modell = await ladeLaufModell();
  const paces = modell?.fuenfKmS ? trainingsPaces(modell.fuenfKmS) : null;

  // Dauer abschätzen, falls nur Distanz gegeben (mit Wunsch-Pace)
  const basisPace =
    wunsch.anstrengung === "locker"
      ? paces?.z2.bis ?? 390
      : wunsch.anstrengung === "mittel"
        ? paces?.steady ?? 340
        : paces?.schwelle ?? 315;
  // Mit Obergrenze (config: training.maxEinheitMin): längere Wünsche werden gekürzt
  const gewuenschtMin =
    wunsch.dauerMin ?? Math.round(((wunsch.distanzM ?? 0) / 1000) * (basisPace / 60));
  const gekappt = MAX_EINHEIT != null && gewuenschtMin > MAX_EINHEIT_MIN;
  const dauerMin = MAX_EINHEIT != null ? Math.min(MAX_EINHEIT_MIN, Math.max(15, gewuenschtMin)) : gewuenschtMin;
  if (gekappt && wunsch.distanzM) {
    // Distanz so kürzen, dass sie mit Ein-/Auslaufen in 45 Min passt
    wunsch.distanzM = Math.round(((MAX_EINHEIT_MIN - 15) * 60 * 1000) / basisPace / 100) * 100;
  }

  /* Workout-Struktur bauen */
  const schritte: WorkoutSchritt[] = [];
  let avgHrSchaetzung: number;
  if (wunsch.anstrengung === "locker") {
    schritte.push(
      { art: "aufwaermen", dauerTyp: "zeit", dauerWert: 600 },
      {
        art: "intervall",
        dauerTyp: wunsch.distanzM ? "distanz" : "zeit",
        dauerWert: wunsch.distanzM ?? Math.max(0, dauerMin - 15) * 60,
        ziel: { typ: "hr", vonBpm: zonen.z2.von, bisBpm: zonen.z2.bis },
        notiz: "Strikt Z2",
      },
      { art: "auslaufen", dauerTyp: "zeit", dauerWert: 300 }
    );
    avgHrSchaetzung = (zonen.z2.von + zonen.z2.bis) / 2;
  } else if (wunsch.anstrengung === "mittel") {
    schritte.push(
      { art: "aufwaermen", dauerTyp: "zeit", dauerWert: 600 },
      {
        art: "intervall",
        dauerTyp: wunsch.distanzM ? "distanz" : "zeit",
        dauerWert: wunsch.distanzM ?? Math.max(0, dauerMin - 15) * 60,
        ziel: paces
          ? { typ: "pace", vonSproKm: paces.steady * 1.03, bisSproKm: paces.steady * 0.97 }
          : { typ: "hr", vonBpm: zonen.z3.von, bisBpm: zonen.z3.bis },
        notiz: "Steady / Z3",
      },
      { art: "auslaufen", dauerTyp: "zeit", dauerWert: 300 }
    );
    avgHrSchaetzung = (zonen.z3.von + zonen.z3.bis) / 2;
  } else {
    const kernMin = Math.max(12, dauerMin - 25);
    const anzahl = Math.max(3, Math.min(8, Math.floor(kernMin / 5)));
    schritte.push(
      { art: "aufwaermen", dauerTyp: "zeit", dauerWert: 900 },
      {
        art: "wiederholung",
        dauerTyp: "offen",
        wiederholungen: anzahl,
        schritte: [
          {
            art: "intervall",
            dauerTyp: "zeit",
            dauerWert: 180,
            ziel: paces
              ? { typ: "pace", vonSproKm: paces.intervall * 1.03, bisSproKm: paces.intervall * 0.97 }
              : { typ: "hr", vonBpm: zonen.z5.von, bisBpm: zonen.z5.bis },
            notiz: wunsch.mitHm ? "Am Hügel bergauf" : "Z5",
          },
          { art: "erholung", dauerTyp: "zeit", dauerWert: 150 },
        ],
      },
      { art: "auslaufen", dauerTyp: "zeit", dauerWert: 600 }
    );
    avgHrSchaetzung = zonen.z4.bis;
  }

  const name = `${wunsch.anstrengung === "locker" ? "Z2" : wunsch.anstrengung === "mittel" ? "Steady" : "Intervalle"}${
    wunsch.mitHm ? " + Hm" : ""
  } ${dauerMin} Min`;
  const roh: WorkoutStruktur = { name, sport: "laufen", schritte };
  const struktur = MAX_EINHEIT != null ? kuerzeLauf(roh, MAX_EINHEIT_MIN, basisPace) : roh;
  if (BODYWEIGHT) struktur.dauerMin = einheitDauerMin(struktur, basisPace) ?? dauerMin;

  /* Erwarteter TRIMP + TSB-Auswirkung morgen */
  const erwarteterTrimp = Math.round(
    banisterTrimp(dauerMin * 60, avgHrSchaetzung, profil.ruhepuls, profil.hfMax) *
      (wunsch.mitHm ? 1.15 : 1)
  );
  const [fitnessHeute] = await db
    .select()
    .from(tables.computedDaily)
    .orderBy(desc(tables.computedDaily.datum))
    .limit(1);
  let tsbMorgen: number | null = null;
  if (fitnessHeute) {
    const kCtl = 1 - Math.exp(-1 / 42);
    const kAtl = 1 - Math.exp(-1 / 7);
    const ctlNeu = fitnessHeute.ctl + kCtl * (erwarteterTrimp - fitnessHeute.ctl);
    const atlNeu = fitnessHeute.atl + kAtl * (erwarteterTrimp - fitnessHeute.atl);
    tsbMorgen = Math.round((ctlNeu - atlNeu) * 10) / 10;
  }

  /* Passende Routen mit Hm vorschlagen */
  let routenVorschlaege: { id: string; name: string; distanzM: number; hmAuf: number }[] = [];
  if (wunsch.mitHm) {
    const alle = await db
      .select({
        id: tables.courses.id,
        name: tables.courses.name,
        distanzM: tables.courses.distanzM,
        hmAuf: tables.courses.hmAuf,
      })
      .from(tables.courses)
      .where(gte(tables.courses.hmAuf, 80));
    const zielDistanz = wunsch.distanzM ?? (dauerMin * 1000 * 60) / basisPace;
    routenVorschlaege = alle
      .sort(
        (a, b) =>
          Math.abs(a.distanzM - zielDistanz) - Math.abs(b.distanzM - zielDistanz)
      )
      .slice(0, 3);
  }

  let planId: string | null = null;
  if (wunsch.speichern) {
    planId = randomUUID();
    await db.insert(tables.plannedWorkouts).values({
      id: planId,
      datum: heuteIso(),
      phase: trainingsblock(heuteIso()).woche,
      typ: wunsch.anstrengung === "hart" ? "intervalle" : "lauf_z2",
      titel: name,
      beschreibung: `Frei-Schnauze-Workout (${wunsch.anstrengung}${wunsch.mitHm ? ", mit Hm" : ""})`,
      struktur,
      erwarteterTrimp,
      status: "geplant",
    });
  }

  return NextResponse.json({
    ok: true,
    planId,
    struktur,
    erwarteterTrimp,
    tsbMorgen,
    tsbHeute: fitnessHeute?.tsb ?? null,
    hinweis: [
      gekappt ? `Auf ${MAX_EINHEIT_MIN} Min gekürzt — längere Einheiten plant die App nicht.` : null,
      tsbMorgen != null && tsbMorgen < -10 ? `Nach diesem Lauf: TSB ${tsbMorgen} — morgen Regeneration einplanen.` : null,
    ]
      .filter(Boolean)
      .join(" ") || null,
    routenVorschlaege,
  });
}

/**
 * Bodyweight-Variante von „Heute frei Schnauze": Fokus + Dauer + Anstrengung
 * → Einheit nur mit Körpergewicht (Ausrüstung laut Profil), ≤ 45 Min.
 */
async function bodyweight(wunsch: AdhocWunsch) {
  const db = getDb();
  const profil = await ladeProfil();
  const heute = heuteIso();
  const maxMin = Math.min(MAX_EINHEIT_MIN, Math.max(20, Math.round(wunsch.dauerMin ?? 45)));
  const stufe: Phasenstufe = wunsch.anstrengung === "locker" ? 1 : wunsch.anstrengung === "mittel" ? 2 : 3;
  const bench = await db.select().from(tables.epBenchmarks).orderBy(desc(tables.epBenchmarks.datum));
  const letzter = (d: string) => bench.find((b) => b.disziplin === d)?.wert;
  const a = profil.ausruestung;

  let struktur: WorkoutStruktur;
  let typ: "liegestuetze" | "rumpf" | "kraft";
  switch (wunsch.fokus ?? "liegestuetze") {
    case "rumpf": {
      const rw = restwochen(heute);
      const seit = rumpfZielzeit(letzter("rumpf_seitlich"), EP_DISZIPLINEN.rumpf_seitlich.ziel.bis, 60, rw);
      const dors = rumpfZielzeit(letzter("rumpf_dorsal"), EP_DISZIPLINEN.rumpf_dorsal.ziel.bis, 80, rw);
      struktur = rumpfEinheit({ seitZielS: seit, dorsalZielS: dors, phase: stufe }, maxMin);
      typ = "rumpf";
      break;
    }
    case "beine":
      struktur = beinEinheit(stufe, a, maxMin);
      typ = "kraft";
      break;
    case "ruecken":
      struktur = rueckenEinheit(stufe, a, letzter("klimmzuege") ?? profil.ausgangswerte.klimmzuegeMin, maxMin);
      typ = "kraft";
      break;
    default:
      struktur = liegestuetzEinheit(
        { epMax60s: letzter("liegestuetze") ?? null, ausgangswertNormal: profil.ausgangswerte.liegestuetzeVon, phase: stufe },
        maxMin
      );
      typ = "liegestuetze";
  }
  const min = einheitDauerMin(struktur) ?? maxMin;
  struktur = { ...struktur, dauerMin: min };
  const erwarteterTrimp = Math.round(min * (stufe === 3 ? 0.95 : stufe === 2 ? 0.85 : 0.7));
  const muskeln = muskelnDerEinheit(struktur).haupt.map((m) => MUSKEL_NAME[m]);

  const [fitnessHeute] = await db.select().from(tables.computedDaily).orderBy(desc(tables.computedDaily.datum)).limit(1);
  let tsbMorgen: number | null = null;
  if (fitnessHeute) {
    const kCtl = 1 - Math.exp(-1 / 42);
    const kAtl = 1 - Math.exp(-1 / 7);
    tsbMorgen =
      Math.round((fitnessHeute.ctl + kCtl * (erwarteterTrimp - fitnessHeute.ctl) - (fitnessHeute.atl + kAtl * (erwarteterTrimp - fitnessHeute.atl))) * 10) / 10;
  }

  let planId: string | null = null;
  if (wunsch.speichern) {
    planId = randomUUID();
    await db.insert(tables.plannedWorkouts).values({
      id: planId,
      datum: heute,
      phase: aktuellePhase(heute, profil.niveau).nr,
      typ,
      titel: struktur.name,
      beschreibung: `Frei-Schnauze-Bodyweight (${wunsch.anstrengung}), nur Körpergewicht. Dauer ca. ${min} Min. Belastet: ${muskeln.join(", ")}.`,
      struktur,
      erwarteterTrimp,
      status: "geplant",
    });
  }
  return NextResponse.json({
    ok: true,
    planId,
    struktur,
    erwarteterTrimp,
    tsbMorgen,
    tsbHeute: fitnessHeute?.tsb ?? null,
    hinweis: `Dauer ca. ${min} Min · belastet ${muskeln.join(", ")}.`,
    routenVorschlaege: [],
  });
}

/**
 * Rad-Variante: Einheitstyp + Dauer → Rad-Workout mit Rad-Pulszonen (und
 * Watt-Zielen, wenn eine FTP eingetragen ist). Keine feste Dauergrenze.
 */
async function rad(wunsch: AdhocWunsch) {
  const typ = RAD_TYPEN.includes(wunsch.radTyp as RadEinheitTyp) ? (wunsch.radTyp as RadEinheitTyp) : "grundlage";
  const dauer = Math.min(240, Math.max(20, Math.round(wunsch.dauerMin ?? 60)));
  const db = getDb();
  const profil = await ladeProfil();
  const z = await ladeZonen("road_biking");
  const e = radEinheit(typ, dauer, { zonen: { z1: z.z1, z2: z.z2, z3: z.z3, z4: z.z4, z5: z.z5 }, ftpW: profil.ftpW });
  if (!e) {
    return NextResponse.json({ error: `Zu wenig Zeit für diese Einheit — Dauer erhöhen.` }, { status: 400 });
  }
  const erwarteterTrimp = Math.round(e.dauerMin * (e.hart ? 1.4 : typ === "erholung" ? 0.5 : 0.9));
  const [fitnessHeute] = await db.select().from(tables.computedDaily).orderBy(desc(tables.computedDaily.datum)).limit(1);
  let tsbMorgen: number | null = null;
  if (fitnessHeute) {
    const kCtl = 1 - Math.exp(-1 / 42);
    const kAtl = 1 - Math.exp(-1 / 7);
    tsbMorgen =
      Math.round((fitnessHeute.ctl + kCtl * (erwarteterTrimp - fitnessHeute.ctl) - (fitnessHeute.atl + kAtl * (erwarteterTrimp - fitnessHeute.atl))) * 10) / 10;
  }
  let planId: string | null = null;
  if (wunsch.speichern) {
    planId = randomUUID();
    const heute = heuteIso();
    await db.insert(tables.plannedWorkouts).values({
      id: planId,
      datum: heute,
      phase: aktuellePhase(heute, profil.niveau).nr,
      typ: e.hart ? "rad_intervalle" : "rennrad",
      titel: e.titel,
      beschreibung: `Frei-Schnauze-Rad: ${e.beschreibung} Dauer ca. ${e.dauerMin} Min.`,
      struktur: e.struktur,
      erwarteterTrimp,
      status: "geplant",
    });
  }
  return NextResponse.json({
    ok: true,
    planId,
    struktur: e.struktur,
    erwarteterTrimp,
    tsbMorgen,
    tsbHeute: fitnessHeute?.tsb ?? null,
    hinweis: `${e.beschreibung}${profil.ftpW ? "" : " Ohne FTP nach Puls gesteuert."}`,
    routenVorschlaege: [],
  });
}
