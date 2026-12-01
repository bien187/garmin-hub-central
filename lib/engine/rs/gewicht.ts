/**
 * RS-Trainingssystem (Joël, features.rsTrainingssystem) — übernommen aus
 * bien187/garmin-hub-joel (lib/engine/gewicht.ts, Stand 2b0cf79), inhaltlich unverändert.
 */
/**
 * Gewichtsverlauf — pure Auswertung, client-sicher.
 *
 * Massgebend ist der 7-Tage-Schnitt, nicht der Einzelwert: Wasser, Salz und
 * Mageninhalt verschieben das Gewicht von Tag zu Tag um 1–2 kg. Deshalb löst
 * eine einzelne Messung hier nie eine Empfehlung aus.
 */
import { addTage, tageDiff } from "@/lib/format";

export interface GewichtMessung {
  /** lokales Datum (Europe/Zurich), ISO */
  datum: string;
  wert: number;
}

export interface GewichtPunkt {
  datum: string;
  /** Tagesmittel (mehrere Messungen am selben Tag werden gemittelt) */
  wert: number;
  /** Schnitt der Messtage in den 7 Tagen bis und mit diesem Tag */
  schnitt7: number;
}

export type GewichtTrend = "zu_schnell" | "im_ziel" | "langsam" | "stabil" | "zunahme";

export interface GewichtAuswertung {
  /** letzte Messung (Tagesmittel) */
  aktuell: { datum: string; wert: number } | null;
  /** 7-Tage-Schnitt bis heute; null, wenn in den letzten 7 Tagen nichts gemessen wurde */
  schnitt7: number | null;
  /** Anzahl Messtage im aktuellen 7-Tage-Fenster */
  messtage7: number;
  /** 7-Tage-Schnitt der Vorwoche (Tage −13 … −7) */
  schnitt7Vorwoche: number | null;
  /** Veränderung Schnitt zu Vorwochen-Schnitt (kg, negativ = Abnahme) */
  wochenTrendKg: number | null;
  trend: GewichtTrend | null;
  startKg: number;
  zielKg: number;
  /** Bezugswert für Fortschritt: 7-Tage-Schnitt, sonst letzte Messung */
  bezugKg: number | null;
  /** Veränderung seit Trainingsstart (kg, negativ = Abnahme) */
  seitStartKg: number | null;
  /** noch bis zum Ziel (kg, 0 = erreicht) */
  restKg: number | null;
  /** 0…1 */
  fortschritt: number | null;
  /** nötige Abnahme pro Woche, um das Ziel bis zum Zieldatum zu erreichen */
  noetigProWocheKg: number | null;
  verlauf: GewichtPunkt[];
  hinweise: string[];
}

/** Mindestens so viele Messtage pro Woche, damit ein Wochentrend ausgewiesen wird */
export const MIN_MESSTAGE_TREND = 3;

const rund = (x: number, stellen = 1) => {
  const f = 10 ** stellen;
  return Math.round(x * f) / f;
};

/** Tagesmittel, aufsteigend nach Datum */
export function tagesmittel(messungen: GewichtMessung[]): { datum: string; wert: number }[] {
  const proTag = new Map<string, number[]>();
  for (const m of messungen) {
    if (!isFinite(m.wert)) continue;
    const liste = proTag.get(m.datum) ?? [];
    liste.push(m.wert);
    proTag.set(m.datum, liste);
  }
  return [...proTag.entries()]
    .map(([datum, werte]) => ({ datum, wert: werte.reduce((s, w) => s + w, 0) / werte.length }))
    .sort((a, b) => a.datum.localeCompare(b.datum));
}

/** Schnitt der Messtage im Fenster [bis − 6, bis] */
function fensterSchnitt(tage: { datum: string; wert: number }[], bis: string): { schnitt: number | null; n: number } {
  const von = addTage(bis, -6);
  const im = tage.filter((t) => t.datum >= von && t.datum <= bis);
  if (im.length === 0) return { schnitt: null, n: 0 };
  return { schnitt: im.reduce((s, t) => s + t.wert, 0) / im.length, n: im.length };
}

export function werteGewichtAus(inp: {
  messungen: GewichtMessung[];
  heute: string;
  startKg: number;
  zielKg: number;
  /** ISO, bis wann das Ziel erreicht sein soll */
  zielDatum: string;
}): GewichtAuswertung {
  const tage = tagesmittel(inp.messungen).filter((t) => t.datum <= inp.heute);
  const verlauf: GewichtPunkt[] = tage.map((t) => ({
    datum: t.datum,
    wert: rund(t.wert),
    schnitt7: rund(fensterSchnitt(tage, t.datum).schnitt ?? t.wert, 2),
  }));

  const letzter = tage.at(-1) ?? null;
  const jetzt = fensterSchnitt(tage, inp.heute);
  const vorwoche = fensterSchnitt(tage, addTage(inp.heute, -7));

  const trendBelastbar =
    jetzt.schnitt != null &&
    vorwoche.schnitt != null &&
    jetzt.n >= MIN_MESSTAGE_TREND &&
    vorwoche.n >= MIN_MESSTAGE_TREND;
  const wochenTrendKg = trendBelastbar ? rund((jetzt.schnitt as number) - (vorwoche.schnitt as number), 2) : null;

  let trend: GewichtTrend | null = null;
  if (wochenTrendKg != null) {
    if (wochenTrendKg < -1) trend = "zu_schnell";
    else if (wochenTrendKg <= -0.25) trend = "im_ziel";
    else if (wochenTrendKg < -0.1) trend = "langsam";
    else if (wochenTrendKg <= 0.2) trend = "stabil";
    else trend = "zunahme";
  }

  const bezugKg = jetzt.schnitt ?? letzter?.wert ?? null;
  const spanne = inp.startKg - inp.zielKg;
  const seitStartKg = bezugKg != null ? rund(bezugKg - inp.startKg) : null;
  const restKg = bezugKg != null ? rund(Math.max(0, bezugKg - inp.zielKg)) : null;
  const fortschritt =
    bezugKg != null && spanne > 0 ? Math.min(1, Math.max(0, (inp.startKg - bezugKg) / spanne)) : null;

  const wochenBisZiel = tageDiff(inp.heute, inp.zielDatum) / 7;
  const noetigProWocheKg =
    restKg != null && restKg > 0 && wochenBisZiel >= 1 ? rund(restKg / wochenBisZiel, 2) : null;

  const hinweise: string[] = [];
  if (tage.length === 0) {
    hinweise.push("Noch keine Messung. Am aussagekräftigsten: morgens, nüchtern, nach der Toilette — immer gleich.");
  } else if (jetzt.n === 0) {
    hinweise.push("In den letzten 7 Tagen wurde nicht gemessen — der Schnitt ist deshalb leer.");
  } else if (!trendBelastbar) {
    hinweise.push(
      `Für einen Wochentrend braucht es je ${MIN_MESSTAGE_TREND} Messtage in dieser und der letzten Woche. Bis dahin zählt kein Einzelwert.`
    );
  }
  if (letzter && jetzt.schnitt != null && jetzt.n >= 2 && Math.abs(letzter.wert - jetzt.schnitt) >= 1) {
    hinweise.push(
      "Die letzte Messung weicht deutlich vom 7-Tage-Schnitt ab. Das ist meist Wasser, Salz oder Mageninhalt — kein Grund, die Ernährung anzupassen."
    );
  }
  if (trend === "zu_schnell") {
    hinweise.push(
      "Der Schnitt fällt um mehr als 1 kg pro Woche. Hält das eine zweite Woche an, das Defizit verkleinern — sonst leiden Regeneration und Krafttraining."
    );
  }
  if (restKg === 0 && bezugKg != null) {
    hinweise.push("Zwischenziel erreicht. Ab hier zählt Halten und Leistungsfähigkeit, nicht weiteres Abnehmen um jeden Preis.");
  }

  return {
    aktuell: letzter ? { datum: letzter.datum, wert: rund(letzter.wert) } : null,
    schnitt7: jetzt.schnitt != null ? rund(jetzt.schnitt) : null,
    messtage7: jetzt.n,
    schnitt7Vorwoche: vorwoche.schnitt != null ? rund(vorwoche.schnitt) : null,
    wochenTrendKg,
    trend,
    startKg: inp.startKg,
    zielKg: inp.zielKg,
    bezugKg: bezugKg != null ? rund(bezugKg) : null,
    seitStartKg,
    restKg,
    fortschritt,
    noetigProWocheKg,
    verlauf,
    hinweise,
  };
}

export const TREND_LABEL: Record<GewichtTrend, string> = {
  zu_schnell: "sehr schnell",
  im_ziel: "im Zielbereich",
  langsam: "langsam",
  stabil: "stabil",
  zunahme: "steigend",
};
