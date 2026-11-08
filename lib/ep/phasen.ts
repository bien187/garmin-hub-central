import { addTage, montagVon, tageDiff } from "@/lib/format";
import { EP_DATUM, EP_TAG_2, LETZTE_BEINEINHEIT, LETZTE_INTENSITAET, PLAN_START, TAPER_START } from "./konstanten";
import { athlet } from "@/config/athlet";
import { phasenVorgabe } from "@/lib/engine/generatoren/rs-gym";

export interface Phase {
  nr: 1 | 2 | 3 | 4;
  name: string;
  fokus: string[];
  von: string; // ISO inklusiv
  bis: string; // ISO inklusiv
}

/** Selbsteinschätzung des Ausgangsniveaus — steuert die Länge der Grundlagenphase */
export type Leistungsniveau = "sehr_fit" | "fit" | "einsteiger";

/** Standardniveau aus der Athletenkonfiguration (im Profil überschreibbar) */
const NIVEAU_STANDARD: Leistungsniveau = athlet.training.niveau;

/**
 * Anteil der Wochen vor dem Taper, der auf Grundlage bzw. spezifische
 * Vorbereitung entfällt (Rest = Aufbau). Wer schon sehr fit ist, braucht
 * weniger allgemeine Grundlage und kann früher spezifisch werden.
 */
const ANTEILE: Record<Leistungsniveau, { grundlage: number; spezifisch: number }> = {
  sehr_fit: { grundlage: 0.25, spezifisch: 0.3 },
  fit: { grundlage: 0.35, spezifisch: 0.3 },
  einsteiger: { grundlage: 0.45, spezifisch: 0.25 },
};

/**
 * Phasengrenzen aus dem verfügbaren Zeitraum (PLAN_START bis Taper) und dem
 * Niveau. Grenzen liegen auf Montagen, damit eine Plan-Woche nie zwei
 * Aufbauphasen mischt. Rein und deterministisch — derselbe Anker ergibt
 * jeden Tag dieselben Phasen (der Plan „springt" nicht).
 */
export function phasenGrenzen(
  niveau: Leistungsniveau = NIVEAU_STANDARD,
  start: string = PLAN_START
): { grundlageBis: string; aufbauBis: string; spezifischBis: string; wochenVorTaper: number } {
  const wochen = Math.max(0, tageDiff(start, TAPER_START)) / 7;
  const a = ANTEILE[niveau];
  const grundlageW = Math.max(1, Math.round(wochen * a.grundlage));
  const spezifischW = Math.max(1, Math.round(wochen * a.spezifisch));
  const grundlageBis = addTage(start, grundlageW * 7 - 1);
  // Spezifisch beginnt am Montag ~spezifischW Wochen vor dem Taper
  let spezStart = montagVon(addTage(TAPER_START, -spezifischW * 7));
  if (spezStart <= grundlageBis) spezStart = addTage(grundlageBis, 1);
  return {
    grundlageBis,
    aufbauBis: addTage(spezStart, -1),
    spezifischBis: addTage(TAPER_START, -1),
    wochenVorTaper: Math.round(wochen * 10) / 10,
  };
}

/**
 * 4-Phasen-Rahmenplan bis zum Ziel. Zwei Modelle (config: training.phasenModell):
 *  - „fest": Kalendergrenzen und Fokus stehen in der Athletenkonfiguration
 *    (Ben: Phase 3 endet am Vortag des Tapers, Taper bis EP-Tag 2).
 *  - „abgeleitet": Grenzen aus Zeitraum und Niveau (`phasenGrenzen`), Fokus
 *    für Körpergewicht, Läufe, flexible Tage, Einheiten ≤ 45 Min (Jere).
 * Die Tagesregeln des Tapers stehen in `lib/engine/taper.ts`.
 */
export function berechnePhasen(niveau: Leistungsniveau = NIVEAU_STANDARD): Phase[] {
  const fest = athlet.training.phasen;
  if (athlet.ziel.art === "rs") return rsPhasen();
  if (athlet.training.phasenModell === "fest" && fest) {
    return fest.map((p) => ({ ...p, fokus: [...p.fokus] }));
  }
  return abgeleitetePhasen(niveau);
}

/**
 * RS-Phasen (Joël): aus den Restwochen bis zur Einrückung abgeleitet —
 * Basis (> 19 Wochen), Aufbau (10–19), Militärspezifisch (3–9),
 * Einrücken (≤ 2). Grenzen und Fokus aus `phasenVorgabe` (rs-gym),
 * restwochen = ⌈Tage/7⌉ → Wechsel nach 133, 63 und 14 Tagen vor dem Termin.
 */
function rsPhasen(): Phase[] {
  const d = EP_DATUM;
  const grenzen: [1 | 2 | 3 | 4, string, string][] = [
    [1, PLAN_START, addTage(d, -134)],
    [2, addTage(d, -133), addTage(d, -64)],
    [3, addTage(d, -63), addTage(d, -15)],
    [4, addTage(d, -14), d],
  ];
  const restw = { 1: 20, 2: 10, 3: 3, 4: 2 } as const;
  return grenzen.map(([nr, von, bis]) => {
    const v = phasenVorgabe(restw[nr]);
    return { nr, name: v.name, von, bis, fokus: [v.fokus] };
  });
}

function abgeleitetePhasen(niveau: Leistungsniveau): Phase[] {
  const g = phasenGrenzen(niveau);
  return [
    {
      nr: 1,
      name: "Grundlage",
      von: "2026-01-01",
      bis: g.grundlageBis,
      fokus: [
        "Ausdauer-Standortbestimmung aus den Garmin-Läufen, 2–3 Läufe/Woche, Grossteil strikt Z2",
        "EP-Liegestütz-Technik (Bauchlage, Handwechsel) und Kraftausdauer am Boden",
        "Seitliche und dorsale Rumpfkette im Sekundentakt (Metronom 60 bpm) lernen",
        "Benchmarks erfassen: Liegestütze 60 s, Rumpf seitlich, Rumpf dorsal",
      ],
    },
    {
      nr: 2,
      name: "Aufbau",
      von: addTage(g.grundlageBis, 1),
      bis: g.aufbauBis,
      fokus: [
        "1 Qualitätslauf/Woche: Intervalle bzw. Schwelle im Wechsel, max. 45 Min",
        "Liegestütze: Dichte und Volumen steigern (Sätze, kürzere Pausen)",
        "Rumpf: Zielzeiten im Sekundentakt progressiv Richtung EP-Ziel",
        "Beine einbeinig (Reverse Lunges, Single-Leg-Varianten) für den Marsch",
        "Letzte Aufbauwoche = Entlastung (−30 %)",
      ],
    },
    {
      nr: 3,
      name: "Spezifisch",
      von: addTage(g.aufbauBis, 1),
      bis: g.spezifischBis,
      fokus: [
        "Prüfungsnahe Formate: 60-s-Liegestütz-Sätze, Rumpf im EP-Takt bis zur Zielzeit",
        "5 km im Zieltempo (ohne Last, falls kein Marschgewicht vorhanden)",
        "Eine Probe-EP in EP-Reihenfolge",
        "Schwächste Disziplin gezielt nachschärfen",
      ],
    },
    {
      nr: 4,
      name: "Taper",
      von: TAPER_START,
      bis: EP_TAG_2,
      fokus: [
        `Umfang −40 %, letzte Intensität am ${kurzdatum(LETZTE_INTENSITAET)}`,
        `${kurzdatum(LETZTE_BEINEINHEIT)} letzte Beineinheit, danach nur noch Z2 bis 30 Min`,
        "Liegestütze und Rumpf nur noch submaximal, keine neuen Übungen",
        "Zwei Tage vor der EP nur Spazieren und Mobilität — Schlaf, Essen, Material",
      ],
    },
  ];
}

function kurzdatum(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${Number(d)}.${Number(m)}.`;
}

/**
 * Phase eines Datums. Vor Phase 1 → Phase 1; nach dem zweiten EP-Tag bleibt
 * es bei Phase 4 (RS-Start, der Plan liefert dann Regeneration bzw. keinen
 * Plan, der Countdown meldet „EP absolviert").
 */
export function aktuellePhase(heute: string, niveau: Leistungsniveau = NIVEAU_STANDARD): Phase {
  const phasen = berechnePhasen(niveau);
  for (const p of phasen) {
    if (heute >= p.von && heute <= p.bis) return p;
  }
  return heute < phasen[0].von ? phasen[0] : phasen[3];
}

/** Ist die Woche ab `montag` die Entlastungswoche (letzte Aufbauwoche, Aufbau ≥ 3 Wochen)? */
export function istEntlastungswoche(montag: string, niveau: Leistungsniveau = NIVEAU_STANDARD): boolean {
  const p = berechnePhasen(niveau)[1];
  const aufbauWochen = Math.round((tageDiff(p.von, p.bis) + 1) / 7);
  if (aufbauWochen < 3) return false;
  return montagVon(p.bis) === montag;
}

export interface Countdown {
  wochen: number;
  tage: number;
  gesamtTage: number;
  /** erst nach EP Tag 2 */
  vorbei: boolean;
  /** 1 bzw. 2 an den beiden EP-Tagen, sonst null */
  epTag: 1 | 2 | null;
}

/** Countdown bis Tag 1 der EP; an beiden EP-Tagen 0, „vorbei" erst nach Tag 2 */
export function epCountdown(heute: string): Countdown {
  // RS-Ziel: kein Prüfungstag (Countdown bis zur Einrückung)
  const epTag = !athlet.features.epModul ? null : heute === EP_DATUM ? 1 : heute === EP_TAG_2 ? 2 : null;
  if (tageDiff(heute, EP_TAG_2) < 0) return { wochen: 0, tage: 0, gesamtTage: 0, vorbei: true, epTag: null };
  const diff = Math.max(0, tageDiff(heute, EP_DATUM));
  return {
    wochen: Math.floor(diff / 7),
    tage: diff % 7,
    gesamtTage: diff,
    vorbei: false,
    epTag,
  };
}

/** Restwochen (aufgerundet) bis zur EP — Basis für Plan-Interpolationen */
export function restwochen(heute: string): number {
  return Math.max(0, Math.ceil(tageDiff(heute, EP_DATUM) / 7));
}
