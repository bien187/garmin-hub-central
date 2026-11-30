/**
 * Generator rs-gym — RS-Trainingssystem (Joël, features.rsTrainingssystem) — übernommen aus
 * bien187/garmin-hub-joel (lib/engine/plan.ts, Stand 2b0cf79), inhaltlich unverändert.
 */
/**
 * Wöchentlicher Plan-Generator — reine, deterministische Funktion.
 *
 * Trainingsblock 11.11.2026 – 15.02.2027 (RS als Stingersoldat). Ausgangslage:
 * 19 Jahre, 188 cm, 106 kg, beidseitiger Plattfuss (rechts stärker),
 * Schienbein-/Fussbeschwerden nach dem Joggen, teils überbewegliche Gelenke.
 *
 * Wochenstruktur
 *  Mo  bestehendes Brust-/Bizepstraining (fest, unverändert) + Beinmodul
 *  Di  Mobility & Stabilität 10–15 Min (Fuss, Sprunggelenk, Schienbein)
 *  Mi  Grundlagenausdauer 35–45 Min (Ergometer/Crosstrainer)
 *  Do  bestehendes Rücken-/Trizepstraining (fest, unverändert)
 *  Fr  Mobility & Stabilität 10–15 Min (Hüfte, Rumpf)
 *  Sa  kontrollierter Lauf 30–40 Min (HF-gesteuert, Pace nur Orientierung)
 *  So  Wandern / Marschvorbereitung 60–120 Min, Rucksack erst bei Verträglichkeit
 *
 * Leitplanken
 *  - Die bestehenden Oberkörpereinheiten werden angelegt, nie umgebaut.
 *  - Steigerung nur, wenn die Verträglichkeitsprüfung grün ist; nie mehrere
 *    Belastungsfaktoren (Dauer, Rucksack, Gelände) gleichzeitig.
 *  - Laufumfang max. +10 %/Woche, Gehumfang max. +15 %/Woche.
 *  - ACWR > 1.3 deckelt, TSB < −20 kürzt die Ausdauereinheit.
 *  - Beschwerden ersetzen den Lauf durch eine gelenkschonende Einheit.
 *  - Keine erfundenen Pace-Werte: Pace-Orientierung nur aus gemessener
 *    Pace bei Referenzpuls, sonst allein Herzfrequenz + Gesprächstempo.
 */

import { addTage } from "@/lib/format";
import { MuskelId } from "../muscle";
import { Phase, PHASEN, phaseFuer, phasenFortschritt, bereichWert } from "../rs/phasen";
import { Vertraeglichkeit } from "../rs/vertraeglichkeit";
import {
  alsKraftUebung,
  BEINMODUL,
  BESTEHEND_DONNERSTAG,
  BESTEHEND_MONTAG,
  MOBILITY_FUSS,
  MOBILITY_HUEFTE,
  uebung,
} from "../rs/uebungen";
import { KraftUebung, WorkoutStruktur } from "@/lib/garmin/workout-types";

export type WochentagIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface HrZonenInput {
  z1: { von: number; bis: number };
  z2: { von: number; bis: number };
  z3: { von: number; bis: number };
}

export interface PlanInput {
  /** Montag der zu planenden Woche (ISO) */
  wochenstart: string;
  /** Lauf-Minuten der Vorwoche (tatsächlich absolviert) */
  vorwocheLaufMin: number;
  /** Geh-/Wander-Minuten der Vorwoche (tatsächlich absolviert) */
  vorwocheGehMin: number;
  /** Rucksacklast der Vorwoche (kg, 0 = ohne) */
  vorwocheRucksackKg: number;
  /** Wochen in Folge, in denen der Lauf absolviert und vertragen wurde */
  laufVertragenWochen: number;
  tsb: number | null;
  acwr: number | null;
  /** Rest-Erschöpfung heute, 0–100 pro Muskel */
  muscleState: Partial<Record<MuskelId, number>>;
  readiness: number | null;
  zonen: HrZonenInput;
  /** Gemessene Median-Pace bei Referenzpuls (s/km), letzte 6 Wochen — null = keine Daten */
  paceRefSKm: number | null;
  vertraeglichkeit: Vertraeglichkeit;
  /** Gym-Tage: erster = Brust/Bizeps, zweiter = Rücken/Trizeps */
  gymTage: WochentagIndex[];
  wochenBudgetMin: number;
}

export type PlanTyp =
  | "kraft_gym"
  | "beine"
  | "mobility"
  | "ausdauer_ga"
  | "lauf_z2"
  | "run_walk"
  | "wandern"
  | "alternativ"
  | "ruhe"
  // Altbestand (vor dem 11.11.2026), nur noch zur Anzeige
  | "langer_lauf"
  | "intervalle"
  | "marsch"
  | "kraft_core";

export interface PlanEinheit {
  datum: string;
  typ: PlanTyp;
  titel: string;
  beschreibung: string;
  struktur?: WorkoutStruktur;
  erwarteterTrimp?: number;
  /** geplante Dauer in Minuten */
  dauerMin: number;
  /** Bestehende Einheit — vom Generator angelegt, nie verändert */
  fest?: boolean;
  /** Rucksacklast (Wandern) */
  rucksackKg?: number;
}

export interface Wochenplan {
  wochenstart: string;
  phase: Pick<Phase, "nr" | "name" | "fokus" | "von" | "bis">;
  einheiten: PlanEinheit[];
  hinweise: string[];
  geplanteMin: number;
}

/* ------------------------------------------------------------------ */
/* Tagesverteilung                                                     */
/* ------------------------------------------------------------------ */

export interface Tagesverteilung {
  gymA: WochentagIndex;
  gymB: WochentagIndex;
  mobilityA: WochentagIndex;
  gaTag: WochentagIndex;
  mobilityB: WochentagIndex;
  laufTag: WochentagIndex;
  gehTag: WochentagIndex;
  ruheTage: WochentagIndex[];
}

const ALLE: WochentagIndex[] = [0, 1, 2, 3, 4, 5, 6];

/**
 * Standard Mo/Di/Mi/Do/Fr/Sa/So. Wenn die Gym-Tage anders liegen, rücken
 * die übrigen Einheiten auf freie Tage; Lauf bevorzugt Samstag, Wandern
 * Sonntag, Ausdauer die Wochenmitte.
 */
export function verteileTage(gymTage: WochentagIndex[]): Tagesverteilung {
  const gymA = gymTage[0] ?? 0;
  const gymB = gymTage[1] ?? (gymA === 3 ? 0 : 3);
  const belegt = new Set<number>([gymA, gymB]);
  const nimm = (prio: WochentagIndex[]): WochentagIndex => {
    const t = prio.find((d) => !belegt.has(d)) ?? ALLE.find((d) => !belegt.has(d)) ?? 6;
    belegt.add(t);
    return t;
  };
  const gehTag = nimm([6, 5, 4]);
  const laufTag = nimm([5, 6, 2, 1]);
  const gaTag = nimm([2, 3, 1, 4]);
  const mobilityA = nimm([1, 2, 4]);
  const mobilityB = nimm([4, 1, 2]);
  return {
    gymA,
    gymB,
    mobilityA,
    gaTag,
    mobilityB,
    laufTag,
    gehTag,
    ruheTage: ALLE.filter((d) => !belegt.has(d)),
  };
}

/* ------------------------------------------------------------------ */
/* Struktur-Bausteine                                                  */
/* ------------------------------------------------------------------ */

function paceText(sKm: number): string {
  const m = Math.floor(sKm / 60);
  const s = Math.round(sKm % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Pace-Orientierung aus gemessener Pace bei Referenzpuls (±8 %), sonst null */
export function paceOrientierung(paceRefSKm: number | null): { von: number; bis: number } | null {
  if (!paceRefSKm || !Number.isFinite(paceRefSKm) || paceRefSKm < 180 || paceRefSKm > 1200) return null;
  return { von: Math.round(paceRefSKm * 1.08), bis: Math.round(paceRefSKm * 0.92) };
}

function laufZiele(zonen: HrZonenInput, paceRefSKm: number | null) {
  const ziele = [
    { label: "Herzfrequenz", wert: `${zonen.z2.von}–${zonen.z2.bis} bpm (Zone 2)` },
    { label: "Gefühl", wert: "Gesprächstempo — ganze Sätze müssen möglich sein" },
  ];
  const p = paceOrientierung(paceRefSKm);
  if (p) {
    ziele.push({
      label: "Pace (Orientierung)",
      wert: `${paceText(p.von)}–${paceText(p.bis)} /km, aus deiner gemessenen Pace bei Referenzpuls`,
    });
  } else {
    ziele.push({ label: "Pace", wert: "Noch keine verlässlichen Daten — nur nach Puls und Gefühl laufen" });
  }
  return ziele;
}

function runWalk(min: number, laufS: number, gehS: number, zonen: HrZonenInput, name: string, paceRefSKm: number | null): WorkoutStruktur {
  const netto = Math.max(1, min - 10) * 60;
  const runden = Math.max(3, Math.round(netto / (laufS + gehS)));
  return {
    name,
    sport: "laufen",
    ziele: laufZiele(zonen, paceRefSKm),
    schritte: [
      { art: "aufwaermen", dauerTyp: "zeit", dauerWert: 300, notiz: "Zügig gehen, Füsse aktiv abrollen" },
      {
        art: "wiederholung",
        dauerTyp: "offen",
        wiederholungen: runden,
        schritte: [
          {
            art: "intervall",
            dauerTyp: "zeit",
            dauerWert: laufS,
            ziel: { typ: "hr", vonBpm: zonen.z2.von, bisBpm: zonen.z2.bis },
            notiz: "Locker traben, kurze Schritte, leise Landung",
          },
          { art: "erholung", dauerTyp: "zeit", dauerWert: gehS, notiz: "Gehen, Puls sinken lassen" },
        ],
      },
      { art: "auslaufen", dauerTyp: "zeit", dauerWert: 300, notiz: "Ausgehen" },
    ],
  };
}

function z2Lauf(min: number, zonen: HrZonenInput, name: string, paceRefSKm: number | null): WorkoutStruktur {
  return {
    name,
    sport: "laufen",
    ziele: laufZiele(zonen, paceRefSKm),
    schritte: [
      { art: "aufwaermen", dauerTyp: "zeit", dauerWert: 300, notiz: "Zügig gehen bis leicht traben" },
      {
        art: "intervall",
        dauerTyp: "zeit",
        dauerWert: Math.max(300, (min - 10) * 60),
        ziel: { typ: "hr", vonBpm: zonen.z2.von, bisBpm: zonen.z2.bis },
        notiz: `Puls unter ${zonen.z2.bis} halten — Gehpausen sind jederzeit erlaubt`,
      },
      { art: "auslaufen", dauerTyp: "zeit", dauerWert: 300, notiz: "Auslaufen oder gehen" },
    ],
  };
}

function gaStruktur(min: number, zonen: HrZonenInput): WorkoutStruktur {
  const von = Math.round((zonen.z1.von + zonen.z1.bis) / 2);
  return {
    name: `Grundlagenausdauer ${min} Min`,
    sport: "ausdauer",
    ziele: [
      { label: "Herzfrequenz", wert: `${von}–${zonen.z2.bis} bpm` },
      { label: "Gerät", wert: "Ergometer oder Crosstrainer, gleichmässiger Tritt" },
    ],
    schritte: [
      { art: "aufwaermen", dauerTyp: "zeit", dauerWert: 300, notiz: "Leicht eintreten" },
      {
        art: "intervall",
        dauerTyp: "zeit",
        dauerWert: Math.max(600, (min - 10) * 60),
        ziel: { typ: "hr", vonBpm: von, bisBpm: zonen.z2.bis },
        notiz: "Locker, gleichmässig, Gesprächstempo",
      },
      { art: "auslaufen", dauerTyp: "zeit", dauerWert: 300, notiz: "Ausfahren" },
    ],
  };
}

function wanderStruktur(min: number, kg: number, zonen: HrZonenInput, gelaende: boolean): WorkoutStruktur {
  return {
    name: kg > 0 ? `Wandern ${min} Min · ${kg} kg` : `Wandern ${min} Min`,
    sport: "wandern",
    ziele: [
      { label: "Herzfrequenz", wert: `unter ${zonen.z2.bis} bpm, zügig aber gesprächsfähig` },
      { label: "Rucksack", wert: kg > 0 ? `${kg} kg, eng am Rücken gepackt` : "ohne Zusatzgewicht" },
      { label: "Gelände", wert: gelaende ? "Hügelig, feste Wege, Höhenmeter willkommen" : "Flach bis leicht hügelig, feste Wege" },
    ],
    schritte: [
      { art: "aufwaermen", dauerTyp: "zeit", dauerWert: 600, notiz: "Locker losgehen" },
      {
        art: "intervall",
        dauerTyp: "zeit",
        dauerWert: Math.max(600, (min - 15) * 60),
        ziel: { typ: "hr", vonBpm: zonen.z1.von, bisBpm: zonen.z2.bis },
        notiz: "Zügiges Gehtempo, aufrechte Haltung, Füsse bewusst abrollen",
      },
      { art: "auslaufen", dauerTyp: "zeit", dauerWert: 300, notiz: "Locker ausgehen" },
    ],
  };
}

function mobilityStruktur(ids: string[], min: number, name: string, phaseNr: number): WorkoutStruktur {
  const anzahl = Math.max(4, Math.min(ids.length, Math.round(min / 2)));
  const uebungen: KraftUebung[] = ids.slice(0, anzahl).map((id) => alsKraftUebung(id, phaseNr >= 3 ? { saetze: 3 } : {}));
  return { name, sport: "mobility", uebungen };
}

function festeEinheit(ids: string[], name: string): WorkoutStruktur {
  return { name, sport: "kraft", uebungen: ids.map((id) => alsKraftUebung(id)) };
}

function beinmodulStruktur(phaseNr: number): WorkoutStruktur {
  // Phase 1: konservativ — Beinpresse/Leg Curl 2 Sätze, Rest wie Bibliothek
  const uebungen = BEINMODUL.map((id) =>
    alsKraftUebung(id, phaseNr === 1 && (id === "beinpresse" || id === "leg_curl") ? { saetze: 2 } : {})
  );
  return { name: "Beinmodul", sport: "kraft", uebungen };
}

export function alternativStruktur(min: number, zonen: HrZonenInput): WorkoutStruktur {
  return {
    name: `Gelenkschonend ${min} Min`,
    sport: "ausdauer",
    ziele: [
      { label: "Herzfrequenz", wert: `${zonen.z2.von}–${zonen.z2.bis} bpm` },
      { label: "Gerät", wert: "Ergometer, Crosstrainer oder zügiges Gehen — kein Aufprall" },
    ],
    schritte: [
      { art: "aufwaermen", dauerTyp: "zeit", dauerWert: 300 },
      {
        art: "intervall",
        dauerTyp: "zeit",
        dauerWert: Math.max(600, (min - 10) * 60),
        ziel: { typ: "hr", vonBpm: zonen.z2.von, bisBpm: zonen.z2.bis },
      },
      { art: "auslaufen", dauerTyp: "zeit", dauerWert: 300 },
    ],
  };
}

/* ------------------------------------------------------------------ */
/* Generator                                                           */
/* ------------------------------------------------------------------ */

export function generiereWochenplan(inp: PlanInput): Wochenplan {
  const hinweise: string[] = [];
  const einheiten: PlanEinheit[] = [];
  const tag = (i: number) => addTage(inp.wochenstart, i);
  const phase = phaseFuer(inp.wochenstart);
  const fortschritt = phasenFortschritt(inp.wochenstart, phase);
  const v = inp.vertraeglichkeit;
  const tage = verteileTage(inp.gymTage);

  /* ---- Steigerung erlaubt? Verträglichkeit + Belastungsbilanz ---- */
  let steigern = v.steigernErlaubt && !phase.entlastung;
  hinweise.push(...v.hinweise);
  if (inp.acwr != null && inp.acwr > 1.3) {
    steigern = false;
    hinweise.push(
      `Die Belastung ist zuletzt schnell gestiegen (ACWR ${inp.acwr.toFixed(2)}) — diese Woche gleich viel statt mehr.`
    );
  }
  if (phase.entlastung) {
    hinweise.push("Entlastungsphase: Umfang bewusst reduziert, kein Rucksack. Erholt einrücken ist das Ziel.");
  }
  const tsbTief = inp.tsb != null && inp.tsb < -20;
  if (tsbTief) {
    hinweise.push("Deine Form-Bilanz ist deutlich im Minus — die Ausdauereinheit wird kürzer, der Rest bleibt.");
  }
  const beineMuede = (inp.muscleState.quadrizeps ?? 0) >= 60 || (inp.muscleState.waden ?? 0) >= 60;

  /* ---- Feste Oberkörpereinheiten (unverändert) ---- */
  einheiten.push({
    datum: tag(tage.gymA),
    typ: "kraft_gym",
    titel: "Brust & Bizeps (bestehend)",
    beschreibung:
      "Deine bestehende Routine — Übungen, Reihenfolge, Gewichte, Sätze und Wiederholungen wie gewohnt. Danach das Beinmodul, falls Zeit und Energie da sind.",
    struktur: festeEinheit(BESTEHEND_MONTAG, "Brust & Bizeps (bestehend)"),
    erwarteterTrimp: 40,
    dauerMin: 60,
    fest: true,
  });
  einheiten.push({
    datum: tag(tage.gymB),
    typ: "kraft_gym",
    titel: "Rücken & Trizeps (bestehend)",
    beschreibung: "Deine bestehende Routine — unverändert. Fixer Tag.",
    struktur: festeEinheit(BESTEHEND_DONNERSTAG, "Rücken & Trizeps (bestehend)"),
    erwarteterTrimp: 40,
    dauerMin: 60,
    fest: true,
  });

  /* ---- Beinmodul ---- */
  if (phase.beinmodul) {
    einheiten.push({
      datum: tag(tage.gymA),
      typ: "beine",
      titel: "Beinmodul (Ergänzung)",
      beschreibung:
        "Beinpresse, Leg Curl, Leg Extension, Wadenheben — konservative Gewichte, 2–3 Wiederholungen in Reserve. Wird der Montag zu lang: kürzen oder auf einen anderen Tag verschieben, nie an zwei Tagen hintereinander mit Beinen.",
      struktur: beinmodulStruktur(phase.nr),
      erwarteterTrimp: 25,
      dauerMin: 20,
    });
  }

  /* ---- Mobility & Stabilität ---- */
  const mobilityMin = bereichWert(phase.mobilityMin, fortschritt, steigern, 1);
  einheiten.push({
    datum: tag(tage.mobilityA),
    typ: "mobility",
    titel: `Mobility & Stabilität · Fuss (${mobilityMin} Min)`,
    beschreibung:
      "Fussgewölbe, Schienbein, Sprunggelenk und Balance — die direkte Antwort auf die Plattfüsse und die Schienbein-Beschwerden. Ruhig und kontrolliert, keine Endstellungen erzwingen.",
    struktur: mobilityStruktur(MOBILITY_FUSS, mobilityMin, `Mobility Fuss ${mobilityMin} Min`, phase.nr),
    erwarteterTrimp: 8,
    dauerMin: mobilityMin,
  });
  einheiten.push({
    datum: tag(tage.mobilityB),
    typ: "mobility",
    titel: `Mobility & Stabilität · Hüfte & Rumpf (${mobilityMin} Min)`,
    beschreibung:
      "Hüftstabilität und Rumpfkontrolle entlasten Knie und Füsse beim Laufen und Marschieren. Qualität vor Wiederholungen.",
    struktur: mobilityStruktur(MOBILITY_HUEFTE, mobilityMin, `Mobility Hüfte ${mobilityMin} Min`, phase.nr),
    erwarteterTrimp: 8,
    dauerMin: mobilityMin,
  });

  /* ---- Lauf (Samstag) ---- */
  let laufMin = bereichWert(phase.laufMin, fortschritt, steigern);
  if (inp.vorwocheLaufMin > 0) {
    laufMin = Math.min(laufMin, Math.max(phase.laufMin.von, Math.round((inp.vorwocheLaufMin * 1.1) / 5) * 5));
  }
  if (!v.laufenErlaubt || beineMuede) {
    einheiten.push({
      datum: tag(tage.laufTag),
      typ: "alternativ",
      titel: `Gelenkschonend statt Laufen (${laufMin} Min)`,
      beschreibung: !v.laufenErlaubt
        ? "Wegen der gemeldeten Beschwerden heute kein Laufen: Ergometer, Crosstrainer oder zügiges Gehen in Zone 2. Gleiche Dauer, gleiche aerobe Wirkung, kein Aufprall."
        : "Die Beine sind noch stark belastet — heute Ergometer, Crosstrainer oder zügiges Gehen statt Laufen.",
      struktur: alternativStruktur(laufMin, inp.zonen),
      erwarteterTrimp: Math.round(laufMin * 0.8),
      dauerMin: laufMin,
    });
    if (beineMuede && v.laufenErlaubt) {
      hinweise.push("Quadrizeps oder Waden sind noch stark belastet — der Lauf ist auf gelenkschonend umgestellt.");
    }
  } else if (phase.nr <= 2) {
    const laufS = phase.nr === 1 ? 240 : 300;
    einheiten.push({
      datum: tag(tage.laufTag),
      typ: "run_walk",
      titel: `Run-Walk ${laufMin} Min`,
      beschreibung: `${laufS / 60} Min traben, 1 Min gehen — im Wechsel. Puls ${inp.zonen.z2.von}–${inp.zonen.z2.bis}, Gesprächstempo. Bei Beinbeschwerden auf Ergometer, Crosstrainer oder zügiges Gehen wechseln.`,
      struktur: runWalk(laufMin, laufS, 60, inp.zonen, `Run-Walk ${laufMin} Min`, inp.paceRefSKm),
      erwarteterTrimp: Math.round(laufMin * 0.9),
      dauerMin: laufMin,
    });
  } else {
    einheiten.push({
      datum: tag(tage.laufTag),
      typ: "lauf_z2",
      titel: `Ruhiger Dauerlauf ${laufMin} Min`,
      beschreibung: `Durchgehend locker, Puls ${inp.zonen.z2.von}–${inp.zonen.z2.bis}. Läuft der Puls weg: Tempo raus oder kurz gehen. Pace ist Orientierung, nicht Ziel.`,
      struktur: z2Lauf(laufMin, inp.zonen, `Dauerlauf ${laufMin} Min`, inp.paceRefSKm),
      erwarteterTrimp: Math.round(laufMin * 1.0),
      dauerMin: laufMin,
    });
  }

  /* ---- Mittwoch: Grundlagenausdauer — oder zweiter Lauf bei guter Verträglichkeit ---- */
  let gaMin = bereichWert(phase.gaMin, fortschritt, steigern);
  if (tsbTief) gaMin = Math.max(20, phase.gaMin.von - 10);
  const zweiterLauf =
    phase.zweiterLaufMoeglich &&
    v.stufe === "gruen" &&
    v.laufenErlaubt &&
    !beineMuede &&
    inp.laufVertragenWochen >= 3 &&
    !tsbTief;
  if (zweiterLauf) {
    einheiten.push({
      datum: tag(tage.gaTag),
      typ: "lauf_z2",
      titel: "Kurzer Dauerlauf 25 Min",
      beschreibung:
        "Zweite Laufeinheit, weil der Samstagslauf seit drei Wochen ohne Beschwerden vertragen wird. Kurz, locker, Zone 2. Bei Fuss- oder Schienbeinreaktion zurück auf den Ergometer.",
      struktur: z2Lauf(25, inp.zonen, "Dauerlauf 25 Min", inp.paceRefSKm),
      erwarteterTrimp: 25,
      dauerMin: 25,
    });
    hinweise.push("Zweite Laufeinheit eingeplant — die bisherige Laufbelastung wurde drei Wochen in Folge vertragen.");
  } else {
    einheiten.push({
      datum: tag(tage.gaTag),
      typ: "ausdauer_ga",
      titel: `Grundlagenausdauer ${gaMin} Min`,
      beschreibung: `Ergometer oder Crosstrainer, locker und gleichmässig. Puls ${Math.round((inp.zonen.z1.von + inp.zonen.z1.bis) / 2)}–${inp.zonen.z2.bis}. Kein Aufprall — ideal für die Füsse.`,
      struktur: gaStruktur(gaMin, inp.zonen),
      erwarteterTrimp: Math.round(gaMin * 0.75),
      dauerMin: gaMin,
    });
  }

  /* ---- Sonntag: Wandern / Marschvorbereitung ---- */
  let gehMin = bereichWert(phase.gehMin, fortschritt, steigern);
  if (inp.vorwocheGehMin > 0) {
    gehMin = Math.min(gehMin, Math.max(phase.gehMin.von, Math.round((inp.vorwocheGehMin * 1.15) / 5) * 5));
  }
  const dauerSteigt = inp.vorwocheGehMin > 0 && gehMin > inp.vorwocheGehMin;
  let kg = Math.min(inp.vorwocheRucksackKg, phase.rucksackKgMax);
  if (phase.rucksackKgMax > 0 && steigern && !dauerSteigt && inp.vorwocheGehMin > 0) {
    // Nur ein Belastungsfaktor pro Woche: Rucksack steigt nur, wenn die Dauer gleich bleibt
    kg = Math.min(phase.rucksackKgMax, inp.vorwocheRucksackKg === 0 ? 2 : inp.vorwocheRucksackKg + 1);
  }
  if (phase.entlastung) kg = 0;
  const gelaende = phase.nr >= 3;
  if (!v.laufenErlaubt && v.stufe === "rot") {
    gehMin = Math.min(gehMin, phase.gehMin.von);
    kg = 0;
  }
  einheiten.push({
    datum: tag(tage.gehTag),
    typ: "wandern",
    titel: kg > 0 ? `Wandern ${gehMin} Min · Rucksack ${kg} kg` : `Wandern ${gehMin} Min`,
    beschreibung: [
      "Zügiges Gehen oder Wandern, feste Schuhe, aufrechte Haltung.",
      kg > 0 ? `Rucksack ${kg} kg, eng am Rücken gepackt.` : "Ohne Zusatzgewicht.",
      gelaende ? "Hügeliges Gelände mit Höhenmetern ist jetzt erwünscht." : "Flache bis leicht hügelige, feste Wege.",
      "Druckstellen und Blasen sofort ernst nehmen — im Tagebuch notieren.",
    ].join(" "),
    struktur: wanderStruktur(gehMin, kg, inp.zonen, gelaende),
    erwarteterTrimp: Math.round(gehMin * 0.6 + kg * 3),
    dauerMin: gehMin,
    rucksackKg: kg,
  });
  if (kg > inp.vorwocheRucksackKg) {
    hinweise.push(`Rucksack steigt auf ${kg} kg — dafür bleibt die Gehdauer gleich. Nie zwei Faktoren auf einmal.`);
  }

  /* ---- Ruhetage ---- */
  for (const wt of tage.ruheTage) {
    einheiten.push({
      datum: tag(wt),
      typ: "ruhe",
      titel: "Ruhetag",
      beschreibung: "Frei oder ein lockerer Spaziergang. Erholung ist Teil des Trainings.",
      dauerMin: 0,
    });
  }

  /* ---- Readiness / Budget ---- */
  if (inp.readiness != null && inp.readiness < 35) {
    hinweise.push("Deine Training Readiness ist tief. Einheiten diese Woche lockerer, nicht streichen.");
  }
  const geplanteMin = einheiten.reduce((s, e) => s + e.dauerMin, 0);
  if (geplanteMin > inp.wochenBudgetMin * 1.25) {
    hinweise.push(
      `Der Plan liegt bei ${Math.round(geplanteMin / 6) / 10} h und damit über deinem Budget von ${Math.round(inp.wochenBudgetMin / 6) / 10} h — kürze zuerst die Wanderung.`
    );
  }
  if (v.medizinischAbklaeren) {
    hinweise.push("Bitte die Beschwerden ärztlich oder physiotherapeutisch abklären lassen, bevor Lauf- oder Marschumfang wieder steigen.");
  }

  /* ---- Trainingszeitraum: nichts vor dem Start, nichts ab dem RS-Eintritt ---- */
  const start = PHASEN[0].von;
  const ende = PHASEN[PHASEN.length - 1].bis;
  const imZeitraum = einheiten.filter((e) => e.datum >= start && e.datum < ende);
  if (imZeitraum.length < einheiten.length) {
    hinweise.push(
      tag(0) < start
        ? "Startwoche: Der Plan beginnt am Mittwoch, 11. November — die Tage davor bleiben leer."
        : "Am 15. Februar ist RS-Eintritt — ab dann plant der Hub keine Einheiten mehr."
    );
  }

  return {
    wochenstart: inp.wochenstart,
    phase: { nr: phase.nr, name: phase.name, fokus: phase.fokus, von: phase.von, bis: phase.bis },
    einheiten: imZeitraum.sort((a, b) => a.datum.localeCompare(b.datum) || (a.fest ? -1 : 1)),
    hinweise: [...new Set(hinweise)],
    geplanteMin: imZeitraum.reduce((s, e) => s + e.dauerMin, 0),
  };
}

/* ------------------------------------------------------------------ */
/* Alternativen                                                        */
/* ------------------------------------------------------------------ */

export type AlternativArt = "reduziert" | "alternativ" | "ruhe";

export interface EinheitKurz {
  datum: string;
  typ: string;
  titel: string;
  dauerMin: number;
  fest?: boolean;
  struktur?: WorkoutStruktur | null;
}

/**
 * Alternative zu einer geplanten Einheit. Bestehende Oberkörpereinheiten
 * werden nie umgebaut — nur Intensitätshinweis. Liefert null, wenn keine
 * sinnvolle Alternative existiert (Ruhetag).
 */
export function alternativeFuer(e: EinheitKurz, art: AlternativArt, zonen: HrZonenInput): PlanEinheit | null {
  if (e.typ === "ruhe") return null;
  if (art === "ruhe") {
    return {
      datum: e.datum,
      typ: "ruhe",
      titel: "Ruhetag (eingeschoben)",
      beschreibung: `Statt «${e.titel}»: heute Erholung. Spazieren, trinken, früh schlafen.`,
      dauerMin: 0,
    };
  }
  const min = Math.max(15, Math.round((e.dauerMin * (art === "reduziert" ? 0.7 : 1)) / 5) * 5);
  if (e.fest) {
    return {
      datum: e.datum,
      typ: "kraft_gym",
      titel: `${e.titel} · leichter`,
      beschreibung:
        "Gleiche Übungen, gleiche Reihenfolge — Gewichte rund 10 % tiefer und je einen Satz weniger. Die Routine bleibt, nur die Intensität sinkt.",
      struktur: e.struktur ?? undefined,
      dauerMin: Math.round(e.dauerMin * 0.8),
      fest: true,
    };
  }
  switch (e.typ) {
    case "lauf_z2":
    case "run_walk":
    case "langer_lauf":
    case "intervalle":
      return art === "reduziert"
        ? {
            datum: e.datum,
            typ: "run_walk",
            titel: `Run-Walk kurz ${min} Min`,
            beschreibung: "Kürzer und mit mehr Gehpausen: 3 Min traben, 2 Min gehen. Puls in Zone 2.",
            struktur: runWalk(min, 180, 120, zonen, `Run-Walk kurz ${min} Min`, null),
            dauerMin: min,
            erwarteterTrimp: Math.round(min * 0.8),
          }
        : {
            datum: e.datum,
            typ: "alternativ",
            titel: `Gelenkschonend ${min} Min`,
            beschreibung: "Ergometer, Crosstrainer oder zügiges Gehen statt Laufen — gleiche Dauer, kein Aufprall.",
            struktur: alternativStruktur(min, zonen),
            dauerMin: min,
            erwarteterTrimp: Math.round(min * 0.8),
          };
    case "wandern":
    case "marsch":
      return {
        datum: e.datum,
        typ: art === "reduziert" ? "wandern" : "alternativ",
        titel: art === "reduziert" ? `Wandern kurz ${min} Min · ohne Rucksack` : `Gelenkschonend ${Math.min(45, min)} Min`,
        beschreibung:
          art === "reduziert"
            ? "Kürzere Runde ohne Zusatzgewicht, flache feste Wege."
            : "Statt Wandern: Ergometer oder Crosstrainer locker.",
        struktur: art === "reduziert" ? wanderStruktur(min, 0, zonen, false) : alternativStruktur(Math.min(45, min), zonen),
        dauerMin: art === "reduziert" ? min : Math.min(45, min),
        rucksackKg: 0,
      };
    case "ausdauer_ga":
    case "alternativ":
      return {
        datum: e.datum,
        typ: art === "reduziert" ? "ausdauer_ga" : "alternativ",
        titel: art === "reduziert" ? `Grundlagenausdauer kurz ${min} Min` : `Zügiges Gehen ${min} Min`,
        beschreibung: art === "reduziert" ? "Kürzer, gleich locker." : "Spaziergang in zügigem Tempo statt Gerät.",
        struktur: art === "reduziert" ? gaStruktur(min, zonen) : wanderStruktur(min, 0, zonen, false),
        dauerMin: min,
      };
    case "beine":
      return {
        datum: e.datum,
        typ: "mobility",
        titel: "Mobility statt Beinmodul",
        beschreibung: "Beine heute nicht belasten — stattdessen der Hüft-/Rumpfblock, ruhig und kontrolliert.",
        struktur: mobilityStruktur(MOBILITY_HUEFTE, 12, "Mobility Hüfte 12 Min", 1),
        dauerMin: 12,
      };
    case "mobility": {
      const ids = (e.struktur?.uebungen ?? []).map((u) => u.uebungId).filter((x): x is string => !!x && !!uebung(x));
      return {
        datum: e.datum,
        typ: "mobility",
        titel: "Mobility kurz (8 Min)",
        beschreibung: "Nur die ersten vier Übungen, je ein Satz.",
        struktur: {
          name: "Mobility kurz",
          sport: "mobility",
          uebungen: (ids.length ? ids : MOBILITY_FUSS).slice(0, 4).map((id) => alsKraftUebung(id, { saetze: 1 })),
        },
        dauerMin: 8,
      };
    }
    default:
      return {
        datum: e.datum,
        typ: "alternativ",
        titel: `Gelenkschonend ${min} Min`,
        beschreibung: "Lockere Alternative ohne Aufprall.",
        struktur: alternativStruktur(min, zonen),
        dauerMin: min,
      };
  }
}
