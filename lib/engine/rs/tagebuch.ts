/**
 * RS-Trainingssystem (Joël, features.rsTrainingssystem) — übernommen aus
 * bien187/garmin-hub-joel (lib/engine/tagebuch.ts, Stand 2b0cf79), inhaltlich unverändert.
 */
/**
 * Trainingstagebuch — Fragenkataloge pro Einheitstyp + Validierung.
 * Client-sicher (kein DB-Import). Skalen, Auswahl, Mehrfachauswahl und
 * optionale Freitexte, damit die Befragung in unter zwei Minuten erledigt ist.
 */
import { z } from "zod";
import { LOKALISATIONEN } from "./beschwerden";

export type TagebuchTyp = "lauf" | "kraft" | "marsch" | "mobility" | "ausdauer";

export type Frage =
  | { id: string; art: "skala"; label: string; min: number; max: number; minLabel?: string; maxLabel?: string; pflicht?: boolean; hinweis?: string }
  | { id: string; art: "auswahl"; label: string; optionen: { id: string; label: string }[]; pflicht?: boolean }
  | { id: string; art: "mehrfach"; label: string; optionen: { id: string; label: string }[] }
  | { id: string; art: "zahl"; label: string; einheit: string; min: number; max: number; schritt?: number }
  | { id: string; art: "text"; label: string; platzhalter?: string };

const JA_NEIN_TEILS = [
  { id: "ja", label: "Ja" },
  { id: "teils", label: "Teilweise" },
  { id: "nein", label: "Nein" },
];

const SCHMERZ = (id: string, label: string, pflicht = true): Frage => ({
  id,
  art: "skala",
  label,
  min: 0,
  max: 10,
  minLabel: "kein",
  maxLabel: "stark",
  pflicht,
});

/** Fragen, die jede Einheit stellt */
const ALLGEMEIN: Frage[] = [
  { id: "rpe", art: "skala", label: "Wie anstrengend war die Einheit?", min: 1, max: 10, minLabel: "sehr leicht", maxLabel: "maximal", pflicht: true },
  { id: "energieVor", art: "skala", label: "Energie vor dem Training", min: 1, max: 10, minLabel: "leer", maxLabel: "voll" },
  { id: "befindenNach", art: "auswahl", label: "Wohlbefinden nach dem Training", pflicht: true, optionen: [
    { id: "gut", label: "Gut" },
    { id: "ok", label: "Okay" },
    { id: "erschoepft", label: "Erschöpft" },
    { id: "schlecht", label: "Schlecht" },
  ] },
  SCHMERZ("schmerzVor", "Schmerzen vor der Einheit"),
  SCHMERZ("schmerzWaehrend", "Schmerzen während der Einheit"),
  SCHMERZ("schmerzNach", "Schmerzen direkt danach"),
];

const LOK_OPTIONEN = LOKALISATIONEN.map((l) => ({ id: l.id, label: l.label }));

export const FRAGEN: Record<TagebuchTyp, Frage[]> = {
  lauf: [
    ...ALLGEMEIN,
    { id: "beschwerdenOrt", art: "mehrfach", label: "Wo waren Beschwerden spürbar?", optionen: LOK_OPTIONEN },
    { id: "laufstilEinfluss", art: "auswahl", label: "Haben Beschwerden den Laufstil beeinflusst?", optionen: [
      { id: "nein", label: "Nein" },
      { id: "leicht", label: "Leicht" },
      { id: "deutlich", label: "Deutlich (Schonhaltung)" },
    ] },
    { id: "paceEingehalten", art: "auswahl", label: "Zielpace eingehalten?", optionen: JA_NEIN_TEILS },
    { id: "hfEingehalten", art: "auswahl", label: "Zielpuls eingehalten?", optionen: JA_NEIN_TEILS },
    { id: "beineFuesse", art: "skala", label: "Gefühl in Beinen und Füssen", min: 1, max: 5, minLabel: "schwer/wund", maxLabel: "leicht/frisch" },
    SCHMERZ("schmerzFolgetag", "Beschwerden am Folgetag (nachtragen)", false),
    { id: "notiz", art: "text", label: "Hinweise", platzhalter: "Untergrund, Schuhe, Wetter, Besonderheiten …" },
  ],
  kraft: [
    ...ALLGEMEIN,
    { id: "uebungenAbsolviert", art: "auswahl", label: "Alle geplanten Übungen absolviert?", optionen: JA_NEIN_TEILS, pflicht: true },
    { id: "gewichteWdh", art: "text", label: "Gewichte und Wiederholungen", platzhalter: "z. B. Beinpresse 3×10 @ 80 kg, Leg Curl 3×12 @ 35 kg" },
    { id: "technikSchwierig", art: "auswahl", label: "Technische Schwierigkeiten?", optionen: [
      { id: "nein", label: "Keine" },
      { id: "leicht", label: "Bei einer Übung" },
      { id: "mehrere", label: "Bei mehreren" },
    ] },
    { id: "belasteteMuskeln", art: "mehrfach", label: "Besonders belastete Muskelgruppen", optionen: [
      { id: "brust", label: "Brust" }, { id: "ruecken", label: "Rücken" }, { id: "schultern", label: "Schultern" },
      { id: "bizeps", label: "Bizeps" }, { id: "trizeps", label: "Trizeps" }, { id: "quadrizeps", label: "Oberschenkel vorne" },
      { id: "hamstrings", label: "Oberschenkel hinten" }, { id: "gesaess", label: "Gesäss" }, { id: "waden", label: "Waden" },
      { id: "rumpf", label: "Rumpf" }, { id: "unterer_ruecken", label: "Unterer Rücken" },
    ] },
    { id: "belastungAngemessen", art: "auswahl", label: "War die Belastung angemessen?", optionen: [
      { id: "zu_leicht", label: "Zu leicht" },
      { id: "passend", label: "Passend" },
      { id: "zu_schwer", label: "Zu schwer" },
    ], pflicht: true },
    { id: "notiz", art: "text", label: "Hinweise" },
  ],
  marsch: [
    ...ALLGEMEIN,
    { id: "distanzKm", art: "zahl", label: "Distanz", einheit: "km", min: 0, max: 60, schritt: 0.1 },
    { id: "hoehenmeter", art: "zahl", label: "Höhenmeter", einheit: "Hm", min: 0, max: 3000, schritt: 10 },
    { id: "dauerMin", art: "zahl", label: "Dauer", einheit: "min", min: 0, max: 600, schritt: 5 },
    { id: "rucksackKg", art: "zahl", label: "Rucksackgewicht", einheit: "kg", min: 0, max: 30, schritt: 0.5 },
    { id: "schuhwerk", art: "auswahl", label: "Schuhwerk", optionen: [
      { id: "laufschuhe", label: "Laufschuhe" },
      { id: "wanderschuhe", label: "Wanderschuhe" },
      { id: "kampfstiefel", label: "Kampfstiefel" },
      { id: "andere", label: "Andere" },
    ] },
    { id: "druckstellen", art: "mehrfach", label: "Druckstellen oder Blasen", optionen: [
      { id: "keine", label: "Keine" }, { id: "ferse", label: "Ferse" }, { id: "zehen", label: "Zehen" },
      { id: "ballen", label: "Fussballen" }, { id: "knoechel", label: "Knöchel" }, { id: "schulter", label: "Schulter/Rucksack" },
    ] },
    { id: "beschwerdenOrt", art: "mehrfach", label: "Fuss-, Knie- oder Rückenbeschwerden", optionen: LOK_OPTIONEN },
    { id: "notiz", art: "text", label: "Hinweise", platzhalter: "Route, Gelände, Wetter …" },
  ],
  mobility: [
    ...ALLGEMEIN.filter((f) => f.id !== "energieVor"),
    { id: "uebungenAbsolviert", art: "auswahl", label: "Alle Übungen abgeschlossen?", optionen: JA_NEIN_TEILS, pflicht: true },
    { id: "schwierigkeit", art: "skala", label: "Subjektive Schwierigkeit", min: 1, max: 5, minLabel: "leicht", maxLabel: "schwer" },
    { id: "beweglichkeitVor", art: "skala", label: "Beweglichkeit vor der Einheit", min: 1, max: 5, minLabel: "steif", maxLabel: "frei" },
    { id: "beweglichkeitNach", art: "skala", label: "Beweglichkeit nach der Einheit", min: 1, max: 5, minLabel: "steif", maxLabel: "frei" },
    { id: "unangenehm", art: "mehrfach", label: "Unangenehme Gelenkpositionen oder Schmerzen", optionen: [
      { id: "keine", label: "Keine" }, { id: "sprunggelenk", label: "Sprunggelenk" }, { id: "knie", label: "Knie" },
      { id: "huefte", label: "Hüfte" }, { id: "ruecken", label: "Rücken" }, { id: "schulter", label: "Schulter" }, { id: "handgelenk", label: "Handgelenk" },
    ] },
    { id: "notiz", art: "text", label: "Hinweise" },
  ],
  ausdauer: [
    ...ALLGEMEIN,
    { id: "geraet", art: "auswahl", label: "Gerät", optionen: [
      { id: "ergometer", label: "Ergometer" },
      { id: "crosstrainer", label: "Crosstrainer" },
      { id: "gehen", label: "Zügiges Gehen" },
      { id: "anderes", label: "Anderes" },
    ] },
    { id: "hfEingehalten", art: "auswahl", label: "Zielpuls eingehalten?", optionen: JA_NEIN_TEILS },
    { id: "beineFuesse", art: "skala", label: "Gefühl in Beinen und Füssen", min: 1, max: 5, minLabel: "schwer", maxLabel: "frisch" },
    { id: "notiz", art: "text", label: "Hinweise" },
  ],
};

export const TAGEBUCH_TYP_LABEL: Record<TagebuchTyp, string> = {
  lauf: "Lauf",
  kraft: "Kraft",
  marsch: "Wandern / Marsch",
  mobility: "Mobility",
  ausdauer: "Ausdauer",
};

/** Plan-Typ → Tagebuch-Typ */
export function tagebuchTypFuerPlan(planTyp: string): TagebuchTyp {
  if (["lauf_z2", "run_walk", "langer_lauf", "intervalle"].includes(planTyp)) return "lauf";
  if (["wandern", "marsch"].includes(planTyp)) return "marsch";
  if (planTyp === "mobility") return "mobility";
  if (["ausdauer_ga", "alternativ"].includes(planTyp)) return "ausdauer";
  return "kraft";
}

/** Garmin-Aktivitätstyp → Tagebuch-Typ */
export function tagebuchTypFuerAktivitaet(aktTyp: string): TagebuchTyp {
  const t = aktTyp.toLowerCase();
  if (t.includes("running")) return "lauf";
  if (t.includes("hiking") || t.includes("walking")) return "marsch";
  if (t.includes("yoga") || t.includes("stretch") || t.includes("pilates")) return "mobility";
  if (t.includes("strength")) return "kraft";
  if (t.includes("cycling") || t.includes("elliptical") || t.includes("cardio") || t.includes("rowing")) return "ausdauer";
  return "kraft";
}

/** zod-Schema für die Antworten eines Typs — passt sich dem Katalog an */
export function antwortenSchema(typ: TagebuchTyp) {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const f of FRAGEN[typ]) {
    let s: z.ZodTypeAny;
    switch (f.art) {
      case "skala":
        s = z.number().int().min(f.min).max(f.max);
        break;
      case "zahl":
        s = z.number().min(f.min).max(f.max);
        break;
      case "auswahl":
        s = z.enum(f.optionen.map((o) => o.id) as [string, ...string[]]);
        break;
      case "mehrfach":
        s = z.array(z.enum(f.optionen.map((o) => o.id) as [string, ...string[]])).max(f.optionen.length);
        break;
      case "text":
        s = z.string().max(2000);
        break;
    }
    shape[f.id] = (f as { pflicht?: boolean }).pflicht ? s : s.nullable().optional();
  }
  return z.object(shape).strict();
}

export type Antworten = Record<string, unknown>;

/** Höchster Schmerzwert (0–10) aus einem Antwortsatz — für die Verträglichkeit */
export function schmerzMaxAusAntworten(a: Antworten | null | undefined): number {
  if (!a) return 0;
  let m = 0;
  for (const k of ["schmerzVor", "schmerzWaehrend", "schmerzNach", "schmerzFolgetag"]) {
    const v = a[k];
    if (typeof v === "number" && v > m) m = v;
  }
  return m;
}

/** Pflichtfragen beantwortet? */
export function istVollstaendig(typ: TagebuchTyp, a: Antworten): boolean {
  return FRAGEN[typ].every((f) => {
    if (!(f as { pflicht?: boolean }).pflicht) return true;
    const v = a[f.id];
    return v !== undefined && v !== null && v !== "";
  });
}
