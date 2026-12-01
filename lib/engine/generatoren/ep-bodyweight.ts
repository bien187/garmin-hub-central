/**
 * Wöchentlicher Plan-Generator (Jere-Edition) — reine, deterministische Funktion.
 *
 * Statt eines festen Wochenskeletts (Gym Mo/Do/So) arbeitet der Generator mit
 * einem PRIORISIERTEN EINHEITEN-POOL und verteilt ihn flexibel auf die Tage:
 *
 *  1. Pool nach Phase: Liegestütze, Rumpf im Sekundentakt, Qualitätslauf,
 *     Z2-Lauf, Dauerlauf bzw. Lastmarsch (nur mit bestätigtem Gewicht),
 *     Beine, Rücken/Schultern. Prioritäten folgen den EP-Schwächen (Note der
 *     letzten Benchmarks); fehlende Benchmarks → Benchmark-Test.
 *  2. Wochenumfang: Phase 1: 5, Phase 2: 6, Phase 3: 5 Einheiten,
 *     Entlastung 4; TSB < −20 bzw. ACWR > 1.3 → je eine Einheit weniger.
 *  3. Bereits erledigte, verpasste und ungeplante Einheiten der Woche werden
 *     verrechnet: Verpasstes wird NICHT nachgeholt (kein Zusatztraining) —
 *     höchstens ersetzt es eine weniger wichtige noch offene Einheit.
 *  4. Tagesauswahl: nur Tage ab heute mit eingetragener Zeit (≥ 25 Min),
 *     max. eine Einheit pro Tag, harte Einheiten ≥ 48 h auseinander, kein
 *     gleicher Kraftfokus an Folgetagen, max. 3 Trainingstage in Folge,
 *     Muskel-Ermüdung ≥ 60 % sperrt die nächsten 24 h für diese Muskeln,
 *     Readiness-Ampel heute rot → nur locker, gelb → nichts Hartes.
 *  5. Jede Einheit ≤ 45 Min (bzw. ≤ verfügbare Zeit des Tages) — die Dauer
 *     wird aus Sätzen, Wiederholungen, Pausen, Wechseln, Warm-up und
 *     Cool-down berechnet (lib/engine/dauer.ts) und hart gekappt.
 *  6. Ab TAPER_START gilt pro Tag `taperRegelFuerTag` (lib/engine/taper.ts);
 *     die EP-Tage sind fixe Einträge.
 */

import { addTage, formatDatumKurz, montagVon, tageDiff } from "@/lib/format";
import { berechneNote, EP_DISZIPLINEN, type DisziplinId } from "@/lib/ep/disziplinen";
import { TrainingsPaces } from "../paces";
import { MuskelId } from "../muscle";
import { WorkoutStruktur } from "@/lib/garmin/workout-types";
import {
  EP_DATUM,
  EP_TAG_2,
  LETZTE_BEINEINHEIT,
  LETZTE_INTENSITAET,
  LETZTER_RUMPF_TAG,
  LETZTER_ZIELTEMPO_LAUF,
  SPAZIER_TAG,
  TAPER_START,
  istEpTag,
} from "@/lib/ep/konstanten";
import { istLaufTyp, minutenAusTitel, passtZurRegel, taperRegelFuerTag, type TaperRegel } from "../taper";
import { einheitDauerMin, kuerzeAuf, MAX_EINHEIT_MIN } from "../dauer";
import {
  beinEinheit,
  benchmarkTestEinheit,
  BW_UEBUNGEN,
  epLiegestuetzArbeitswert,
  liegestuetzEinheit,
  muskelnDerEinheit,
  probeEpKraftEinheit,
  rueckenEinheit,
  rumpfEinheit,
  type Phasenstufe,
} from "../bodyweight";
import {
  AUSGANGSWERTE_STANDARD,
  AUSRUESTUNG_KEINE,
  type Ausgangswerte,
  type Ausruestung,
} from "@/lib/profil-typen";
import type { Ampel } from "../readiness";
import { rennradDauerAm, WOCHENTAG_KURZ, type RennradMuster } from "../rennrad";

export interface HrZonenInput {
  z2: { von: number; bis: number };
  z4: { von: number; bis: number };
  z5: { von: number; bis: number };
}

/** Bereits vorhandener Eintrag der Woche (erledigt, verpasst, übertragen oder fix) */
export interface BisherigerEintrag {
  datum: string;
  typ: string;
  titel: string;
  status: string; // geplant | gepusht | absolviert | verpasst
}

export interface PlanInput {
  /** Montag der zu planenden Woche (ISO) */
  wochenstart: string;
  phaseNr: 1 | 2 | 3 | 4;
  /** Wochen bis zur EP (aufgerundet) */
  restwochen: number;
  /** fortlaufender Wochenindex seit PLAN_START (Wechsel Intervall/Schwelle) */
  wochenIndex: number;
  /** Lauf-Minuten der Vorwoche (tatsächlich absolviert) */
  vorwocheLaufMin: number;
  tsb: number | null;
  acwr: number | null;
  /** Rest-Erschöpfung heute, 0–100 pro Muskel (Body-Map, 16 Gruppen) */
  muscleState: Partial<Record<MuskelId, number>>;
  /** aktuelle Benchmarks (letzte Werte) — nur echte Messungen */
  benchmarks: {
    klimmzuege?: number;
    liegestuetze?: number;
    rumpfSeitlichS?: number;
    rumpfDorsalS?: number;
    /** Marsch 5 km mit 20 kg, Sekunden */
    lastlaufS?: number;
    /** Alter der letzten Messung in Tagen je Disziplin */
    alterTage?: Partial<Record<DisziplinId, number>>;
  };
  /** Training Readiness heute (0–100) */
  readiness: number | null;
  paces: TrainingsPaces | null;
  zonen: HrZonenInput;
  /** zuletzt verwendetes Marschgewicht (kg), 0 = noch keins */
  letztesLastKg: number;

  /* ---- Jere: flexible Tage, Ausrüstung, Neubewertung ---- */
  /** Erster planbarer Tag (Standard: Wochenstart). Tage davor bleiben unangetastet. */
  heute?: string;
  /** Verfügbare Minuten je Datum. Fehlt ein Tag → 45 Min (flexibel). 0 = keine Zeit. */
  verfuegbarMin?: Record<string, number>;
  ausruestung?: Ausruestung;
  ausgangswerte?: Ausgangswerte;
  /** Einträge der Woche, die bestehen bleiben (vergangen, erledigt, auf der Uhr) */
  bisher?: BisherigerEintrag[];
  /** Tage, an denen nichts Neues geplant werden darf (Eintrag liegt auf der Uhr o. ä.) */
  belegt?: string[];
  /** ungeplante Aktivitäten dieser Woche vor `heute` */
  ungeplant?: { datum: string; istLauf: boolean; istKraft: boolean }[];
  /** Bereitschafts-Ampel von heute (Readiness, Body Battery, HRV, Schlaf) */
  readinessAmpel?: Ampel;
  /** Entlastungswoche (Umfang −30 %), aus lib/ep/phasen.ts */
  entlastung?: boolean;
  /** Schätzung 5 km mit 20 kg aus dem Laufmodell (s) — nur zur Priorisierung */
  marschSchaetzungS?: number | null;
  /**
   * Rennrad-Gewohnheit (erkannt aus vergangenen Fahrten, lib/engine/rennrad.ts).
   * null/fehlend = kein Rennrad im Plan (Schalter aus oder kein Muster).
   */
  rennrad?: { muster: RennradMuster; z2: { von: number; bis: number } } | null;
  /** Rennrad-Plan: Rad-Pulszonen aus Garmin (z1–z5) */
  radZonen?: import("../rad-training").RadZonen;
  /** Rennrad-Plan: FTP in Watt, nur wenn von Jere eingetragen */
  ftpW?: number | null;
}

export type PlanTyp =
  | "lauf_z2"
  | "intervalle"
  | "huegel_intervalle"
  | "langer_lauf"
  | "lastlauf"
  | "kraft"
  | "klimmzuege"
  | "liegestuetze"
  | "rumpf"
  | "gtg"
  | "probe_ep"
  | "ruhe"
  /** fixer EP-Tag, nie an Garmin, nie vom Generator überschrieben */
  | "ep"
  /** Rennradfahrt an üblichen Tagen (ersetzt eine lockere Laufeinheit) — ep-bodyweight */
  | "rennrad"
  /* rs-gym (Joël): Run-Walk, Rucksackmarsch, gelenkschonende Alternative, Gym, Rumpf zuhause */
  | "run_walk"
  | "marsch"
  | "alternativ"
  | "kraft_gym"
  | "kraft_core"
  /** harte Rad-Einheit (Sweet Spot, Schwelle, VO2max, Sprints) — Rennrad-Ausrichtung (Jere) */
  | "rad_intervalle";

export interface PlanEinheit {
  datum: string;
  typ: PlanTyp;
  titel: string;
  beschreibung: string;
  struktur?: WorkoutStruktur;
  erwarteterTrimp?: number;
}

export interface Wochenplan {
  wochenstart: string;
  phaseNr: number;
  einheiten: PlanEinheit[];
  hinweise: string[];
}

/** Kürzeste sinnvolle Einheit — Tage mit weniger Zeit bleiben frei */
export const MIN_SLOT_MIN = 25;
/** Standard, wenn für einen Tag nichts eingetragen ist */
export const STANDARD_VERFUEGBAR_MIN = 45;

/* ------------------------------------------------------------------ */
/* Lauf-Bausteine                                                      */
/* ------------------------------------------------------------------ */

/** Auch von der laufenden Plan-Anpassung genutzt (abgeschwächte Einheiten) */
export function z2Lauf(min: number, zonen: HrZonenInput, name: string): WorkoutStruktur {
  return {
    name,
    sport: "laufen",
    schritte: [
      { art: "aufwaermen", dauerTyp: "zeit", dauerWert: 600, notiz: "Locker einlaufen" },
      {
        art: "intervall",
        dauerTyp: "zeit",
        dauerWert: Math.max(0, min - 15) * 60,
        ziel: { typ: "hr", vonBpm: zonen.z2.von, bisBpm: zonen.z2.bis },
        notiz: "Strikt Z2 — locker, du kannst dabei sprechen",
      },
      { art: "auslaufen", dauerTyp: "zeit", dauerWert: 300 },
    ],
  };
}

function intervalle(
  anzahl: number,
  dauerS: number,
  pauseS: number,
  zonen: HrZonenInput,
  paces: TrainingsPaces | null,
  name: string,
  einS = 900,
  ausS = 600
): WorkoutStruktur {
  return {
    name,
    sport: "laufen",
    schritte: [
      { art: "aufwaermen", dauerTyp: "zeit", dauerWert: einS, notiz: "Einlaufen + Steigerungen" },
      {
        art: "wiederholung",
        dauerTyp: "offen",
        wiederholungen: anzahl,
        schritte: [
          {
            art: "intervall",
            dauerTyp: "zeit",
            dauerWert: dauerS,
            ziel: paces
              ? { typ: "pace", vonSproKm: paces.intervall * 1.03, bisSproKm: paces.intervall * 0.97 }
              : { typ: "hr", vonBpm: zonen.z5.von, bisBpm: zonen.z5.bis },
            notiz: "Z5 / VO2max",
          },
          { art: "erholung", dauerTyp: "zeit", dauerWert: pauseS, notiz: "Trab-Pause" },
        ],
      },
      { art: "auslaufen", dauerTyp: "zeit", dauerWert: ausS },
    ],
  };
}

function schwelle(zonen: HrZonenInput, paces: TrainingsPaces | null): WorkoutStruktur {
  return {
    name: "Schwelle 3×8 Min Z4",
    sport: "laufen",
    schritte: [
      { art: "aufwaermen", dauerTyp: "zeit", dauerWert: 600, notiz: "Einlaufen + 3 Steigerungen" },
      {
        art: "wiederholung",
        dauerTyp: "offen",
        wiederholungen: 3,
        schritte: [
          {
            art: "intervall",
            dauerTyp: "zeit",
            dauerWert: 480,
            ziel: paces
              ? { typ: "pace", vonSproKm: paces.schwelle * 1.02, bisSproKm: paces.schwelle * 0.98 }
              : { typ: "hr", vonBpm: zonen.z4.von, bisBpm: zonen.z4.bis },
            notiz: "Schwelle (Z4) — kontrolliert hart, gleichmässig",
          },
          { art: "erholung", dauerTyp: "zeit", dauerWert: 120, notiz: "Locker traben" },
        ],
      },
      { art: "auslaufen", dauerTyp: "zeit", dauerWert: 300 },
    ],
  };
}

function kilometerIntervalle(anzahl: number, zonen: HrZonenInput, paces: TrainingsPaces | null): WorkoutStruktur {
  return {
    name: `${anzahl}×1 km Zieltempo`,
    sport: "laufen",
    schritte: [
      { art: "aufwaermen", dauerTyp: "zeit", dauerWert: 720, notiz: "Einlaufen + Steigerungen" },
      {
        art: "wiederholung",
        dauerTyp: "offen",
        wiederholungen: anzahl,
        schritte: [
          {
            art: "intervall",
            dauerTyp: "distanz",
            dauerWert: 1000,
            ziel: paces
              ? { typ: "pace", vonSproKm: paces.rennpace5k * 1.02, bisSproKm: paces.rennpace5k * 0.98 }
              : { typ: "hr", vonBpm: zonen.z4.von, bisBpm: zonen.z5.bis },
            notiz: "5-km-Renntempo",
          },
          { art: "erholung", dauerTyp: "zeit", dauerWert: 90 },
        ],
      },
      { art: "auslaufen", dauerTyp: "zeit", dauerWert: 360 },
    ],
  };
}

function fuenfKmAufZeit(zonen: HrZonenInput, paces: TrainingsPaces | null, titel: string): WorkoutStruktur {
  return {
    name: titel,
    sport: "laufen",
    schritte: [
      { art: "aufwaermen", dauerTyp: "zeit", dauerWert: 600, notiz: "Einlaufen + 3 Steigerungen" },
      {
        art: "intervall",
        dauerTyp: "distanz",
        dauerWert: 5000,
        ziel: paces
          ? { typ: "pace", vonSproKm: paces.rennpace5k * 1.03, bisSproKm: paces.rennpace5k * 0.97 }
          : { typ: "hr", vonBpm: zonen.z4.von, bisBpm: zonen.z5.bis },
        notiz: "5 km so schnell wie gleichmässig möglich — Zeit festhalten",
      },
      { art: "auslaufen", dauerTyp: "zeit", dauerWert: 300 },
    ],
  };
}

function dauerlauf(min: number, zonen: HrZonenInput): WorkoutStruktur {
  return {
    name: `Dauerlauf ${min} Min`,
    sport: "laufen",
    schritte: [
      {
        art: "intervall",
        dauerTyp: "zeit",
        dauerWert: min * 60,
        ziel: { typ: "hr", vonBpm: zonen.z2.von, bisBpm: zonen.z2.bis },
        notiz: "Gleichmässig Z2, Entkopplung < 5 % anpeilen",
      },
    ],
  };
}

function lastmarsch(kg: number, minMitLast: number): WorkoutStruktur {
  return {
    name: `Lastmarsch ${kg} kg ${minMitLast + 10} Min`,
    sport: "laufen",
    schritte: [
      { art: "aufwaermen", dauerTyp: "zeit", dauerWert: 300, notiz: "Ohne Last mobilisieren, dann Last auf" },
      {
        art: "intervall",
        dauerTyp: "zeit",
        dauerWert: minMitLast * 60,
        notiz: `${kg} kg — zügig marschieren/laufen, Schrittfrequenz hoch, aufrecht`,
      },
      { art: "auslaufen", dauerTyp: "zeit", dauerWert: 300, notiz: "Last ab, locker austraben" },
    ],
  };
}

/* ------------------------------------------------------------------ */
/* Pool                                                                */
/* ------------------------------------------------------------------ */

/** Fokus für Abstandsregeln */
type Fokus = "push" | "rumpf" | "beine" | "ruecken" | "lauf" | "test" | "rad";

export type Schluessel =
  | "benchmark"
  | "probe_kraft"
  | "probe_lauf"
  | "liegestuetze"
  | "rumpf"
  | "lauf_hart"
  | "lauf_z2"
  | "lauf_lang"
  | "lastmarsch"
  | "beine"
  | "ruecken";

interface Baustein {
  schluessel: Schluessel;
  prio: number;
  hart: boolean;
  fokus: Fokus;
  /** baut die Einheit für ein Datum mit max. Minuten */
  baue: (datum: string, maxMin: number) => PlanEinheit;
}

/** Zuordnung eines bestehenden Eintrags zu einem Pool-Schlüssel (für Erledigt/Verpasst) */
export function schluesselVon(e: { typ: string; titel: string }): Schluessel | null {
  switch (e.typ) {
    case "liegestuetze":
      return /benchmark/i.test(e.titel) ? "benchmark" : "liegestuetze";
    case "rumpf":
      return "rumpf";
    case "kraft":
      return /bein/i.test(e.titel) ? "beine" : "ruecken";
    case "klimmzuege":
      return "ruecken";
    case "intervalle":
    case "huegel_intervalle":
      return /probe-ep/i.test(e.titel) ? "probe_lauf" : "lauf_hart";
    case "lauf_z2":
      return "lauf_z2";
    case "langer_lauf":
      return "lauf_lang";
    case "lastlauf":
      return /probe-ep/i.test(e.titel) ? "probe_lauf" : "lastmarsch";
    case "probe_ep":
      return "probe_kraft";
    default:
      return null;
  }
}

const KATEGORIE: Record<Schluessel, "lauf" | "kraft"> = {
  benchmark: "kraft",
  probe_kraft: "kraft",
  probe_lauf: "lauf",
  liegestuetze: "kraft",
  rumpf: "kraft",
  lauf_hart: "lauf",
  lauf_z2: "lauf",
  lauf_lang: "lauf",
  lastmarsch: "lauf",
  beine: "kraft",
  ruecken: "kraft",
};

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Trainingsbedarf 0–1 aus der Note (5.0 → 0, 3.6 und tiefer → 1); null = unbekannt */
export function bedarfAusNote(note: number | null): number | null {
  return note == null ? null : clamp01((5 - note) / 1.4);
}

export interface DisziplinBedarf {
  liegestuetze: number | null;
  rumpf: number | null;
  marsch: number | null;
  klimmzuege: number | null;
}

export function disziplinBedarf(inp: Pick<PlanInput, "benchmarks" | "marschSchaetzungS">): DisziplinBedarf {
  const b = inp.benchmarks;
  const note = (d: DisziplinId, w: number | undefined | null) => (w == null ? null : berechneNote(d, w));
  const seit = bedarfAusNote(note("rumpf_seitlich", b.rumpfSeitlichS));
  const dors = bedarfAusNote(note("rumpf_dorsal", b.rumpfDorsalS));
  return {
    liegestuetze: bedarfAusNote(note("liegestuetze", b.liegestuetze)),
    rumpf: seit == null && dors == null ? null : Math.max(seit ?? 0, dors ?? 0),
    marsch: bedarfAusNote(note("lastlauf", b.lastlaufS ?? inp.marschSchaetzungS ?? null)),
    klimmzuege: bedarfAusNote(note("klimmzuege", b.klimmzuege)),
  };
}

/** Rumpf-Zielzeit der Woche: linear von der letzten Messung Richtung Note 5.0 */
export function rumpfZielzeit(aktuell: number | undefined, ziel: number, start: number, restw: number): number {
  const ist = aktuell ?? start;
  if (restw <= 1) return Math.min(ziel, Math.max(ist, Math.round(ziel * 0.9)));
  const schritt = (ziel - ist) / restw;
  return Math.round(Math.min(ziel, ist + Math.max(0, schritt)));
}

interface PoolKontext {
  inp: PlanInput;
  stufe: Phasenstufe;
  ausruestung: Ausruestung;
  ausgangswerte: Ausgangswerte;
  seitZiel: number;
  dorsalZiel: number;
  bedarf: DisziplinBedarf;
  probeWoche: boolean;
  benchmarkFaellig: boolean;
}

/** Ist diese Woche die Probe-EP-Woche? (Phase 3, ~3 Wochen vor der EP) */
export function istProbeEpWoche(montag: string): boolean {
  return montag === montagVon(addTage(TAPER_START, -10));
}

function baueEinheit(
  datum: string,
  typ: PlanTyp,
  titel: string,
  beschreibung: string,
  struktur: WorkoutStruktur,
  trimpProMin: number,
  maxMin: number,
  paceSproKm?: number
): PlanEinheit {
  const gekuerzt = kuerzeAuf(struktur, Math.min(MAX_EINHEIT_MIN, maxMin), paceSproKm);
  const min = einheitDauerMin(gekuerzt, paceSproKm) ?? 0;
  const s: WorkoutStruktur = { ...gekuerzt, dauerMin: min };
  const m = muskelnDerEinheit(s);
  const muskelText =
    s.sport === "kraft" && m.haupt.length > 0
      ? ` Belastet: ${m.haupt.map((id) => MUSKEL_KURZ[id] ?? id).join(", ")}.`
      : "";
  return {
    datum,
    typ,
    titel,
    beschreibung: `${beschreibung} Dauer ca. ${min} Min inkl. Warm-up und Cool-down.${muskelText}`,
    struktur: s,
    erwarteterTrimp: Math.round(min * trimpProMin),
  };
}

const MUSKEL_KURZ: Partial<Record<MuskelId, string>> = {
  nacken_trapez: "Nacken/Trapez",
  schultern: "Schultern",
  brust: "Brust",
  bizeps: "Bizeps",
  trizeps: "Trizeps",
  unterarme: "Unterarme",
  bauch: "Bauch",
  seitlicher_rumpf: "seitlicher Rumpf",
  unterer_ruecken: "unterer Rücken",
  oberer_ruecken_lat: "oberer Rücken/Lat",
  gesaess: "Gesäss",
  quadrizeps: "Quadrizeps",
  hamstrings: "Hamstrings",
  adduktoren: "Adduktoren",
  waden: "Waden",
  schienbeine: "Schienbeine",
};

/**
 * Pace für Distanz-Schritte ohne eigene Zielpace (s/km). Überall dieselbe,
 * damit Titel, Beschreibung und Anzeige dieselbe Dauer nennen.
 */
export function fallbackPace(paces: TrainingsPaces | null): number {
  return paces?.rennpace5k ?? 360;
}

/** Dauer nach dem Kürzen auf maxMin — für Titel wie „(43 Min)" */
function minNach(s: WorkoutStruktur, maxMin: number, pace: number): number {
  return einheitDauerMin(kuerzeAuf(s, Math.min(MAX_EINHEIT_MIN, maxMin), pace), pace) ?? maxMin;
}

function wochenPool(k: PoolKontext): Baustein[] {
  const { inp, stufe, ausruestung: a } = k;
  const z = inp.zonen;
  const p = inp.paces;
  const pace = fallbackPace(inp.paces);
  const lsMax = epLiegestuetzArbeitswert({
    epMax60s: inp.benchmarks.liegestuetze ?? null,
    ausgangswertNormal: k.ausgangswerte.liegestuetzeVon,
  });
  const klimmzugArbeit = inp.benchmarks.klimmzuege ?? k.ausgangswerte.klimmzuegeMin;
  const bLs = k.bedarf.liegestuetze ?? 0.6;
  const bRumpf = k.bedarf.rumpf ?? 0.6;
  const bMarsch = k.bedarf.marsch ?? 0.5;
  const pool: Baustein[] = [];

  /* ---- Kraft am Boden ---- */
  if (k.probeWoche) {
    pool.push({
      schluessel: "probe_kraft",
      prio: 98,
      hart: true,
      fokus: "test",
      baue: (d, max) =>
        baueEinheit(
          d,
          "probe_ep",
          "Probe-EP Teil 1: Kraftdisziplinen",
          `Prüfungsnah in EP-Reihenfolge: ${a.klimmzugstange ? "Klimmzüge → " : ""}Liegestütze 60 s → Rumpf seitlich → Rumpf dorsal, je mit 4 Min Pause. Werte unter Benchmarks erfassen. Teil 2 (5 km auf Zeit) folgt an einem anderen Tag — zusammen wäre die Einheit länger als 45 Min.`,
          probeEpKraftEinheit(a, max),
          0.9,
          max
        ),
    });
  } else if (k.benchmarkFaellig) {
    pool.push({
      schluessel: "benchmark",
      prio: 96,
      hart: true,
      fokus: "test",
      baue: (d, max) =>
        baueEinheit(
          d,
          "liegestuetze",
          "Benchmark-Test: Liegestütze 60 s + Rumpf",
          "Standortbestimmung der drei EP-Disziplinen, die am Boden messbar sind (fehlende oder über 3 Wochen alte Werte). Einziger Maximaltest der Woche — ausgeruht durchführen und die Werte unter Benchmarks erfassen.",
          benchmarkTestEinheit(a, max),
          0.9,
          max
        ),
    });
  } else {
    pool.push({
      schluessel: "liegestuetze",
      prio: 80 + 20 * bLs,
      hart: false,
      fokus: "push",
      baue: (d, max) => {
        const s = liegestuetzEinheit(
          { epMax60s: inp.benchmarks.liegestuetze ?? null, ausgangswertNormal: k.ausgangswerte.liegestuetzeVon, phase: stufe },
          max
        );
        return baueEinheit(
          d,
          "liegestuetze",
          s.name,
          inp.benchmarks.liegestuetze != null
            ? `Progression auf Basis deines letzten 60-s-Werts (${inp.benchmarks.liegestuetze} Wdh.). Kein Maximaltest.`
            : `Startumfang aus deiner Selbstangabe (${k.ausgangswerte.liegestuetzeVon ?? "?"}–${k.ausgangswerte.liegestuetzeBis ?? "?"} normale Liegestütze, Arbeitswert EP-Form ≈ ${lsMax}) — bis ein 60-s-Benchmark erfasst ist. Kein Maximaltest.`,
          s,
          0.8,
          max
        );
      },
    });
  }

  pool.push({
    schluessel: "rumpf",
    prio: 78 + 20 * bRumpf,
    hart: false,
    fokus: "rumpf",
    baue: (d, max) =>
      baueEinheit(
        d,
        "rumpf",
        `Rumpf im Sekundentakt (${k.seitZiel}s/${k.dorsalZiel}s)`,
        `Seitlich ${k.seitZiel} s pro Seite, dorsal ${k.dorsalZiel} s — Metronom 60 bpm, Zielzeiten steigen Woche für Woche Richtung Note 5.0 (120 s / 150 s).`,
        rumpfEinheit({ seitZielS: k.seitZiel, dorsalZielS: k.dorsalZiel, phase: stufe }, max),
        0.7,
        max
      ),
  });

  pool.push({
    schluessel: "beine",
    // Beine und Rücken wechseln sich wöchentlich als 6. Einheit ab
    prio: inp.wochenIndex % 2 === 1 ? 62 : 57,
    hart: false,
    fokus: "beine",
    baue: (d, max) => {
      const s = beinEinheit(stufe, a, max);
      return baueEinheit(
        d,
        "kraft",
        s.name,
        "Beine und Hüftstabilität für Marsch und Lauf — ohne Gewicht, einbeinige Varianten statt Last.",
        s,
        0.85,
        max
      );
    },
  });

  pool.push({
    schluessel: "ruecken",
    prio: (inp.wochenIndex % 2 === 0 ? 60 : 55) + (a.klimmzugstange ? 5 : 0),
    hart: false,
    fokus: "ruecken",
    baue: (d, max) => {
      const s = rueckenEinheit(stufe, a, klimmzugArbeit, max);
      return baueEinheit(
        d,
        "kraft",
        s.name,
        a.klimmzugstange
          ? `Klimmzüge zur Erhaltung (Arbeitswert ${klimmzugArbeit ?? "?"}) plus Rücken, Schulterstabilität und dorsale Kette.`
          : "Rücken, Schulterblätter und dorsale Kette am Boden. Trainingslücke: ersetzt die Zugbewegung des Klimmzugs NICHT — Klimmzüge selbst werden ohne Stange nicht trainiert.",
        s,
        0.7,
        max
      );
    },
  });

  /* ---- Laufen ---- */
  if (k.probeWoche) {
    pool.push({
      schluessel: "probe_lauf",
      prio: 97,
      hart: true,
      fokus: "lauf",
      baue: (d, max) => {
        const mitLast = a.marschgewichtKg != null && a.marschgewichtKg >= 15;
        return baueEinheit(
          d,
          mitLast ? "lastlauf" : "intervalle",
          mitLast ? `Probe-EP Teil 2: 5 km mit ${Math.min(20, a.marschgewichtKg ?? 0)} kg auf Zeit` : "Probe-EP Teil 2: 5 km auf Zeit (ohne Last)",
          mitLast
            ? "Prüfungsnah: 5 km so schnell wie möglich mit Rucksack. Zeit unter Benchmarks (Marsch) erfassen."
            : "5 km auf Zeit OHNE Last — kein Marschgewicht vorhanden. Die Zeit ist kein EP-Marschwert und wird nicht als Benchmark erfasst; sie zeigt deinen Ausdauerstand.",
          fuenfKmAufZeit(z, p, "Probe-EP Teil 2: 5 km auf Zeit"),
          1.6,
          max,
          pace
        );
      },
    });
  } else {
    pool.push({
      schluessel: "lauf_hart",
      prio: 85 + 10 * bMarsch,
      hart: true,
      fokus: "lauf",
      baue: (d, max) => {
        if (stufe === 1) {
          const s = intervalle(5, 180, 120, z, p, "Intervalle 5×3 Min Z5", 720, 360);
          return baueEinheit(d, "intervalle", `Intervalle 5×3 Min Z5 (${minNach(s, max, pace)} Min)`, "VO2max-Reiz: 5 × 3 Min hart, 2 Min Trab. Einzige harte Laufeinheit der Woche.", s, 1.9, max, pace);
        }
        if (stufe === 2 && inp.wochenIndex % 2 === 1) {
          const s = schwelle(z, p);
          return baueEinheit(d, "intervalle", `Schwelle 3×8 Min Z4 (${minNach(s, max, pace)} Min)`, "Tempohärte für den 5-km-Marsch: 3 × 8 Min an der Schwelle, 2 Min locker.", s, 1.8, max, pace);
        }
        if (stufe === 2) {
          const s = intervalle(6, 180, 90, z, p, "Intervalle 6×3 Min Z5", 720, 360);
          return baueEinheit(d, "intervalle", `Intervalle 6×3 Min Z5 (${minNach(s, max, pace)} Min)`, "VO2max-Reiz mit kürzeren Pausen (90 s).", s, 2.0, max, pace);
        }
        const s = kilometerIntervalle(4, z, p);
        return baueEinheit(d, "intervalle", `EP-Tempo: 1-km-Wiederholungen (${minNach(s, max, pace)} Min)`, "1-km-Wiederholungen im 5-km-Renntempo, 90 s Pause — Prüfungshärte ohne Last.", s, 2.0, max, pace);
      },
    });
  }

  pool.push({
    schluessel: "lauf_z2",
    prio: 70,
    hart: false,
    fokus: "lauf",
    baue: (d, max) => {
      const min = Math.min(40, max);
      return baueEinheit(d, "lauf_z2", `Z2-Lauf ${min} Min`, `Locker in Z2 (${z.z2.von}–${z.z2.bis} bpm) — aerobe Grundlage.`, z2Lauf(min, z, `Z2-Lauf ${min} Min`), 1.05, max, pace);
    },
  });

  const marschKg = a.marschgewichtKg;
  if (marschKg != null && marschKg >= 5 && stufe >= 2) {
    const kg = Math.min(20, marschKg, stufe === 3 ? 20 : Math.max(8, inp.letztesLastKg + 2));
    pool.push({
      schluessel: "lastmarsch",
      prio: 74 + 15 * bMarsch,
      hart: true,
      fokus: "lauf",
      baue: (d, max) => {
        const mitLast = Math.min(35, Math.max(15, max - 10));
        return baueEinheit(
          d,
          "lastlauf",
          `Lastmarsch ${kg} kg ${mitLast + 10} Min`,
          `Mit bestätigtem Marschgewicht: ${kg} kg (Progression +2 kg/Woche bis max. 20 kg bzw. deinem verfügbaren Gewicht). Ordonnanzstiefel nur, wenn eingelaufen.`,
          lastmarsch(kg, mitLast),
          1.7,
          max,
          pace
        );
      },
    });
  } else {
    pool.push({
      schluessel: "lauf_lang",
      prio: 72 + 10 * bMarsch,
      hart: false,
      fokus: "lauf",
      baue: (d, max) => {
        const min = Math.min(45, max);
        return baueEinheit(d, "langer_lauf", `Dauerlauf ${min} Min`, "Längster Lauf der Woche, gleichmässig Z2 — ersetzt ohne Marschgewicht die Lastmarsch-Vorbereitung (Grundlage für 5 km unter Last).", dauerlauf(min, z), 1.15, max, pace);
      },
    });
  }

  return pool;
}

/* ------------------------------------------------------------------ */
/* Generator                                                           */
/* ------------------------------------------------------------------ */

const HART_LAUF_TYPEN = ["intervalle", "huegel_intervalle", "lastlauf", "probe_ep"];

function fokusVon(e: { typ: string; titel: string }): Fokus | null {
  const s = schluesselVon(e);
  if (!s) return null;
  if (s === "benchmark" || s === "probe_kraft") return "test";
  if (KATEGORIE[s] === "lauf") return "lauf";
  return s === "liegestuetze" ? "push" : s === "rumpf" ? "rumpf" : s === "beine" ? "beine" : "ruecken";
}

function fokusKonflikt(a: Fokus, b: Fokus): boolean {
  if (a === "lauf" || b === "lauf" || a === "rad" || b === "rad") return false;
  if (a === b) return true;
  const testPaar = (x: Fokus, y: Fokus) => x === "test" && (y === "push" || y === "rumpf");
  return testPaar(a, b) || testPaar(b, a);
}

const MUSKELN_FOKUS: Record<Fokus, MuskelId[]> = {
  push: ["brust", "trizeps"],
  rumpf: ["seitlicher_rumpf", "unterer_ruecken"],
  test: ["brust", "trizeps", "seitlicher_rumpf", "unterer_ruecken"],
  beine: ["quadrizeps", "gesaess"],
  ruecken: ["oberer_ruecken_lat", "unterer_ruecken"],
  lauf: ["quadrizeps", "waden"],
  rad: ["quadrizeps", "gesaess"],
};

/** Rennrad-Einheit: eine Fahrt in Z2–Z3 mit der üblichen Dauer */
export function rennradEinheit(
  datum: string,
  min: number,
  z2: { von: number; bis: number },
  basis: string
): PlanEinheit {
  return {
    datum,
    typ: "rennrad",
    titel: `Rennrad ${min} Min`,
    beschreibung: `Deine übliche Rennradfahrt (${basis}). Locker bis mittel, überwiegend Z2 (${z2.von}–${z2.bis} bpm, Rad-Zonen) — aerobe Grundlage für den Marsch, ersetzt den lockeren Lauf. Als deine Gewohnheit von der 45-Min-Grenze ausgenommen.`,
    struktur: {
      name: `Rennrad ${min} Min`,
      sport: "rad",
      dauerMin: min,
      schritte: [
        {
          art: "intervall",
          dauerTyp: "zeit",
          dauerWert: min * 60,
          ziel: { typ: "hr", vonBpm: z2.von, bisBpm: z2.bis },
          notiz: "Überwiegend Z2, Anstiege ruhig fahren",
        },
      ],
    },
    erwarteterTrimp: Math.round(min * 0.9),
  };
}

export function generiereWochenplan(inp: PlanInput): Wochenplan {
  const hinweise: string[] = [];
  const tag = (i: number) => addTage(inp.wochenstart, i); // 0 = Mo
  const sonntag = tag(6);
  const heute = inp.heute && inp.heute > inp.wochenstart ? inp.heute : inp.wochenstart;
  const a = inp.ausruestung ?? AUSRUESTUNG_KEINE;
  const aw = inp.ausgangswerte ?? AUSGANGSWERTE_STANDARD;
  const belegt = new Set(inp.belegt ?? []);
  const bisher = (inp.bisher ?? []).filter((e) => e.datum >= inp.wochenstart && e.datum <= sonntag);
  const verfuegbar = (d: string) => inp.verfuegbarMin?.[d] ?? STANDARD_VERFUEGBAR_MIN;
  const stufe: Phasenstufe = inp.phaseNr >= 3 ? 3 : inp.phaseNr === 2 ? 2 : 1;

  /* ---- Rumpf-Zielzeiten Richtung Note 5.0 ---- */
  const seitZiel = rumpfZielzeit(inp.benchmarks.rumpfSeitlichS, EP_DISZIPLINEN.rumpf_seitlich.ziel.bis, 60, inp.restwochen);
  const dorsalZiel = rumpfZielzeit(inp.benchmarks.rumpfDorsalS, EP_DISZIPLINEN.rumpf_dorsal.ziel.bis, 80, inp.restwochen);

  /* ---- Benchmarks fällig? (fehlend oder > 21 Tage alt) ---- */
  const alter = inp.benchmarks.alterTage ?? {};
  const bodenWerte: [DisziplinId, number | undefined][] = [
    ["liegestuetze", inp.benchmarks.liegestuetze],
    ["rumpf_seitlich", inp.benchmarks.rumpfSeitlichS],
    ["rumpf_dorsal", inp.benchmarks.rumpfDorsalS],
  ];
  const fehlend = bodenWerte.filter(([, w]) => w == null).map(([d]) => EP_DISZIPLINEN[d].kurzname);
  const veraltet = bodenWerte.some(([d, w]) => w != null && (alter[d] ?? 0) > 21);
  const benchmarkFaellig = !inp.entlastung && inp.phaseNr <= 3 && (fehlend.length > 0 || veraltet);
  if (fehlend.length > 0) {
    hinweise.push(
      `Noch keine Messung für ${fehlend.join(", ")} — der Plan rechnet mit Startwerten. Der Benchmark-Test diese Woche liefert echte Werte (unter Benchmarks erfassen).`
    );
  }

  const bedarf = disziplinBedarf(inp);
  const probeWoche = inp.phaseNr === 3 && istProbeEpWoche(inp.wochenstart);
  const pool = wochenPool({ inp, stufe, ausruestung: a, ausgangswerte: aw, seitZiel, dorsalZiel, bedarf, probeWoche, benchmarkFaellig });

  /* ---- Wochenumfang ---- */
  let anzahl = inp.phaseNr === 3 ? 5 : 6;
  if (inp.entlastung) {
    anzahl = 4;
    hinweise.push("Entlastungswoche: 4 statt 6 Einheiten (−30 %) — die Anpassung passiert in der Erholung.");
  }
  const extraRuhe = inp.tsb != null && inp.tsb < -20;
  if (extraRuhe) {
    anzahl -= 1;
    hinweise.push(`TSB ${inp.tsb?.toFixed(0)} < −20: eine Einheit weniger und kein harter Lauf diese Woche.`);
  }
  if (inp.acwr != null && inp.acwr > 1.3) {
    anzahl -= 1;
    hinweise.push(`ACWR ${inp.acwr.toFixed(2)} über 1.3 — Umfang diese Woche gedeckelt (Verletzungsprävention).`);
  }
  const kandidaten = pool
    .filter((b) => !(extraRuhe && b.hart && (b.schluessel === "lauf_hart" || b.schluessel === "lastmarsch")))
    .sort((x, y) => y.prio - x.prio);
  const auswahl = kandidaten.slice(0, Math.max(2, anzahl));

  /* ---- Rennrad an Jeres üblichen Tagen (ersetzt lockere Läufe) ---- */
  const radGeplant: { datum: string; min: number }[] = [];
  const rad = inp.rennrad ?? null;
  if (rad) {
    for (let i = 0; i < 7; i++) {
      const d = tag(i);
      const ueblich = rennradDauerAm(rad.muster, d);
      if (ueblich == null || d < heute || d >= TAPER_START || belegt.has(d) || istEpTag(d)) continue;
      if (bisher.some((e) => e.datum === d)) continue;
      if (d === heute && inp.readinessAmpel === "rot") continue;
      // Ein eingetragenes Zeitfenster gilt auch fürs Rad (0 = keine Fahrt)
      const gesetzt = inp.verfuegbarMin?.[d];
      const min = gesetzt != null ? Math.min(ueblich, gesetzt) : ueblich;
      if (min < MIN_SLOT_MIN) continue;
      radGeplant.push({ datum: d, min });
    }
    // Jede Fahrt (geplant oder diese Woche schon gefahren) ersetzt eine
    // lockere Laufeinheit — Rennrad kommt nicht obendrauf.
    const radBisher = bisher.filter((e) => e.typ === "rennrad" && e.status !== "verpasst").length;
    let ersetzt = 0;
    for (let n = 0; n < radGeplant.length + radBisher; n++) {
      const locker = auswahl
        .filter((b) => b.schluessel === "lauf_z2" || b.schluessel === "lauf_lang")
        .sort((x, y) => x.prio - y.prio)[0];
      if (!locker) break;
      auswahl.splice(auswahl.indexOf(locker), 1);
      ersetzt++;
    }
    if (radGeplant.length > 0) {
      hinweise.push(
        `Rennrad an ${radGeplant.map((x) => `${WOCHENTAG_KURZ[(new Date(x.datum + "T12:00:00").getDay() + 6) % 7]} (${x.min} Min)`).join(", ")} — erkannt aus ${rad.muster.fahrten} Fahrten der letzten ${rad.muster.wochen} Wochen. ${
          ersetzt > 0 ? `Ersetzt ${ersetzt === 1 ? "eine lockere Laufeinheit" : `${ersetzt} lockere Laufeinheiten`}. ` : ""
        }Als deine Gewohnheit von der 45-Min-Grenze ausgenommen.`
      );
    }
  }

  /* ---- Erledigtes, Verpasstes, Ungeplantes verrechnen ---- */
  const verbraucht: Schluessel[] = [];
  const verpasst: { s: Schluessel; titel: string; datum: string }[] = [];
  for (const e of bisher) {
    if (["ruhe", "gtg", "ep"].includes(e.typ)) continue;
    const s = schluesselVon(e);
    if (!s) continue;
    if (e.status === "verpasst") verpasst.push({ s, titel: e.titel, datum: e.datum });
    else verbraucht.push(s);
  }
  const entferne = (s: Schluessel): boolean => {
    const i = auswahl.findIndex((b) => b.schluessel === s);
    if (i < 0) return false;
    auswahl.splice(i, 1);
    return true;
  };
  for (const s of verbraucht) {
    if (!entferne(s)) {
      // Zusatzeinheit gemacht: die am wenigsten wichtige derselben Kategorie entfällt
      const gleiche = auswahl.filter((b) => KATEGORIE[b.schluessel] === KATEGORIE[s]).sort((x, y) => x.prio - y.prio)[0];
      if (gleiche) entferne(gleiche.schluessel);
    }
  }
  for (const u of (inp.ungeplant ?? []).filter((x) => x.datum >= inp.wochenstart && x.datum < heute)) {
    const kat = u.istLauf ? "lauf" : u.istKraft ? "kraft" : null;
    if (!kat) continue;
    const opfer = auswahl.filter((b) => KATEGORIE[b.schluessel] === kat && !b.hart).sort((x, y) => x.prio - y.prio)[0];
    if (opfer) {
      entferne(opfer.schluessel);
      hinweise.push(`Ungeplante ${kat === "lauf" ? "Laufeinheit" : "Krafteinheit"} am ${formatDatumKurz(u.datum)} angerechnet — dafür entfällt eine lockere Einheit.`);
    }
  }
  for (const v of verpasst) {
    const original = kandidaten.find((b) => b.schluessel === v.s);
    const warAusgewaehlt = entferne(v.s);
    if (!original || !warAusgewaehlt) continue;
    const schwaechste = [...auswahl].sort((x, y) => x.prio - y.prio)[0];
    if (schwaechste && original.prio > schwaechste.prio + 5) {
      entferne(schwaechste.schluessel);
      auswahl.push(original);
      hinweise.push(
        `«${v.titel}» (${formatDatumKurz(v.datum)}) verpasst — ist wichtiger und ersetzt eine lockere Einheit. Kein Zusatztraining, nichts wird doppelt am Folgetag nachgeholt.`
      );
    } else {
      hinweise.push(`«${v.titel}» (${formatDatumKurz(v.datum)}) verpasst — entfällt diese Woche und wird nicht nachgeholt.`);
    }
  }

  /* ---- Tage: Trainingsstand und Kandidaten ---- */
  const trainiert = new Set<string>();
  const hartTage = new Set<string>();
  const fokusAm = new Map<string, Fokus[]>();
  const merke = (d: string, f: Fokus | null, hart: boolean) => {
    trainiert.add(d);
    if (hart) hartTage.add(d);
    if (f) fokusAm.set(d, [...(fokusAm.get(d) ?? []), f]);
  };
  for (const e of bisher) {
    if (["ruhe", "gtg", "ep"].includes(e.typ) || e.status === "verpasst") continue;
    merke(e.datum, fokusVon(e), HART_LAUF_TYPEN.includes(e.typ) || schluesselVon(e) === "benchmark");
  }
  for (const u of inp.ungeplant ?? []) if (u.datum < heute) merke(u.datum, u.istLauf ? "lauf" : null, false);

  // Taper-Tage mit fixer Vorgabe nehmen keine Pool-Einheiten auf
  const taperFix = (d: string) => d === LETZTE_INTENSITAET || d >= LETZTE_BEINEINHEIT;
  for (let i = 0; i < 7; i++) {
    const d = tag(i);
    if (d === LETZTE_INTENSITAET) merke(d, "lauf", true);
  }
  for (const x of radGeplant) merke(x.datum, "rad", false);

  const freieTage = Array.from({ length: 7 }, (_, i) => tag(i)).filter(
    (d) =>
      d >= heute &&
      !belegt.has(d) &&
      !istEpTag(d) &&
      !(d >= TAPER_START && taperFix(d)) &&
      !trainiert.has(d) &&
      verfuegbar(d) >= MIN_SLOT_MIN
  );

  const ampel = inp.readinessAmpel ?? "unbekannt";
  if (ampel === "rot" && freieTage.includes(heute)) {
    hinweise.push("Bereitschaft heute rot (Readiness/HRV/Schlaf): heute keine Einheit — die Woche verteilt sich auf die nächsten Tage.");
  } else if (ampel === "gelb" && freieTage.includes(heute)) {
    hinweise.push("Bereitschaft heute gelb: heute höchstens locker — harte Einheiten liegen später in der Woche.");
  }

  const muskelMax = (f: Fokus) => Math.max(0, ...MUSKELN_FOKUS[f].map((m) => inp.muscleState[m] ?? 0));
  const reihe = (d: string, plus: Set<string>) => {
    // längste Folge trainierter Tage, die d enthält
    const t = (x: string) => trainiert.has(x) || plus.has(x) || x === d;
    let n = 1;
    for (let x = addTage(d, -1); t(x); x = addTage(x, -1)) n++;
    for (let x = addTage(d, 1); t(x); x = addTage(x, 1)) n++;
    return n;
  };

  const reihenfolge = [...auswahl].sort(
    (x, y) => Number(y.hart) - Number(x.hart) || y.prio - x.prio || x.schluessel.localeCompare(y.schluessel)
  );
  const zuteilung: { b: Baustein; datum: string }[] = [];
  const belegtNeu = new Set<string>();
  const nichtPlatziert: Baustein[] = [];

  for (const b of reihenfolge) {
    let bester: { d: string; score: number } | null = null;
    for (const d of freieTage) {
      if (belegtNeu.has(d)) continue;
      if (d === heute && ampel === "rot") continue;
      if (d === heute && ampel === "gelb" && b.hart) continue;
      if (b.hart && [...hartTage].some((h) => Math.abs(tageDiff(h, d)) < 2)) continue;
      const nachbarn = [addTage(d, -1), addTage(d, 1)];
      if (nachbarn.some((n) => (fokusAm.get(n) ?? []).some((f) => fokusKonflikt(f, b.fokus)))) continue;
      // Beine nicht direkt vor/nach einem harten Lauf
      if (b.fokus === "beine" && nachbarn.some((n) => hartTage.has(n))) continue;
      if (b.hart && b.fokus === "lauf" && nachbarn.some((n) => (fokusAm.get(n) ?? []).includes("beine"))) continue;
      if (reihe(d, belegtNeu) > 3) continue;
      // Muskel-Ermüdung: in den nächsten 24 h nichts auf müde Muskeln
      if (tageDiff(heute, d) <= 1 && (b.hart || b.fokus !== "lauf") && muskelMax(b.fokus) >= 60) continue;
      if (verfuegbar(d) < MIN_SLOT_MIN) continue;

      let score = 0;
      for (const n of nachbarn) if (trainiert.has(n) || belegtNeu.has(n)) score -= 3;
      if (b.hart && !(trainiert.has(nachbarn[0]) || belegtNeu.has(nachbarn[0]))) score += 2;
      score -= tageDiff(heute, d) * 0.05; // bei Gleichstand früher
      if (!bester || score > bester.score) bester = { d, score };
    }
    if (!bester) {
      nichtPlatziert.push(b);
      continue;
    }
    zuteilung.push({ b, datum: bester.d });
    belegtNeu.add(bester.d);
    merke(bester.d, b.fokus, b.hart);
  }

  if (nichtPlatziert.length > 0) {
    const namen = nichtPlatziert.map((b) => TITEL_KURZ[b.schluessel]);
    hinweise.push(
      `${namen.join(", ")} ${namen.length === 1 ? "entfällt" : "entfallen"} diese Woche: kein freier Tag mit genug Zeit und Abstand — wird nicht nachgeholt (kein Zusatztraining).`
    );
  }

  const einheiten: PlanEinheit[] = zuteilung.map(({ b, datum }) => b.baue(datum, verfuegbar(datum)));
  if (rad) {
    for (const x of radGeplant) {
      const wt = (new Date(x.datum + "T12:00:00").getDay() + 6) % 7;
      const t = rad.muster.tage.find((y) => y.wochentag === wt);
      einheiten.push(
        rennradEinheit(x.datum, x.min, rad.z2, `Ø ${t?.dauerMin ?? x.min} Min aus ${t?.anzahl ?? "?"} Fahrten an diesem Wochentag`)
      );
    }
  }

  /* ---- Grease the Groove (Liegestütze; Klimmzüge nur mit Stange) ---- */
  const oberkoerperFrisch = Math.max(inp.muscleState.brust ?? 0, inp.muscleState.trizeps ?? 0) < 40;
  const gtgSchonDa = bisher.some((e) => e.typ === "gtg");
  const gtgTag = freieTage[0] ?? (heute <= sonntag && !belegt.has(heute) ? heute : null);
  if (inp.phaseNr <= 2 && !inp.entlastung && (bedarf.liegestuetze ?? 1) > 0.15 && oberkoerperFrisch && !gtgSchonDa && gtgTag && gtgTag < TAPER_START) {
    const ls = epLiegestuetzArbeitswert({ epMax60s: inp.benchmarks.liegestuetze ?? null, ausgangswertNormal: aw.liegestuetzeVon });
    einheiten.push({
      datum: gtgTag,
      typ: "gtg",
      titel: "Grease the Groove: Liegestütze (täglich)",
      beschreibung: `Über den Tag verteilt 4–6 × ${Math.max(5, Math.round(ls * 0.35))} EP-Liegestütze, nie bis zum Versagen${
        a.klimmzugstange ? `, dazu 3–4 × ${Math.max(3, Math.round((inp.benchmarks.klimmzuege ?? aw.klimmzuegeMin ?? 10) * 0.4))} Klimmzüge` : ""
      }. Je 1–2 Min, keine eigene Einheit. Gilt für die ganze Woche, an Tagen mit Liegestütz-Einheit pausieren.`,
    });
  } else if (!oberkoerperFrisch && inp.phaseNr <= 2) {
    hinweise.push("Brust/Trizeps ≥ 40 % erschöpft — Grease the Groove diese Woche pausieren.");
  }

  /* ---- Ruhetage sichtbar machen ---- */
  for (let i = 0; i < 7; i++) {
    const d = tag(i);
    if (d < heute || belegt.has(d) || istEpTag(d) || (d >= TAPER_START && taperFix(d))) continue;
    if (bisher.some((e) => e.datum === d)) continue;
    if (einheiten.some((e) => e.datum === d && e.typ !== "gtg")) continue;
    einheiten.push(
      verfuegbar(d) < MIN_SLOT_MIN
        ? {
            datum: d,
            typ: "ruhe",
            titel: "Keine Zeit",
            beschreibung: verfuegbar(d) === 0 ? "Laut deinem Zeitfenster kein Training möglich." : `Nur ${verfuegbar(d)} Min Zeit — zu kurz für eine sinnvolle Einheit. Mobilität ist trotzdem gut.`,
            erwarteterTrimp: 0,
          }
        : {
            datum: d,
            typ: "ruhe",
            titel: "Ruhetag",
            beschreibung: "Erholung ist Teil des Plans: Spazieren, Mobilität, Schlaf.",
            erwarteterTrimp: 0,
          }
    );
  }

  /* ---- Feste Hinweise zu Ausrüstungslücken ---- */
  if (!a.klimmzugstange) {
    const kl = inp.benchmarks.klimmzuege;
    hinweise.push(
      `Klimmzüge: keine Stange vorhanden — der Plan trainiert sie nicht. Rücken/Schultern-Einheiten erhalten Kraft und Stabilität, ersetzen die Zugbewegung aber nicht (Trainingslücke). ${
        kl != null ? `Letzte Messung: ${kl} Wdh.` : `Ausgangswert laut Selbstangabe: über ${aw.klimmzuegeMin ?? "?"} (nicht gemessen).`
      } Optional: Eine Klimmzugstange (oder ein Reck) würde gezieltes Training ermöglichen — in den Einstellungen bestätigen.`
    );
  }
  if (a.marschgewichtKg == null || a.marschgewichtKg < 5) {
    hinweise.push(
      "Marsch 5 km mit 20 kg: kein Marschgewicht erfasst — keine Lastmärsche. Vorbereitung über Läufe ohne Last (Grundlage, Tempo, Intervalle). Trainingslücke: Rucksack, Stiefel und Lastgewöhnung fehlen."
    );
  }
  if (inp.readiness != null && inp.readiness < 35 && ampel !== "rot") {
    hinweise.push("Training Readiness ist tief: Harte Einheit gegen Z2 tauschen, bis der Wert sich erholt.");
  }

  /* ---- Taper ab TAPER_START: Tagesregeln gehen dem Pool vor ---- */
  let ergebnis = einheiten;
  let ergebnisHinweise = hinweise;
  if (sonntag >= TAPER_START) {
    const taper = wendeTaperAn(einheiten, inp.wochenstart, {
      zonen: inp.zonen,
      paces: inp.paces,
      klimmzugMax: inp.benchmarks.klimmzuege ?? aw.klimmzuegeMin ?? 10,
      liegestuetzZiel: epLiegestuetzArbeitswert({ epMax60s: inp.benchmarks.liegestuetze ?? null, ausgangswertNormal: aw.liegestuetzeVon }),
      seitZiel,
      dorsalZiel,
      ausruestung: a,
    });
    ergebnis = taper.einheiten;
    ergebnisHinweise =
      inp.wochenstart >= TAPER_START
        ? [...hinweise.filter((h) => h.startsWith("Bereitschaft") || h.startsWith("Training Readiness")), ...taper.hinweise]
        : [...hinweise, ...taper.hinweise];
  }

  /* ---- Harte Obergrenze 45 Min für jede Einheit, Dauer festhalten ---- */
  const fp = fallbackPace(inp.paces);
  ergebnis = ergebnis.map((e) => {
    // Rennrad behält die übliche Dauer (ausdrücklich gewünscht)
    if (!e.struktur || e.typ === "rennrad") return e;
    let struktur = e.struktur;
    const min = einheitDauerMin(struktur, fp);
    if (min != null && min > MAX_EINHEIT_MIN) struktur = kuerzeAuf(struktur, MAX_EINHEIT_MIN, fp);
    return { ...e, struktur: { ...struktur, dauerMin: einheitDauerMin(struktur, fp) ?? undefined } };
  });

  return {
    wochenstart: inp.wochenstart,
    phaseNr: inp.phaseNr,
    einheiten: ergebnis.sort((x, y) => x.datum.localeCompare(y.datum)),
    hinweise: ergebnisHinweise,
  };
}

const TITEL_KURZ: Record<Schluessel, string> = {
  benchmark: "Benchmark-Test",
  probe_kraft: "Probe-EP Teil 1",
  probe_lauf: "Probe-EP Teil 2",
  liegestuetze: "Liegestütz-Einheit",
  rumpf: "Rumpf-Einheit",
  lauf_hart: "Qualitätslauf",
  lauf_z2: "Z2-Lauf",
  lauf_lang: "Dauerlauf",
  lastmarsch: "Lastmarsch",
  beine: "Bein-Einheit",
  ruecken: "Rücken-Einheit",
};

/* ------------------------------------------------------------------ */
/* Taper                                                               */
/* ------------------------------------------------------------------ */

export interface TaperKontext {
  zonen: HrZonenInput;
  paces: TrainingsPaces | null;
  klimmzugMax: number;
  liegestuetzZiel: number;
  seitZiel: number;
  dorsalZiel: number;
  ausruestung?: Ausruestung;
}

const runde5 = (n: number) => Math.round(n / 5) * 5;

function z2Einheit(datum: string, min: number, zonen: HrZonenInput, titel: string, beschreibung: string): PlanEinheit {
  return {
    datum,
    typ: "lauf_z2",
    titel,
    beschreibung,
    struktur: z2Lauf(min, zonen, titel),
    erwarteterTrimp: Math.round(min * 1.05),
  };
}

/** Kraft-Struktur mit reduzierten Sätzen (mind. 1 Satz pro Übung) */
function skaliereSaetze(struktur: WorkoutStruktur | undefined, faktor: number): WorkoutStruktur | undefined {
  if (!struktur?.uebungen) return struktur;
  return {
    ...struktur,
    uebungen: struktur.uebungen.map((u) =>
      u.teil === "warmup" || u.teil === "cooldown" ? u : { ...u, saetze: Math.max(1, Math.round(u.saetze * faktor)) }
    ),
  };
}

export function epEintrag(datum: string): PlanEinheit {
  const tag1 = datum === EP_DATUM;
  return {
    datum,
    typ: "ep",
    titel: tag1 ? "EP – Tag 1" : "EP – Tag 2",
    beschreibung: tag1
      ? "Eignungsprüfung, Tag 1. Kein Training vor der Prüfung. Wird nicht an die Uhr gesendet."
      : "Eignungsprüfung, Tag 2. Kein zusätzliches Training. Wird nicht an die Uhr gesendet.",
  };
}

function letzteIntensitaet(datum: string, ctx: TaperKontext): PlanEinheit {
  return {
    datum,
    typ: "intervalle",
    titel: "Letzte Intensität: 5×2 Min Z5 (45 Min)",
    beschreibung:
      "Letzte Intensitätseinheit vor der EP: 5 × 2 Min zügig, 2 Min Trab-Pause. Kurz und knackig, danach nur noch Frische sammeln. Dauer ca. 45 Min.",
    struktur: intervalle(5, 120, 120, ctx.zonen, ctx.paces, "Letzte Intensität 5×2 Min"),
    erwarteterTrimp: 60,
  };
}

/** TAPER_START bis Vortag der letzten Beineinheit: normale Einheit nach der Tagesregel abschwächen (oder streichen) */
function schwaecheAb(e: PlanEinheit, regel: TaperRegel, ctx: TaperKontext): PlanEinheit | null {
  const hinweis = regel.label.startsWith("Taper") ? ` ${regel.label}.` : ` Taper: ${regel.label}.`;
  let neu: PlanEinheit | null = e;
  switch (e.typ) {
    case "ep":
      return null;
    case "lastlauf":
    case "probe_ep":
    case "langer_lauf": {
      const basis = e.typ === "langer_lauf" ? (minutenAusTitel(e.titel) ?? 45) : 45;
      const min = Math.min(regel.maxDauerMin, Math.max(20, runde5(basis * regel.umfangFaktor)));
      neu = z2Einheit(e.datum, min, ctx.zonen, `Z2-Lauf ${min} Min`, `Statt «${e.titel}»: locker in Z2.` + hinweis);
      break;
    }
    case "intervalle":
    case "huegel_intervalle": {
      if (regel.maxIntensitaet === "z5") {
        neu = {
          datum: e.datum,
          typ: "intervalle",
          titel: "Taper: Kurze Spitzen 4×60 s (37 Min)",
          beschreibung: "4 × 60 s zügig, 2 Min Trab — Frische halten, keine Ermüdung aufbauen." + hinweis,
          struktur: intervalle(4, 60, 120, ctx.zonen, ctx.paces, "Taper-Intervalle 4×60 s", 900, 600),
          erwarteterTrimp: 45,
        };
      } else {
        const min = Math.min(regel.maxDauerMin, 30);
        neu = z2Einheit(e.datum, min, ctx.zonen, `Z2-Lauf ${min} Min`, `Statt «${e.titel}»: locker in Z2.` + hinweis);
      }
      break;
    }
    case "lauf_z2": {
      const vorher = minutenAusTitel(e.titel) ?? 30;
      const min = Math.min(regel.maxDauerMin, Math.max(20, runde5(vorher * regel.umfangFaktor)));
      neu = z2Einheit(e.datum, min, ctx.zonen, `Z2-Lauf ${min} Min`, `Locker in Z2 (${ctx.zonen.z2.von}–${ctx.zonen.z2.bis} bpm).` + hinweis);
      break;
    }
    case "kraft":
    case "klimmzuege":
    case "liegestuetze":
    case "rumpf": {
      if (/benchmark/i.test(e.titel)) return null; // kein Maximaltest im Taper
      const beine =
        e.typ === "kraft" && /bein|ganzkörper/i.test(e.titel)
          ? ` Beine nur leicht — die letzte Beineinheit folgt am ${formatDatumKurz(LETZTE_BEINEINHEIT)}.`
          : "";
      const struktur = skaliereSaetze(e.struktur, regel.umfangFaktor);
      const min = einheitDauerMin(struktur);
      neu = {
        ...e,
        beschreibung: `${e.beschreibung.replace(/ Dauer ca\. \d+ Min[^.]*\./, "")} Taper: Sätze ca. −40 %, nichts steigern.${beine}${min ? ` Dauer ca. ${min} Min.` : ""}`,
        struktur,
        erwarteterTrimp: e.erwarteterTrimp != null ? Math.round(e.erwarteterTrimp * regel.umfangFaktor) : e.erwarteterTrimp,
      };
      break;
    }
    default:
      break;
  }
  return neu && passtZurRegel(neu, regel).ok ? neu : null;
}

/** Ab der letzten Intensität bzw. Beineinheit: die Einheiten des Tages kommen direkt aus der Tagesregel */
function taperVorgabe(datum: string, regel: TaperRegel, ctx: TaperKontext): PlanEinheit[] | null {
  if (datum === LETZTE_INTENSITAET) return [letzteIntensitaet(datum, ctx)];
  if (datum < LETZTE_BEINEINHEIT) return null; // sonst abschwächen statt ersetzen
  if (istEpTag(datum)) return [epEintrag(datum)];
  const z4 = ctx.zonen.z4;
  const a = ctx.ausruestung ?? AUSRUESTUNG_KEINE;
  const klimmzugSub = Math.max(2, Math.round(ctx.klimmzugMax * 0.5));
  const liegeSub = Math.max(6, Math.round(ctx.liegestuetzZiel * 0.5));
  const bw = (id: string, saetze: number, opt: { wdh?: number; dauerS?: number; pauseS?: number; notiz?: string; teil?: "warmup" | "haupt" | "cooldown" }) => {
    const def = BW_UEBUNGEN[id];
    return {
      name: def.name,
      uebungId: id,
      saetze,
      pauseS: opt.pauseS ?? 60,
      ...(opt.wdh != null ? { wdh: opt.wdh } : {}),
      ...(opt.dauerS != null ? { dauerS: opt.dauerS } : {}),
      ...(def.proSeite ? { proSeite: true } : {}),
      ...(def.sekProWdh ? { sekProWdh: def.sekProWdh } : {}),
      notiz: opt.notiz ?? def.anleitung,
      teil: opt.teil ?? "haupt",
    };
  };

  if (datum === LETZTE_BEINEINHEIT) {
    const struktur: WorkoutStruktur = {
      name: "Beine & Liegestütze (letzte Beineinheit)",
      sport: "kraft",
      uebungen: [
        bw("warmup_ganzkoerper", 1, { dauerS: 300, pauseS: 0, teil: "warmup" }),
        bw("squat", 3, { wdh: 15, notiz: "Moderat, 3–4 Wdh. Reserve" }),
        bw("reverse_lunge", 3, { wdh: 10, notiz: "Pro Seite, kontrolliert" }),
        bw("glute_bridge", 3, { wdh: 15, pauseS: 45 }),
        bw("wadenheben_einbeinig", 2, { wdh: 15, pauseS: 30 }),
        bw("ep_liegestuetz", 2, { wdh: liegeSub, pauseS: 90, notiz: "Exakte EP-Form, submaximal" }),
        bw("cooldown", 1, { dauerS: 180, pauseS: 0, teil: "cooldown" }),
      ],
    };
    return [
      {
        datum,
        typ: "kraft",
        titel: "Beine & Liegestütze (letzte Beineinheit)",
        beschreibung: `Letzte Beineinheit vor der EP: Körpergewicht, moderat, 3–4 Wiederholungen Reserve, kein Muskelversagen. Kein Lastmarsch. Dauer ca. ${einheitDauerMin(struktur)} Min.`,
        struktur,
        erwarteterTrimp: 30,
      },
    ];
  }
  if (datum === LETZTER_ZIELTEMPO_LAUF) {
    return [
      {
        datum,
        typ: "intervalle",
        titel: "Zieltempo-Lauf 38 Min (3×5 Min Z4)",
        beschreibung:
          "12 Min einlaufen mit Steigerungen, 3 × 5 Min im 5-km-Zieltempo (Z4) mit 2 Min Trab, 5 Min auslaufen. Insgesamt 15 Min Z4 — Renngefühl, keine Ermüdung.",
        struktur: {
          name: "Zieltempo 3×5 Min Z4",
          sport: "laufen",
          schritte: [
            { art: "aufwaermen", dauerTyp: "zeit", dauerWert: 720, notiz: "Locker einlaufen + 3 Steigerungen" },
            {
              art: "wiederholung",
              dauerTyp: "offen",
              wiederholungen: 3,
              schritte: [
                {
                  art: "intervall",
                  dauerTyp: "zeit",
                  dauerWert: 300,
                  ziel: ctx.paces
                    ? { typ: "pace", vonSproKm: ctx.paces.rennpace5k * 1.03, bisSproKm: ctx.paces.rennpace5k * 0.99 }
                    : { typ: "hr", vonBpm: z4.von, bisBpm: z4.bis },
                  notiz: "Zieltempo, kontrolliert (Z4)",
                },
                { art: "erholung", dauerTyp: "zeit", dauerWert: 120, notiz: "Locker traben" },
              ],
            },
            { art: "auslaufen", dauerTyp: "zeit", dauerWert: 300 },
          ],
        },
        erwarteterTrimp: 45,
      },
    ];
  }
  if (datum < SPAZIER_TAG) {
    const einheiten: PlanEinheit[] = [];
    const wt = (new Date(datum + "T12:00:00").getDay() + 6) % 7; // Mo=0
    const ersterZ2 = addTage(LETZTER_ZIELTEMPO_LAUF, 1);
    const zweiterZ2 = addTage(LETZTER_ZIELTEMPO_LAUF, 4);
    if (datum === ersterZ2 || datum === zweiterZ2) {
      const min = datum === ersterZ2 ? 30 : 25;
      einheiten.push(
        z2Einheit(datum, min, ctx.zonen, `Z2-Lauf ${min} Min flach`, `Strikt Z2 (${ctx.zonen.z2.von}–${ctx.zonen.z2.bis} bpm), flache Strecke, kein Bergablauf.`)
      );
    }
    if (datum === ersterZ2) {
      einheiten.push({
        datum,
        typ: "gtg",
        titel: `Grease the Groove submaximal (bis ${formatDatumKurz(addTage(SPAZIER_TAG, -1))})`,
        beschreibung: `Über den Tag 3–4 × ${Math.max(5, Math.round(liegeSub * 0.6))} EP-Liegestütze${
          a.klimmzugstange ? ` und 3 × ${klimmzugSub} Klimmzüge` : ""
        }, weit weg vom Versagen. Keine neuen Übungen.`,
      });
    }
    if (datum === LETZTER_RUMPF_TAG) {
      const seit = Math.round(ctx.seitZiel * 0.7);
      const dors = Math.round(ctx.dorsalZiel * 0.7);
      const struktur: WorkoutStruktur = {
        name: "Rumpf leicht + Liegestütze submaximal",
        sport: "kraft",
        metronom: true,
        uebungen: [
          bw("warmup_ganzkoerper", 1, { dauerS: 240, pauseS: 0, teil: "warmup" }),
          ...(a.klimmzugstange
            ? [bw("klimmzug", 3, { wdh: klimmzugSub, pauseS: 120, notiz: "Sauber, weit weg vom Versagen" })]
            : []),
          bw("ep_liegestuetz", 2, { wdh: liegeSub, pauseS: 90, notiz: "Exakte EP-Form, submaximal" }),
          bw("ep_seitstuetz_takt", 2, { dauerS: seit, pauseS: 60, notiz: "Ca. 70 % der Zielzeit, Metronom 60 bpm" }),
          bw("ep_rueckenstrecken_takt", 2, { dauerS: dors, pauseS: 60, notiz: "Ca. 70 % der Zielzeit, Metronom 60 bpm" }),
          bw("cooldown", 1, { dauerS: 180, pauseS: 0, teil: "cooldown" }),
        ],
      };
      einheiten.push({
        datum,
        typ: "rumpf",
        titel: `Rumpf leicht (${seit}s/${dors}s) + Liegestütze submaximal`,
        beschreibung: `Letzter, leichter Rumpftag vor der EP: 2 Sätze, ca. 70 % der Zielzeit, Liegestütze submaximal. Dauer ca. ${einheitDauerMin(struktur)} Min.`,
        struktur,
        erwarteterTrimp: 15,
      });
    }
    if (einheiten.length === 0) {
      einheiten.push({
        datum,
        typ: "ruhe",
        titel: wt >= 5 ? "Ruhetag — Spazieren" : "Ruhetag — Mobilität",
        beschreibung: "Taper: Erholung ist jetzt Training. Schlaf, Elektrolyte, Kohlenhydrate.",
      });
    }
    return einheiten;
  }
  if (datum === SPAZIER_TAG) {
    return [
      {
        datum,
        typ: "ruhe",
        titel: "Spazieren 20 Min + Mobilität",
        beschreibung: "20 Min locker spazieren, danach 10–15 Min Mobilität. Sonst nichts.",
      },
    ];
  }
  if (datum < EP_DATUM) {
    return [
      z2Einheit(
        datum,
        20,
        ctx.zonen,
        "Optional: Lockerer Lauf 20 Min",
        "Frei oder max. 20 Min ganz locker — nur, wenn die Beine danach fragen. Früh schlafen, Material bereitlegen."
      ),
    ];
  }
  if (regel.erlaubt.includes("ruhe")) {
    return [
      {
        datum,
        typ: "ruhe",
        titel: "Regeneration: Spazieren",
        beschreibung: "Nach der EP: 20–30 Min spazieren, viel schlafen, gut essen — die RS beginnt gleich.",
      },
    ];
  }
  return []; // nach der Regeneration: kein Plan (RS)
}

/**
 * Wendet die Taper-Tagesregeln auf einen generierten Wochenplan an.
 * Bis zur letzten Beineinheit werden die normalen Einheiten abgeschwächt
 * (ausser am Tag der letzten Intensität), danach kommen sie aus der
 * Tagesregel; an den EP-Tagen steht genau ein EP-Eintrag.
 */
export function wendeTaperAn(
  einheiten: PlanEinheit[],
  wochenstart: string,
  ctx: TaperKontext
): { einheiten: PlanEinheit[]; hinweise: string[] } {
  const ergebnis: PlanEinheit[] = [];
  for (let i = 0; i < 7; i++) {
    const datum = addTage(wochenstart, i);
    const regel = taperRegelFuerTag(datum);
    const tagesEinheiten = einheiten.filter((e) => e.datum === datum);
    if (!regel) {
      ergebnis.push(...tagesEinheiten);
      continue;
    }
    const vorgabe = taperVorgabe(datum, regel, ctx);
    if (vorgabe) {
      ergebnis.push(...vorgabe);
      continue;
    }
    const tag: PlanEinheit[] = [];
    for (const e of tagesEinheiten) {
      if (e.typ === "gtg") continue; // GtG im Taper nur über die Tagesregel
      const neu = e.typ === "ruhe" ? e : schwaecheAb(e, regel, ctx);
      if (!neu) continue;
      // höchstens ein Lauf pro Tag, keine doppelten Typen
      if (tag.some((t) => t.typ === neu.typ || (istLaufTyp(t.typ) && istLaufTyp(neu.typ)))) continue;
      tag.push(neu);
    }
    ergebnis.push(...tag);
  }
  // Einheiten ausserhalb der Woche (sollte nicht vorkommen) unverändert lassen
  ergebnis.push(...einheiten.filter((e) => e.datum < wochenstart || e.datum > addTage(wochenstart, 6)));

  const hinweise: string[] = [];
  const ende = addTage(wochenstart, 6);
  if (ende >= TAPER_START && wochenstart <= EP_TAG_2) {
    hinweise.push(
      `Taper ab ${formatDatumKurz(TAPER_START)}: Jeder Tag folgt einer festen Regel (Begründung beim Tag). Keine Probe-EP, kein Lastmarsch, kein Maximaltest, keine neuen Übungen.`
    );
  }
  if (wochenstart <= EP_TAG_2 && ende >= EP_DATUM) {
    hinweise.push(
      `EP am ${formatDatumKurz(EP_DATUM)} und ${formatDatumKurz(EP_TAG_2)}: Die EP-Tage sind fix, werden nicht überschrieben und nicht an die Uhr gesendet.`
    );
  }
  if (wochenstart > EP_TAG_2) {
    hinweise.push("Nach der EP: kein Trainingsplan über die Regeneration hinaus — die RS beginnt.");
  }
  return { einheiten: ergebnis, hinweise };
}

/**
 * Harte Taper-Grenzen nach dem Verteilen durchsetzen (idempotent, ohne
 * erneutes Abschwächen): verbotene Typen fliegen raus, zu lange/intensive
 * Läufe werden zu Z2 gekappt, EP-Tage enthalten nur den EP-Eintrag,
 * höchstens ein Lauf pro Tag.
 */
export function erzwingeTaperGrenzen(einheiten: PlanEinheit[], zonen: HrZonenInput): PlanEinheit[] {
  const ergebnis: PlanEinheit[] = [];
  for (const e of [...einheiten].sort((a, b) => a.datum.localeCompare(b.datum))) {
    const regel = taperRegelFuerTag(e.datum);
    if (!regel) {
      ergebnis.push(e);
      continue;
    }
    let neu: PlanEinheit | null = e;
    if (!passtZurRegel(e, regel).ok) {
      neu = null;
      if (istLaufTyp(e.typ) && regel.erlaubt.includes("lauf_z2") && regel.maxDauerMin >= 20) {
        const min = Math.min(regel.maxDauerMin, minutenAusTitel(e.titel) ?? 30);
        neu = z2Einheit(e.datum, min, zonen, `Z2-Lauf ${min} Min`, `Statt «${e.titel}»: locker in Z2. Taper: ${regel.label}.`);
      }
    }
    if (!neu) continue;
    const kandidat = neu;
    if (istLaufTyp(kandidat.typ) && ergebnis.some((v) => v.datum === kandidat.datum && istLaufTyp(v.typ))) {
      continue;
    }
    ergebnis.push(kandidat);
  }
  return ergebnis;
}
