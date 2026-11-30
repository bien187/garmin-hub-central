/**
 * RS-Trainingssystem (Joël, features.rsTrainingssystem) — übernommen aus
 * bien187/garmin-hub-joel (lib/engine/vertraeglichkeit.ts, Stand 2b0cf79), inhaltlich unverändert.
 */
/**
 * Verträglichkeitsprüfung: Entscheidet, ob Lauf- und Marschbelastung
 * gesteigert werden dürfen — aus Beschwerden, Tagebuch-Schmerzwerten und
 * tatsächlich absolvierten Einheiten. Beschwerden haben Vorrang vor jedem
 * Garmin-Readiness-Wert. Keine Diagnose: bei Warnsignalen wird auf eine
 * medizinische Abklärung hingewiesen.
 */

import { istLaufRelevant, warnsignalLabel } from "./beschwerden";

export interface BeschwerdeKurz {
  /** ISO-Zeitpunkt */
  zeitpunkt: string;
  intensitaet: number;
  lokalisation: string;
  warnsignale: string[];
  trainingAuswirkung: string;
}

export interface TagebuchSchmerz {
  datum: string;
  /** 0–10, höchster Wert aus „während", „nach", „Folgetag" */
  schmerzMax: number;
}

export interface VertraeglichkeitInput {
  heute: string;
  /** Beschwerden der letzten 14 Tage */
  beschwerden: BeschwerdeKurz[];
  /** Tagebuch-Schmerzwerte der letzten 14 Tage */
  tagebuch: TagebuchSchmerz[];
  /** Geplante Lauf-/Geh-Einheiten der Vorwoche und wie viele absolviert wurden */
  vorwoche: { geplant: number; absolviert: number };
}

export type Stufe = "gruen" | "gelb" | "rot";

export interface Vertraeglichkeit {
  stufe: Stufe;
  /** Lauf-/Gehumfang und Rucksack dürfen diese Woche steigen */
  steigernErlaubt: boolean;
  /** Laufen überhaupt sinnvoll (sonst gelenkschonende Alternative) */
  laufenErlaubt: boolean;
  /** Hinweis auf medizinische Abklärung anzeigen */
  medizinischAbklaeren: boolean;
  hinweise: string[];
  /** Höchste Beschwerde-Intensität der letzten 7 Tage */
  maxIntensitaet7: number;
}

function tageZwischen(isoZeit: string, heute: string): number {
  const a = new Date(isoZeit).getTime();
  const b = new Date(heute + "T23:59:59").getTime();
  return (b - a) / 86_400_000;
}

export function pruefeVertraeglichkeit(inp: VertraeglichkeitInput): Vertraeglichkeit {
  const hinweise: string[] = [];
  const letzte7 = inp.beschwerden.filter((b) => {
    const d = tageZwischen(b.zeitpunkt, inp.heute);
    return d >= 0 && d <= 7;
  });
  const letzte14 = inp.beschwerden.filter((b) => {
    const d = tageZwischen(b.zeitpunkt, inp.heute);
    return d >= 0 && d <= 14;
  });

  const maxIntensitaet7 = letzte7.reduce((m, b) => Math.max(m, b.intensitaet), 0);
  const warnsignale = letzte7.flatMap((b) => b.warnsignale);
  const laufRelevant7 = letzte7.filter((b) => istLaufRelevant(b.lokalisation));
  const ausgefallen14 = letzte14.filter((b) => b.trainingAuswirkung === "ausgefallen").length;

  const tagebuchMax7 = inp.tagebuch
    .filter((t) => {
      const d = tageZwischen(t.datum + "T12:00:00", inp.heute);
      return d >= 0 && d <= 7;
    })
    .reduce((m, t) => Math.max(m, t.schmerzMax), 0);

  /* ---- Rot: Warnsignale oder starke Beschwerden ---- */
  if (warnsignale.length > 0) {
    const einzigartig = [...new Set(warnsignale)];
    hinweise.push(
      `Warnsignal gemeldet (${einzigartig.map(warnsignalLabel).join(", ")}): keine Lauf- oder Marschsteigerung. Bitte ärztlich oder physiotherapeutisch abklären lassen — die App stellt keine Diagnose.`
    );
    return {
      stufe: "rot",
      steigernErlaubt: false,
      laufenErlaubt: false,
      medizinischAbklaeren: true,
      hinweise,
      maxIntensitaet7,
    };
  }
  if (maxIntensitaet7 >= 6 || tagebuchMax7 >= 7) {
    hinweise.push(
      `Beschwerden bis Stufe ${Math.max(maxIntensitaet7, tagebuchMax7)}/10 in den letzten 7 Tagen: Laufen wird durch eine gelenkschonende Einheit ersetzt, der Umfang bleibt.`
    );
    return {
      stufe: "rot",
      steigernErlaubt: false,
      laufenErlaubt: false,
      medizinischAbklaeren: maxIntensitaet7 >= 8,
      hinweise,
      maxIntensitaet7,
    };
  }

  /* ---- Gelb: moderate oder wiederholte Beschwerden, Einheiten ausgefallen ---- */
  let gelb = false;
  if (maxIntensitaet7 >= 3 || tagebuchMax7 >= 4) {
    gelb = true;
    hinweise.push(
      "Leichte bis mittlere Beschwerden gemeldet — Umfang diese Woche halten statt steigern. Laufen ist erlaubt, Gehpausen grosszügig."
    );
  }
  if (laufRelevant7.length >= 2) {
    gelb = true;
    hinweise.push(
      "Mehrere Fuss-/Schienbein-Meldungen in einer Woche — die Füsse brauchen die gleiche Belastung noch einmal, bevor mehr dazukommt."
    );
  }
  if (ausgefallen14 >= 2) {
    gelb = true;
    hinweise.push("Zwei Einheiten sind wegen Beschwerden ausgefallen — zuerst wieder stabil werden.");
  }
  if (inp.vorwoche.geplant > 0 && inp.vorwoche.absolviert / inp.vorwoche.geplant < 0.7) {
    gelb = true;
    hinweise.push(
      `Letzte Woche wurden ${inp.vorwoche.absolviert} von ${inp.vorwoche.geplant} Lauf-/Geh-Einheiten absolviert — die Steigerung wartet, bis die Routine steht.`
    );
  }

  if (gelb) {
    return {
      stufe: "gelb",
      steigernErlaubt: false,
      laufenErlaubt: true,
      medizinischAbklaeren: false,
      hinweise,
      maxIntensitaet7,
    };
  }

  return {
    stufe: "gruen",
    steigernErlaubt: true,
    laufenErlaubt: true,
    medizinischAbklaeren: false,
    hinweise,
    maxIntensitaet7,
  };
}
