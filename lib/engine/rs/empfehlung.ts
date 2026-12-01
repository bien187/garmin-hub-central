/**
 * RS-Trainingssystem (Joël, features.rsTrainingssystem) — übernommen aus
 * bien187/garmin-hub-joel (lib/engine/empfehlung.ts, Stand 2b0cf79), inhaltlich unverändert.
 */
/**
 * Tagesempfehlung — pure Logik, client-sicher.
 *
 * Aus Garmin-Werten (Readiness, HRV, Schlaf, Ruhepuls, Body Battery,
 * Belastung) und den eigenen Beschwerden entsteht ein VORSCHLAG für die
 * heutige Einheit. Die App ersetzt nie selbst etwas: Der Vorschlag muss
 * bestätigt werden.
 *
 * Zwei Grundsätze:
 *  1. Beschwerden und Schmerzen haben Vorrang vor guten Garmin-Werten.
 *  2. Garmin-Werte sind Hinweise, keine Diagnose.
 */
import { alternativeFuer, EinheitKurz, HrZonenInput, PlanEinheit } from "../generatoren/rs-gym";
import { Vertraeglichkeit } from "./vertraeglichkeit";

export type EmpfehlungArt = "wie_geplant" | "reduziert" | "alternativ" | "ruhe";

export const EMPFEHLUNG_LABEL: Record<EmpfehlungArt, string> = {
  wie_geplant: "Wie geplant",
  reduziert: "Reduzierte Intensität",
  alternativ: "Gelenkschonende Alternative",
  ruhe: "Regeneration",
};

export const GARMIN_HINWEIS =
  "Garmin-Werte sind Hinweise, keine Diagnose. Beschwerden und Schmerzen zählen immer mehr als ein guter Readiness-Wert.";

export interface GesundheitHeute {
  trainingReadiness: number | null;
  bodyBatteryMax: number | null;
  hrvStatus: string | null;
  schlafScore: number | null;
  ruhepuls: number | null;
  /** Median des Ruhepulses der 7 Tage davor; null bei zu wenig Daten */
  ruhepulsBasis: number | null;
}

export interface EmpfehlungInput {
  einheit: EinheitKurz;
  gesundheit: GesundheitHeute | null;
  /** Belastungssteuerung aus den eigenen Berechnungen */
  last: { acwr: number | null; tsb: number | null };
  vertraeglichkeit: Vertraeglichkeit;
  /** höchste Restbelastung der Beinmuskulatur in Prozent */
  beinRestbelastung: number | null;
  zonen: HrZonenInput;
}

export type SignalStufe = "gruen" | "gelb" | "rot";

export interface Signal {
  id: string;
  label: string;
  wert: string;
  stufe: SignalStufe;
}

export interface Empfehlung {
  art: EmpfehlungArt;
  /** Begründungen in Klartext, wichtigste zuerst */
  gruende: string[];
  /** Vorgeschlagene Ersatz-Einheit; null bei „wie geplant" */
  ersatz: PlanEinheit | null;
  /** Was den Ausschlag gab */
  ausschlag: "beschwerden" | "garmin" | "keiner";
  signale: Signal[];
  /** Ampel aus den Garmin-Signalen; null ohne Daten */
  garminStufe: SignalStufe | null;
  medizinischAbklaeren: boolean;
}

const LAUF_TYPEN = ["lauf_z2", "run_walk", "langer_lauf", "intervalle"];
const GEH_TYPEN = ["wandern", "marsch"];

/** Belastet die Einheit Füsse, Schienbeine und Sprunggelenke durch Aufprall/Dauer? */
export function istStossbelastend(typ: string): boolean {
  return LAUF_TYPEN.includes(typ) || GEH_TYPEN.includes(typ);
}

/** Einzelsignale mit denselben Schwellen wie die Bereitschafts-Karte */
export function garminSignale(g: GesundheitHeute | null, last: { acwr: number | null; tsb: number | null }): Signal[] {
  const s: Signal[] = [];
  const stufe = (rot: boolean, gelb: boolean): SignalStufe => (rot ? "rot" : gelb ? "gelb" : "gruen");

  if (g?.trainingReadiness != null) {
    s.push({
      id: "readiness",
      label: "Training Readiness",
      wert: String(Math.round(g.trainingReadiness)),
      stufe: stufe(g.trainingReadiness < 35, g.trainingReadiness < 60),
    });
  }
  if (g?.hrvStatus) {
    const st = g.hrvStatus.toUpperCase();
    s.push({
      id: "hrv",
      label: "HRV-Status",
      wert: st === "BALANCED" ? "ausgeglichen" : st === "UNBALANCED" ? "unausgeglichen" : "tief",
      stufe: st === "BALANCED" ? "gruen" : st === "UNBALANCED" ? "gelb" : "rot",
    });
  }
  if (g?.schlafScore != null) {
    s.push({
      id: "schlaf",
      label: "Schlaf",
      wert: String(Math.round(g.schlafScore)),
      stufe: stufe(g.schlafScore < 55, g.schlafScore < 75),
    });
  }
  if (g?.bodyBatteryMax != null) {
    s.push({
      id: "bodybattery",
      label: "Body Battery",
      wert: String(Math.round(g.bodyBatteryMax)),
      stufe: stufe(g.bodyBatteryMax < 45, g.bodyBatteryMax < 70),
    });
  }
  if (g?.ruhepuls != null && g.ruhepulsBasis != null) {
    const diff = Math.round(g.ruhepuls - g.ruhepulsBasis);
    s.push({
      id: "ruhepuls",
      label: "Ruhepuls",
      wert: `${Math.round(g.ruhepuls)} (${diff >= 0 ? "+" : "−"}${Math.abs(diff)} zum Wochenmittel)`,
      stufe: stufe(diff >= 7, diff >= 4),
    });
  }
  if (last.acwr != null) {
    s.push({
      id: "acwr",
      label: "Belastungsverhältnis (ACWR)",
      wert: last.acwr.toFixed(2),
      stufe: stufe(last.acwr > 1.5, last.acwr > 1.3),
    });
  }
  if (last.tsb != null) {
    s.push({
      id: "tsb",
      label: "Form (TSB)",
      wert: `${last.tsb > 0 ? "+" : ""}${Math.round(last.tsb)}`,
      stufe: stufe(last.tsb < -30, last.tsb < -20),
    });
  }
  return s;
}

/** Gesamtampel: zwei rote oder ein rotes plus zwei gelbe Signale = rot */
export function garminAmpel(signale: Signal[]): SignalStufe | null {
  if (signale.length === 0) return null;
  const rot = signale.filter((x) => x.stufe === "rot").length;
  const gelb = signale.filter((x) => x.stufe === "gelb").length;
  if (rot >= 2 || (rot >= 1 && gelb >= 2)) return "rot";
  if (rot >= 1 || gelb >= 2) return "gelb";
  return "gruen";
}

const RANG: Record<EmpfehlungArt, number> = { wie_geplant: 0, reduziert: 1, alternativ: 2, ruhe: 3 };

export function empfehle(inp: EmpfehlungInput): Empfehlung {
  const { einheit: e, vertraeglichkeit: v } = inp;
  const signale = garminSignale(inp.gesundheit, inp.last);
  const garminStufe = garminAmpel(signale);
  const gruende: string[] = [];

  const basis = { signale, garminStufe, medizinischAbklaeren: v.medizinischAbklaeren };

  if (e.typ === "ruhe") {
    return { ...basis, art: "wie_geplant", gruende: ["Heute ist ohnehin Ruhetag."], ersatz: null, ausschlag: "keiner" };
  }

  /* ---- 1. Beschwerden (haben Vorrang) ---- */
  let ausBeschwerden: EmpfehlungArt = "wie_geplant";
  const stoss = istStossbelastend(e.typ);
  const beine = e.typ === "beine";
  if (stoss || beine) {
    if (v.medizinischAbklaeren) {
      ausBeschwerden = "alternativ";
      gruende.push(
        "Warnzeichen oder starke Beschwerden gemeldet. Bis das ärztlich abgeklärt ist: keine Lauf- und Marschbelastung, nur gelenkschonend."
      );
    } else if (!v.laufenErlaubt) {
      ausBeschwerden = "alternativ";
      gruende.push(
        stoss
          ? "Die Beschwerden der letzten Tage sprechen gegen Aufprallbelastung — heute gelenkschonend."
          : "Die Beschwerden der letzten Tage sprechen gegen Beinbelastung — heute nur Mobility."
      );
    } else if (v.stufe === "gelb" && stoss) {
      ausBeschwerden = "reduziert";
      gruende.push("Leichte Beschwerden in den letzten Tagen — kürzer und mit mehr Gehpausen.");
    }
    if (ausBeschwerden !== "wie_geplant" && garminStufe === "gruen") {
      gruende.push("Die Garmin-Werte sind gut — Beschwerden zählen trotzdem mehr.");
    }
  }

  /* ---- 2. Garmin-Signale ---- */
  let ausGarmin: EmpfehlungArt = "wie_geplant";
  // Mobility ist selbst Regeneration und bleibt auch bei schlechten Werten stehen
  if (e.typ !== "mobility") {
    const auffaellig = signale.filter((x) => x.stufe !== "gruen");
    if (garminStufe === "rot") {
      ausGarmin = "ruhe";
      gruende.push(`Mehrere Werte deutlich im roten Bereich: ${auffaellig.map((x) => `${x.label} ${x.wert}`).join(", ")}.`);
    } else if (garminStufe === "gelb") {
      ausGarmin = "reduziert";
      gruende.push(`Erholung nicht ganz vollständig: ${auffaellig.map((x) => `${x.label} ${x.wert}`).join(", ")}.`);
    }
    if (beine && ausGarmin === "wie_geplant" && inp.beinRestbelastung != null && inp.beinRestbelastung >= 70) {
      ausGarmin = "reduziert";
      gruende.push(`Die Beinmuskulatur ist noch zu ${Math.round(inp.beinRestbelastung)} % vorbelastet.`);
    }
  }

  /* ---- 3. Zusammenführen: die vorsichtigere Variante gewinnt ---- */
  const art = RANG[ausGarmin] > RANG[ausBeschwerden] ? ausGarmin : ausBeschwerden;
  const ausschlag: Empfehlung["ausschlag"] =
    art === "wie_geplant" ? "keiner" : art === ausBeschwerden ? "beschwerden" : "garmin";

  if (art === "wie_geplant") {
    if (signale.length === 0) {
      gruende.push("Keine aktuellen Garmin-Werte — nach dem Sync wird die Empfehlung genauer. Aus Beschwerden und Tagebuch spricht nichts dagegen.");
    } else {
      gruende.push("Erholung und Belastung passen — die Einheit kann wie geplant stattfinden.");
    }
    if (e.fest) gruende.push("Dein bestehendes Training bleibt unverändert.");
  } else if (e.fest) {
    gruende.push("Die Übungen bleiben dieselben — vorgeschlagen wird nur weniger Intensität bzw. eine Pause.");
  }

  const ersatz = art === "wie_geplant" ? null : alternativeFuer(e, art, inp.zonen);
  // Ohne sinnvolle Alternative bleibt es bei der geplanten Einheit
  if (art !== "wie_geplant" && !ersatz) {
    return { ...basis, art: "wie_geplant", gruende, ersatz: null, ausschlag: "keiner" };
  }
  return { ...basis, art, gruende, ersatz, ausschlag };
}

/** Median; null bei weniger als `min` Werten */
export function median(werte: number[], min = 1): number | null {
  const w = werte.filter((x) => isFinite(x)).sort((a, b) => a - b);
  if (w.length < min) return null;
  const m = Math.floor(w.length / 2);
  return w.length % 2 ? w[m] : (w[m - 1] + w[m]) / 2;
}
