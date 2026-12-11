/**
 * Trainingsblock — rein, client-sicher (kein DB-Import).
 *
 * Das Programm läuft in wiederkehrenden 4-Wochen-Blöcken: drei Aufbauwochen
 * mit wechselndem Intervall-Schwerpunkt, danach eine Entlastungswoche. Der
 * Rhythmus ist kalendarisch fix (Anker: `PROGRAMM_START`), damit jede Woche
 * eindeutig einer Blockwoche zugeordnet ist — auch rückwirkend.
 */

import { montagVon, tageDiff } from "@/lib/format";
import { athlet } from "@/config/athlet";

/** Montag der ersten Woche des Programms (config: ziel.vorbereitungAb) */
export const PROGRAMM_START = athlet.ziel.vorbereitungAb;

export type BlockWoche = 1 | 2 | 3 | 4;

/**
 * Form der harten Laufeinheit. Standard ist das norwegische 4×4
 * (Entlastungswoche: 3 Intervalle); vereinzelt zur Abwechslung Hügel,
 * Tempo oder lockere Spitzen — siehe `intervallForm()`.
 */
export type IntervallForm = "norwegisch" | "norwegisch_entlastung" | "huegel" | "tempo" | "spitzen";

export interface Trainingsblock {
  /** 1–3 Aufbau, 4 Entlastung */
  woche: BlockWoche;
  /** fortlaufender Wochenindex seit Programmstart (0 = erste Woche, davor negativ) */
  index: number;
  /** Kurzname, z. B. „Aufbau 2" */
  name: string;
  /** Schwerpunkt der Woche in wenigen Worten */
  fokus: string;
  entlastung: boolean;
  /** Form der harten Laufeinheit dieser Woche */
  intervall: IntervallForm;
}

const NAME: Record<BlockWoche, string> = { 1: "Aufbau 1", 2: "Aufbau 2", 3: "Aufbau 3", 4: "Entlastung" };

const FOKUS: Record<IntervallForm, string> = {
  norwegisch: "Norwegisches 4×4",
  norwegisch_entlastung: "Erholen und Frische sammeln",
  huegel: "Hügel und Laufkraft",
  tempo: "Tempo an der Schwelle",
  spitzen: "Erholen und Frische sammeln",
};

/** Reihenfolge der Abwechslung: je 4-Wochen-Block genau eine, reihum */
export const ABWECHSLUNG = ["huegel", "tempo", "spitzen"] as const;

const blockWocheVon = (index: number) => ((((index % 4) + 4) % 4) + 1) as BlockWoche;

/**
 * Intervallform einer Woche (Wochenindex seit Programmstart). Standard ist
 * das norwegische 4×4. Pro 4-Wochen-Block genau EINE Abwechslung, reihum:
 * Hügel (Woche 3) → Tempo (Woche 3) → lockere Spitzen (statt 3×4 in der
 * Entlastungswoche). Damit sind 3 von 4 Wochen ein 4×4.
 */
export function intervallForm(index: number): IntervallForm {
  const woche = blockWocheVon(index);
  const reihum = ABWECHSLUNG[(((Math.floor(index / 4) % 3) + 3) % 3)];
  if (woche === 3 && (reihum === "huegel" || reihum === "tempo")) return reihum;
  if (woche === 4) return reihum === "spitzen" ? "spitzen" : "norwegisch_entlastung";
  return "norwegisch";
}

/** Blockwoche eines beliebigen Datums (massgebend ist der Montag der Woche) */
export function trainingsblock(datum: string): Trainingsblock {
  const index = Math.floor(tageDiff(PROGRAMM_START, montagVon(datum)) / 7);
  const woche = blockWocheVon(index);
  const intervall = intervallForm(index);
  return { woche, index, name: NAME[woche], fokus: FOKUS[intervall], entlastung: woche === 4, intervall };
}
