/**
 * RS-Generator (rs-gym) — Joëls Trainingsplanung für die Rekrutenschule.
 *
 * Übernommen aus bien187/garmin-hub-joel (lib/engine/plan.ts, Stand ac8d3c5);
 * die Planungslogik ist UNVERÄNDERT, nur die Typnamen tragen das Präfix
 * „Rs" und am Ende steht ein Adapter auf die gemeinsame Generator-
 * Schnittstelle (lib/engine/plan.ts). Gym-Tage, Rumpf-Tag und Wochenbudget
 * kommen aus der Athletenkonfiguration (training.trainingstage, profil).
 */
import { athlet } from "@/config/athlet";
import type { PlanEinheit, PlanInput, PlanTyp, Wochenplan } from "./ep-bodyweight";

/**
 * Wöchentlicher Plan-Generator — reine, deterministische Funktion.
 *
 * Ausgangslage (Rekrutierung 31.03.2026): Rumpfkraft-Ausdauer und
 * Grundlagenausdauer sind die beiden Schwachstellen, Explosivkraft und
 * Koordination sind solide. Es steht keine benotete Prüfung an — der Plan
 * zielt auf eine breite aerobe Basis, kräftigen Rumpf und Konsistenz über
 * die Wochen bis zur Einrückung.
 *
 * Leitplanken:
 *  - Kraft an festen, konfigurierbaren Tagen (Gym 2×, Rumpf zuhause 1×)
 *  - Läufe sind Richtwerte mit HF-Deckel, kein starrer Laufplan — die
 *    Auswertung kommt aus den Garmin-Daten
 *  - Umfangssteigerung max. +10 %/Woche, jede 4. Woche Entlastung (−30 %)
 *  - ACWR > 1.3 deckelt den Umfang, TSB < −20 kostet eine Laufeinheit
 *  - Müde Beine → die lange Einheit wird gelenkschonend (Velo/Crosstrainer)
 *  - Das Wochenbudget wird gegen die Planminuten geprüft
 */

import { addTage } from "@/lib/format";
import { TrainingsPaces } from "../paces";
import { MuskelId } from "../muscle";
import { WorkoutStruktur } from "@/lib/garmin/workout-types";

export interface RsHrZonen {
  z2: { von: number; bis: number };
  z4: { von: number; bis: number };
  z5: { von: number; bis: number };
}

export type WochentagIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface RsPlanInput {
  /** Montag der zu planenden Woche (ISO) */
  wochenstart: string;
  /** Wochen bis zur Einrückung (aufgerundet) */
  restwochen: number;
  /** fortlaufender Wochenindex seit Trainingsstart (für Entlastungsrhythmus) */
  wochenIndex: number;
  /** Lauf-Minuten der Vorwoche (tatsächlich absolviert) */
  vorwocheLaufMin: number;
  tsb: number | null;
  acwr: number | null;
  /** Rest-Erschöpfung heute, 0–100 pro Muskel */
  muscleState: Partial<Record<MuskelId, number>>;
  readiness: number | null;
  paces: TrainingsPaces | null;
  zonen: RsHrZonen;
  /** Gym-Tage (Geräte), konfigurierbar */
  gymTage: WochentagIndex[];
  /** Rumpf-Tag zuhause, konfigurierbar */
  coreTag: WochentagIndex;
  /** Wochenbudget in Minuten */
  wochenBudgetMin: number;
}

export type RsPlanTyp =
  | "lauf_z2"
  | "run_walk"
  | "langer_lauf"
  | "intervalle"
  | "marsch"
  | "alternativ"
  | "kraft_gym"
  | "kraft_core"
  | "ruhe";

export interface RsPlanEinheit {
  datum: string;
  typ: RsPlanTyp;
  titel: string;
  beschreibung: string;
  struktur?: WorkoutStruktur;
  erwarteterTrimp?: number;
  /** geplante Dauer in Minuten — Basis für die Budget-Anzeige */
  dauerMin: number;
}

export interface RsPhase {
  nr: 1 | 2 | 3 | 4;
  name: string;
  fokus: string;
}

export interface RsWochenplan {
  wochenstart: string;
  phase: RsPhase;
  einheiten: RsPlanEinheit[];
  hinweise: string[];
  /** Summe der geplanten Minuten */
  geplanteMin: number;
}

/* ------------------------------------------------------------------ */
/* Phasen                                                              */
/* ------------------------------------------------------------------ */

interface RsPhasenVorgabe extends RsPhase {
  /** Zielminuten mittlerer Dauerlauf */
  dauerlaufMin: number;
  /** Zielminuten lange Einheit */
  langMin: number;
  /** Minuten Rumpf-Einheit zuhause */
  coreMin: number;
  /** Läufe mit Gehpausen strukturieren */
  runWalk: boolean;
  /** Rucksackmärsche einplanen */
  marsch: boolean;
}

/**
 * RsPhase aus den Restwochen ableiten (nicht aus dem Kalender), damit sich
 * alles mitverschiebt, wenn das Einrückungsdatum geändert wird.
 */
export function phasenVorgabe(restwochen: number): RsPhasenVorgabe {
  if (restwochen > 19) {
    return {
      nr: 1,
      name: "Basis",
      fokus:
        "Langsam laufen lernen und dranbleiben. Gehpausen sind ausdrücklich erlaubt.",
      dauerlaufMin: 32,
      langMin: 45,
      coreMin: 22,
      runWalk: true,
      marsch: false,
    };
  }
  if (restwochen > 9) {
    return {
      nr: 2,
      name: "Aufbau",
      fokus:
        "Läufe werden länger und laufen durch. Rumpf-Haltezeiten steigen, Liegestütze kommen dazu.",
      dauerlaufMin: 38,
      langMin: 58,
      coreMin: 28,
      runWalk: false,
      marsch: false,
    };
  }
  if (restwochen > 2) {
    return {
      nr: 3,
      name: "Militärspezifisch",
      fokus:
        "Rucksackmärsche und Rumpf in Testform kommen dazu, die Laufbasis wird gehalten.",
      dauerlaufMin: 40,
      langMin: 70,
      coreMin: 32,
      runWalk: false,
      marsch: true,
    };
  }
  return {
    nr: 4,
    name: "Einrücken",
    fokus: "Umfang zurückfahren, erholt und ohne Restmüdigkeit einrücken.",
    dauerlaufMin: 30,
    langMin: 40,
    coreMin: 20,
    runWalk: false,
    marsch: false,
  };
}

/* ------------------------------------------------------------------ */
/* Tagesverteilung                                                     */
/* ------------------------------------------------------------------ */

export interface Tagesverteilung {
  dauerlaufTag: WochentagIndex;
  langerTag: WochentagIndex;
  ruheTage: WochentagIndex[];
}

/** Zirkuläre Distanz zweier Wochentage (0–3) */
function abstand(a: number, b: number): number {
  const d = Math.abs(a - b);
  return Math.min(d, 7 - d);
}

/**
 * Verteilt die beiden Laufeinheiten auf die Tage, die nicht durch Kraft
 * belegt sind: lange Einheit bevorzugt aufs Wochenende, der Dauerlauf so
 * weit wie möglich davon entfernt.
 */
export function verteileTage(
  gymTage: WochentagIndex[],
  coreTag: WochentagIndex
): Tagesverteilung {
  const belegt = new Set<number>([...gymTage, coreTag]);
  const frei = ([0, 1, 2, 3, 4, 5, 6] as WochentagIndex[]).filter(
    (d) => !belegt.has(d)
  );

  // Ohne freie Tage kollidiert der Lauf zwangsläufig — dann Di/Sa nehmen.
  if (frei.length === 0) {
    return { dauerlaufTag: 1, langerTag: 5, ruheTage: [] };
  }

  const langPrio: WochentagIndex[] = [5, 6, 4, 1, 2, 0, 3];
  const langerTag = langPrio.find((d) => frei.includes(d)) ?? frei[0];

  const uebrig = frei.filter((d) => d !== langerTag);
  const dauerlaufTag =
    uebrig.length === 0
      ? langerTag
      : uebrig.reduce((best, d) =>
          abstand(d, langerTag) > abstand(best, langerTag) ? d : best
        );

  return {
    dauerlaufTag,
    langerTag,
    ruheTage: frei.filter((d) => d !== langerTag && d !== dauerlaufTag),
  };
}

/* ------------------------------------------------------------------ */
/* Struktur-Bausteine                                                  */
/* ------------------------------------------------------------------ */

export function z2Lauf(min: number, zonen: RsHrZonen, name: string): WorkoutStruktur {
  return {
    name,
    sport: "laufen",
    schritte: [
      {
        art: "aufwaermen",
        dauerTyp: "zeit",
        dauerWert: 300,
        notiz: "Zügig gehen bis leicht traben",
      },
      {
        art: "intervall",
        dauerTyp: "zeit",
        dauerWert: Math.max(300, (min - 10) * 60),
        ziel: { typ: "hr", vonBpm: zonen.z2.von, bisBpm: zonen.z2.bis },
        notiz: `Puls unter ${zonen.z2.bis} halten — lieber langsamer als geplant`,
      },
      { art: "auslaufen", dauerTyp: "zeit", dauerWert: 300, notiz: "Auslaufen oder gehen" },
    ],
  };
}

/**
 * Run-Walk: Laufblöcke mit festen Gehpausen. Bei hohem Körpergewicht die
 * gelenkschonendste Art, Laufumfang aufzubauen — kein Rückschritt.
 */
function runWalk(
  min: number,
  laufS: number,
  gehS: number,
  zonen: RsHrZonen,
  name: string
): WorkoutStruktur {
  const netto = Math.max(1, min - 10) * 60;
  const runden = Math.max(3, Math.round(netto / (laufS + gehS)));
  return {
    name,
    sport: "laufen",
    schritte: [
      { art: "aufwaermen", dauerTyp: "zeit", dauerWert: 300, notiz: "Zügig gehen" },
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
            notiz: "Locker traben, Unterhaltungstempo",
          },
          { art: "erholung", dauerTyp: "zeit", dauerWert: gehS, notiz: "Gehen, Puls sinken lassen" },
        ],
      },
      { art: "auslaufen", dauerTyp: "zeit", dauerWert: 300, notiz: "Ausgehen" },
    ],
  };
}

function marschStruktur(min: number, kg: number, zonen: RsHrZonen): WorkoutStruktur {
  return {
    name: `Marsch ${min} Min · ${kg} kg`,
    sport: "laufen",
    schritte: [
      { art: "aufwaermen", dauerTyp: "zeit", dauerWert: 300, notiz: "Ohne Last einlaufen, dann Rucksack auf" },
      {
        art: "intervall",
        dauerTyp: "zeit",
        dauerWert: Math.max(600, (min - 10) * 60),
        ziel: { typ: "hr", vonBpm: zonen.z2.von, bisBpm: zonen.z4.von },
        notiz: `${kg} kg, zügiges Marschtempo, aufrechte Haltung`,
      },
      { art: "auslaufen", dauerTyp: "zeit", dauerWert: 300, notiz: "Last ab, locker ausgehen" },
    ],
  };
}

function gymBrustBeine(): WorkoutStruktur {
  return {
    name: "Gym: Brust, Trizeps, Beine, Schultern",
    sport: "kraft",
    uebungen: [
      { name: "Bankdrücken oder Chest Press", saetze: 3, wdh: 10 },
      { name: "Schulterdrücken", saetze: 3, wdh: 10 },
      { name: "Legpress", saetze: 3, wdh: 12 },
      { name: "Leg Extension", saetze: 3, wdh: 12 },
      { name: "Trizeps am Kabel", saetze: 3, wdh: 12 },
      { name: "Plank", saetze: 3, dauerS: 40, notiz: "Rumpf-Finisher, 10–15 Min gesamt" },
      { name: "Seitstütz pro Seite", saetze: 2, dauerS: 30, notiz: "Rumpf-Finisher" },
    ],
  };
}

function gymRueckenBizeps(): WorkoutStruktur {
  return {
    name: "Gym: Rücken, Bizeps",
    sport: "kraft",
    uebungen: [
      { name: "Latzug", saetze: 4, wdh: 10, notiz: "Vorstufe zum Klimmzug" },
      { name: "Rudern am Kabel", saetze: 3, wdh: 10 },
      { name: "Rumänisches Kreuzheben", saetze: 3, wdh: 10, notiz: "Rücken gerade, Gewicht moderat" },
      { name: "Rückenstrecker (Extension)", saetze: 3, wdh: 12 },
      { name: "Bizeps-Curls", saetze: 3, wdh: 12 },
    ],
  };
}

function coreEinheit(
  min: number,
  plankZielS: number,
  liegestuetzZiel: number,
  phaseNr: number
): WorkoutStruktur {
  const uebungen = [
    {
      name: "Plank (Unterarmstütz)",
      saetze: 3,
      dauerS: plankZielS,
      notiz: "Gerade Linie Kopf–Ferse, nicht ins Hohlkreuz",
    },
    {
      name: "Seitstütz pro Seite",
      saetze: 3,
      dauerS: Math.round(plankZielS * 0.7),
      notiz: "Beide Seiten, Hüfte oben halten",
    },
    {
      name: "Liegestütze",
      saetze: 4,
      wdh: liegestuetzZiel,
      notiz: "Wenn zu schwer: Hände erhöht oder auf den Knien — Form geht vor Zahl",
    },
    {
      name: "Beinheben liegend",
      saetze: 3,
      wdh: 12,
      notiz: "Unterer Rücken bleibt am Boden",
    },
    {
      name: "Superman / Rückenstrecken am Boden",
      saetze: 3,
      dauerS: 25,
      notiz: "Gegenspieler zum Bauch, nicht weglassen",
    },
  ];
  if (phaseNr >= 3) {
    uebungen.push({
      name: "Globaltest-Haltung auf Zeit",
      saetze: 2,
      dauerS: plankZielS,
      notiz: "In der Testform der Rekrutierung, saubere Position bis zum Abbruch",
    });
  }
  return { name: `Rumpf zuhause (${min} Min)`, sport: "kraft", uebungen };
}

/* ------------------------------------------------------------------ */
/* Generator                                                           */
/* ------------------------------------------------------------------ */

export function generiereRsWochenplan(inp: RsPlanInput): RsWochenplan {
  const hinweise: string[] = [];
  const einheiten: RsPlanEinheit[] = [];
  const tag = (i: number) => addTage(inp.wochenstart, i); // 0 = Mo
  const v = phasenVorgabe(inp.restwochen);
  const verteilung = verteileTage(inp.gymTage, inp.coreTag);

  /* ---- Umfangssteuerung ---- */
  const basisZiel = v.dauerlaufMin + v.langMin;
  let zielLaufMin = basisZiel;

  // Steigerung an das tatsächlich Absolvierte koppeln (max. +10 %), aber
  // nicht ins Bodenlose fallen, wenn eine Woche ausgefallen ist.
  if (inp.vorwocheLaufMin > 0) {
    const deckel = Math.max(basisZiel * 0.6, inp.vorwocheLaufMin * 1.1);
    zielLaufMin = Math.min(zielLaufMin, deckel);
  }

  const istEntlastung = inp.wochenIndex > 0 && inp.wochenIndex % 4 === 3;
  if (istEntlastung) {
    zielLaufMin *= 0.7;
    hinweise.push(
      "Entlastungswoche: Umfang −30 %. Der Fortschritt entsteht in der Erholung, nicht im Training."
    );
  }

  if (inp.acwr != null && inp.acwr > 1.3 && inp.vorwocheLaufMin > 0) {
    zielLaufMin = Math.min(zielLaufMin, inp.vorwocheLaufMin);
    hinweise.push(
      `Die Belastung ist zuletzt schnell gestiegen (ACWR ${inp.acwr.toFixed(2)}) — diese Woche gleich viel statt mehr.`
    );
  }

  const extraRuhetag = inp.tsb != null && inp.tsb < -20;
  if (extraRuhetag) {
    hinweise.push(
      "Deine Form-Bilanz ist deutlich im Minus — der mittlere Lauf entfällt und die lange Einheit wird kürzer."
    );
  }

  const beineMuede =
    (inp.muscleState.quadrizeps ?? 0) >= 60 || (inp.muscleState.waden ?? 0) >= 60;

  // Aufteilung: die lange Einheit bekommt ~60 % des Laufumfangs
  const langMin = Math.round(
    (zielLaufMin * 0.6 * (extraRuhetag ? 0.75 : 1)) / 5
  ) * 5;
  const dauerlaufMin = Math.round((zielLaufMin * 0.4) / 5) * 5;

  /* ---- Zielwerte Rumpf/Liegestütze: über die Restwochen steigern ---- */
  const plankZielS = 35 + Math.round(Math.max(0, 27 - inp.restwochen) * 1.5);
  const liegestuetzZiel = 6 + Math.floor(Math.max(0, 27 - inp.restwochen) / 3);

  /* ---- Kraft: Gym-Tage ---- */
  const gymTemplates = [gymBrustBeine, gymRueckenBizeps];
  inp.gymTage.forEach((wt, i) => {
    const template = gymTemplates[i % gymTemplates.length];
    const istErsterTag = i % gymTemplates.length === 0;
    einheiten.push({
      datum: tag(wt),
      typ: "kraft_gym",
      titel: istErsterTag
        ? "Gym: Brust, Trizeps, Beine, Schultern"
        : "Gym: Rücken, Bizeps",
      beschreibung: istErsterTag
        ? "Bestehende Routine. Zum Schluss 10–15 Min Rumpf dranhängen — das ist der günstigste Zusatznutzen der Woche."
        : "Zugbewegungen und hintere Kette. Latzug als Vorstufe zum Klimmzug.",
      struktur: template(),
      erwarteterTrimp: 40,
      dauerMin: 70,
    });
  });

  /* ---- Kraft: Rumpf-Tag zuhause (Schwerpunkt) ---- */
  einheiten.push({
    datum: tag(inp.coreTag),
    typ: "kraft_core",
    titel: `Rumpf zuhause · Schwerpunkt (${v.coreMin} Min)`,
    beschreibung: `Der wichtigste Tag der Woche: Rumpfkraft ist die grösste Baustelle. Ohne Geräte machbar. Plank-Ziel ${plankZielS} s, Liegestütze ${liegestuetzZiel}× pro Satz.`,
    struktur: coreEinheit(v.coreMin, plankZielS, liegestuetzZiel, v.nr),
    erwarteterTrimp: 25,
    dauerMin: v.coreMin,
  });

  /* ---- Mittlerer Lauf ---- */
  if (!extraRuhetag) {
    if (v.runWalk) {
      einheiten.push({
        datum: tag(verteilung.dauerlaufTag),
        typ: "run_walk",
        titel: `Run-Walk ${dauerlaufMin} Min`,
        beschreibung: `4 Min traben, 1 Min gehen — im Wechsel. Puls unter ${inp.zonen.z2.bis} halten. Gehpausen sind Teil des Plans, nicht das Eingeständnis einer Niederlage.`,
        struktur: runWalk(
          dauerlaufMin,
          240,
          60,
          inp.zonen,
          `Run-Walk ${dauerlaufMin} Min`
        ),
        erwarteterTrimp: Math.round(dauerlaufMin * 0.9),
        dauerMin: dauerlaufMin,
      });
    } else {
      einheiten.push({
        datum: tag(verteilung.dauerlaufTag),
        typ: "lauf_z2",
        titel: `Ruhiger Dauerlauf ${dauerlaufMin} Min`,
        beschreibung: `Durchgehend locker, Puls ${inp.zonen.z2.von}–${inp.zonen.z2.bis}. Wenn der Puls davonläuft: Tempo raus oder kurz gehen.`,
        struktur: z2Lauf(dauerlaufMin, inp.zonen, `Dauerlauf ${dauerlaufMin} Min`),
        erwarteterTrimp: Math.round(dauerlaufMin * 1.0),
        dauerMin: dauerlaufMin,
      });
    }
  } else {
    einheiten.push({
      datum: tag(verteilung.dauerlaufTag),
      typ: "ruhe",
      titel: "Ruhetag (eingeschoben)",
      beschreibung: "Spazieren, früh schlafen, trinken. Die Woche ist dadurch nicht verloren.",
      dauerMin: 0,
    });
  }

  /* ---- Lange Einheit ---- */
  const istMarschWoche = v.marsch && inp.restwochen % 2 === 0;
  if (beineMuede) {
    einheiten.push({
      datum: tag(verteilung.langerTag),
      typ: "alternativ",
      titel: `Gelenkschonend ${langMin} Min`,
      beschreibung:
        "Beine sind noch belastet — heute Velo, Crosstrainer oder Schwimmen statt Laufen. Gleiche Dauer, gleiche aerobe Wirkung, deutlich weniger Aufprall.",
      erwarteterTrimp: Math.round(langMin * 0.8),
      dauerMin: langMin,
    });
    hinweise.push(
      "Quadrizeps oder Waden sind noch stark belastet — die lange Einheit ist auf gelenkschonend umgestellt."
    );
  } else if (istMarschWoche) {
    const kg = Math.min(15, 8 + Math.floor((27 - inp.restwochen) / 6) * 2);
    einheiten.push({
      datum: tag(verteilung.langerTag),
      typ: "marsch",
      titel: `Rucksackmarsch ${langMin} Min · ${kg} kg`,
      beschreibung: `Zügiges Marschtempo mit ${kg} kg im Rucksack. Feste Schuhe, Blasen ernst nehmen, Last eng am Rücken packen.`,
      struktur: marschStruktur(langMin, kg, inp.zonen),
      erwarteterTrimp: Math.round(langMin * 1.0),
      dauerMin: langMin,
    });
  } else if (v.runWalk) {
    einheiten.push({
      datum: tag(verteilung.langerTag),
      typ: "run_walk",
      titel: `Lange Einheit ${langMin} Min (Run-Walk)`,
      beschreibung:
        "5 Min traben, 1 Min gehen. Die Dauer zählt, nicht das Tempo — das ist die Einheit, die die Grundlage baut.",
      struktur: runWalk(langMin, 300, 60, inp.zonen, `Run-Walk lang ${langMin} Min`),
      erwarteterTrimp: Math.round(langMin * 0.95),
      dauerMin: langMin,
    });
  } else {
    einheiten.push({
      datum: tag(verteilung.langerTag),
      typ: "langer_lauf",
      titel: `Langer Lauf ${langMin} Min`,
      beschreibung: `Gleichmässig locker in Z2 (${inp.zonen.z2.von}–${inp.zonen.z2.bis}). Dauer wichtiger als Pace.`,
      struktur: z2Lauf(langMin, inp.zonen, `Langer Lauf ${langMin} Min`),
      erwarteterTrimp: Math.round(langMin * 1.05),
      dauerMin: langMin,
    });
  }

  /* ---- Ruhetage ---- */
  for (const wt of verteilung.ruheTage) {
    einheiten.push({
      datum: tag(wt),
      typ: "ruhe",
      titel: "Ruhetag",
      beschreibung: "Frei oder ein lockerer Spaziergang. Erholung ist Teil des Trainings.",
      dauerMin: 0,
    });
  }

  /* ---- Readiness ---- */
  if (inp.readiness != null && inp.readiness < 35) {
    hinweise.push(
      "Deine Training Readiness ist tief. Nimm die Läufe diese Woche noch etwas lockerer, statt sie zu streichen."
    );
  }

  /* ---- Budget ---- */
  const geplanteMin = einheiten.reduce((s, e) => s + e.dauerMin, 0);
  if (geplanteMin > inp.wochenBudgetMin * 1.1) {
    hinweise.push(
      `Der Plan liegt bei ${Math.round(geplanteMin / 6) / 10} h und damit über deinem Budget von ${Math.round(inp.wochenBudgetMin / 6) / 10} h — kürze zuerst die lange Einheit.`
    );
  }

  /* ---- Phasen-Leitsatz ---- */
  if (v.nr === 1) {
    hinweise.push(
      "Leitsatz dieser RsPhase: langsamer laufen, als es sich richtig anfühlt. Das Tempo bei gleichem Puls kommt von allein."
    );
  }

  return {
    wochenstart: inp.wochenstart,
    phase: { nr: v.nr, name: v.name, fokus: v.fokus },
    einheiten: einheiten.sort((a, b) => a.datum.localeCompare(b.datum)),
    hinweise,
    geplanteMin,
  };
}


/* ------------------------------------------------------------------ */
/* Adapter auf die gemeinsame Generator-Schnittstelle                  */
/* ------------------------------------------------------------------ */

/** Gemeinsame Eingabe → Joëls Eingabe; Ausgabe → gemeinsames Format */
export function generiereWochenplan(inp: PlanInput): Wochenplan {
  const t = athlet.training.trainingstage;
  const rumpfTag = t.rumpfTag;
  if (rumpfTag == null) throw new Error("rs-gym braucht training.trainingstage.rumpfTag");
  const plan = generiereRsWochenplan({
    wochenstart: inp.wochenstart,
    restwochen: inp.restwochen,
    wochenIndex: inp.wochenIndex,
    vorwocheLaufMin: inp.vorwocheLaufMin,
    tsb: inp.tsb,
    acwr: inp.acwr,
    muscleState: inp.muscleState,
    readiness: inp.readiness,
    paces: inp.paces,
    zonen: inp.zonen,
    gymTage: t.feste as WochentagIndex[],
    coreTag: rumpfTag as WochentagIndex,
    wochenBudgetMin: Math.round(athlet.profil.wochenBudgetH * 60),
  });
  return {
    wochenstart: plan.wochenstart,
    phaseNr: plan.phase.nr,
    // dauerMin dient nur Joëls Budget-Hinweis; gespeichert wird die Struktur
    einheiten: plan.einheiten.map((e): PlanEinheit => ({
      datum: e.datum,
      typ: e.typ as PlanTyp,
      titel: e.titel,
      beschreibung: e.beschreibung,
      struktur: e.struktur,
      erwarteterTrimp: e.erwarteterTrimp,
    })),
    hinweise: plan.hinweise,
  };
}

/** Kein Taper: Die RS hat keine benotete Prüfung (Einrücken = Phase 4 „Einrücken") */
export function wendeTaperAn(einheiten: PlanEinheit[]): { einheiten: PlanEinheit[]; hinweise: string[] } {
  return { einheiten, hinweise: [] };
}

export function erzwingeTaperGrenzen(einheiten: PlanEinheit[]): PlanEinheit[] {
  return einheiten;
}
