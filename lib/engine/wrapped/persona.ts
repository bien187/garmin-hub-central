/**
 * Garmin Wrapped — Kapitel „Deine Garmin-Persona". Rein und deterministisch.
 *
 * Jede Persona hat eine messbare Regel mit Schwelle. Der Erfüllungsgrad
 * (`staerke`) ist Wert ÷ Schwelle; gewählt wird die Persona mit dem höchsten
 * Erfüllungsgrad, sofern er ≥ 1 ist (Schwelle erreicht). Bei Gleichstand
 * entscheidet die feste Reihenfolge von PERSONA_IDS. Nichts ist zufällig.
 *
 * Mengen-Schwellen (Höhenmeter, Stunden, Anzahl) gelten für ein volles Jahr
 * und werden auf den Zeitraum ab der ersten Aktivität des Jahres skaliert
 * (mindestens ein Viertel) — wer im August begonnen hat, wird nicht an
 * zwölf Monaten gemessen.
 *
 * Mindestdaten: 15 Aktivitäten in mindestens 6 verschiedenen Wochen.
 */
import { tageDiff } from "@/lib/format";
import { jahresEnde } from "./jahr";
import {
  AUSDAUER_SPORTARTEN,
  PERSONA_IDS,
  SPORT_NAME,
  type Entwicklung,
  type Jahreszahlen,
  type Konstanz,
  type Persona,
  type PersonaId,
  type SportWert,
  type WrappedAktivitaet,
} from "./typen";

export const PERSONA_MINDESTENS = { aktivitaeten: 15, aktiveWochen: 6 } as const;

/** Schwellen für ein volles Jahr */
export const PERSONA_SCHWELLEN = {
  hoehenmeter: 10_000,
  regelmaessigkeit: 0.85,
  serieWochenMin: 8,
  ausdauerStunden: 100,
  ausdauerAnteil: 0.6,
  sportartenMitFuenf: 4,
  maxAnteilAllrounder: 0.5,
  vo2maxDelta: 2,
  aerobProzent: 3,
  krafteinheiten: 40,
  kraftAnteil: 0.35,
  langeEinheiten: 10,
  langeEinheitS: 2 * 3600,
  intensiveEinheiten: 20,
  intensivAnteil: 0.25,
  teAnaerobIntensiv: 2.5,
} as const;

const TEXTE: Record<PersonaId, { name: string; untertitel: string }> = {
  mountain_goat: { name: "Mountain Goat", untertitel: "Kein Anstieg zu steil, kein Gipfel zu weit." },
  consistency_king: { name: "Consistency King", untertitel: "Woche für Woche drangeblieben." },
  endurance_machine: { name: "Endurance Machine", untertitel: "Stunden um Stunden in Bewegung." },
  allrounder: { name: "Allrounder", untertitel: "Vielseitig unterwegs, in keiner Schublade." },
  performance_builder: { name: "Performance Builder", untertitel: "Messbar stärker als zu Jahresbeginn." },
  powerhouse: { name: "Powerhouse", untertitel: "Kraft ist dein Fundament." },
  voyager: { name: "Voyager", untertitel: "Lange Einheiten sind dein Revier." },
  sprinter: { name: "Sprinter", untertitel: "Du gehst gern an die Grenze." },
};

export interface PersonaEingabe {
  jahr: number;
  heute: string;
  akts: readonly WrappedAktivitaet[];
  zahlen: Jahreszahlen;
  sportarten: readonly SportWert[];
  konstanz: Konstanz;
  entwicklung: Entwicklung;
}

const fmt = (n: number, stellen = 0) => n.toLocaleString("de-CH", { maximumFractionDigits: stellen });

/** Anteil des Jahres ab der ersten Aktivität (0.25–1) */
export function zeitraumFaktor(akts: readonly WrappedAktivitaet[], jahr: number, heute: string): number {
  if (!akts.length) return 1;
  const erste = akts.reduce((m, a) => (a.datum < m ? a.datum : m), akts[0].datum);
  const tage = tageDiff(erste, jahresEnde(jahr, heute)) + 1;
  return Math.min(1, Math.max(0.25, tage / 365));
}

interface Pruefung {
  id: PersonaId;
  staerke: number;
  begruendung: string[];
}

function pruefe(e: PersonaEingabe): Pruefung[] {
  const S = PERSONA_SCHWELLEN;
  const f = zeitraumFaktor(e.akts, e.jahr, e.heute);
  const { zahlen, sportarten, konstanz, entwicklung, akts } = e;
  const out: Pruefung[] = [];

  // Mountain Goat: Höhenmeter
  const hm = zahlen.hoehenmeter ?? 0;
  out.push({
    id: "mountain_goat",
    staerke: hm / (S.hoehenmeter * f),
    begruendung: [`${fmt(hm)} Höhenmeter aus eigener Kraft`],
  });

  // Consistency King: Regelmässigkeit, nur mit echter Wochenserie
  const serie = konstanz.serieWochen?.wochen ?? 0;
  out.push({
    id: "consistency_king",
    staerke: serie >= S.serieWochenMin ? konstanz.regelmaessigkeit / S.regelmaessigkeit : 0,
    begruendung: [
      `In ${fmt(zahlen.aktiveWochen)} von ${fmt(zahlen.wochenImZeitraum)} Wochen trainiert`,
      `${fmt(serie)} Wochen am Stück`,
    ],
  });

  // Endurance Machine: Ausdauerstunden mit hohem Ausdaueranteil
  const ausdauerS = sportarten.filter((s) => AUSDAUER_SPORTARTEN.includes(s.sport)).reduce((x, s) => x + s.dauerS, 0);
  const ausdauerAnteil = zahlen.dauerS > 0 ? ausdauerS / zahlen.dauerS : 0;
  out.push({
    id: "endurance_machine",
    staerke: ausdauerAnteil >= S.ausdauerAnteil ? ausdauerS / 3600 / (S.ausdauerStunden * f) : 0,
    begruendung: [`${fmt(ausdauerS / 3600)} Stunden Ausdauer`, `${fmt(ausdauerAnteil * 100)} % deiner Trainingszeit`],
  });

  // Allrounder: mehrere Sportarten mit je ≥ 5 Einheiten, keine dominiert
  const vielseitig = sportarten.filter((s) => s.aktivitaeten >= 5);
  const maxAnteil = sportarten.reduce((m, s) => Math.max(m, s.anteilDauer), 0);
  out.push({
    id: "allrounder",
    staerke: maxAnteil <= S.maxAnteilAllrounder ? vielseitig.length / S.sportartenMitFuenf : 0,
    begruendung: [
      `${vielseitig.length} Sportarten mit mindestens 5 Einheiten`,
      vielseitig.map((s) => SPORT_NAME[s.sport]).join(", "),
    ].filter(Boolean),
  });

  // Performance Builder: messbare Leistungsentwicklung
  const vo2 = entwicklung.vo2max?.delta ?? null;
  const aerob = entwicklung.aerob?.prozent ?? null;
  const pb = Math.max(vo2 != null ? vo2 / S.vo2maxDelta : 0, aerob != null ? aerob / S.aerobProzent : 0);
  out.push({
    id: "performance_builder",
    staerke: pb,
    begruendung: [
      ...(vo2 != null ? [`VO₂max ${vo2 >= 0 ? "+" : "−"}${fmt(Math.abs(vo2), 1)}`] : []),
      ...(aerob != null ? [`Aerobic Performance ${aerob >= 0 ? "+" : "−"}${fmt(Math.abs(aerob), 1)} %`] : []),
    ],
  });

  // Powerhouse: viel Krafttraining mit hohem Anteil
  const kraft = sportarten.find((s) => s.sport === "kraft");
  const kraftN = kraft?.aktivitaeten ?? 0;
  out.push({
    id: "powerhouse",
    staerke: (kraft?.anteilAnzahl ?? 0) >= S.kraftAnteil ? kraftN / (S.krafteinheiten * f) : 0,
    begruendung: [`${fmt(kraftN)} Krafttrainings`, `${fmt((kraft?.anteilAnzahl ?? 0) * 100)} % deiner Einheiten`],
  });

  // Voyager: lange Einheiten
  const lang = akts.filter((a) => a.dauerS >= S.langeEinheitS).length;
  out.push({
    id: "voyager",
    staerke: lang / (S.langeEinheiten * f),
    begruendung: [`${fmt(lang)} Einheiten über 2 Stunden`],
  });

  // Sprinter: hohe anaerobe Trainingswirkung (Garmin) bei vielen Einheiten
  const mitTe = akts.filter((a) => a.teAnaerob != null);
  const intensiv = mitTe.filter((a) => (a.teAnaerob as number) >= S.teAnaerobIntensiv).length;
  const anteil = mitTe.length ? intensiv / mitTe.length : 0;
  out.push({
    id: "sprinter",
    staerke: anteil >= S.intensivAnteil ? intensiv / (S.intensiveEinheiten * f) : 0,
    begruendung: [`${fmt(intensiv)} Einheiten mit hoher anaerober Wirkung`, `${fmt(anteil * 100)} % deiner Einheiten`],
  });

  return out.map((p) => ({ ...p, staerke: Number.isFinite(p.staerke) ? Math.round(p.staerke * 100) / 100 : 0 }));
}

export function bestimmePersona(e: PersonaEingabe): Persona | null {
  if (e.zahlen.aktivitaeten < PERSONA_MINDESTENS.aktivitaeten || e.zahlen.aktiveWochen < PERSONA_MINDESTENS.aktiveWochen) return null;
  const pruefungen = pruefe(e);
  const reihenfolge = (id: PersonaId) => PERSONA_IDS.indexOf(id);
  const sieger = [...pruefungen].sort((a, b) => b.staerke - a.staerke || reihenfolge(a.id) - reihenfolge(b.id))[0];
  if (!sieger || sieger.staerke < 1) return null;
  return {
    id: sieger.id,
    ...TEXTE[sieger.id],
    begruendung: sieger.begruendung,
    staerke: sieger.staerke,
    kandidaten: pruefungen.map((p) => ({ id: p.id, staerke: p.staerke })),
  };
}
