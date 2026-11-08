/**
 * Rennrad-Trainingsbibliothek — reine Funktionen, client-sicher.
 *
 * Einheiten: Grundlage (Z2), lange Ausfahrt, Erholung (Z1), Sweet Spot,
 * Schwelle, VO2max, Sprints. Gesteuert über Jeres Rad-Pulszonen (Garmin);
 * ist eine FTP eingetragen, bekommen die Intervalle zusätzlich Watt-Ziele.
 * Die FTP wird nie geschätzt — ohne Eintrag gibt es nur Pulsziele.
 *
 * Jede Einheit füllt das gegebene Zeitfenster sinnvoll (Intervallzahl,
 * angehängte Grundlage) und hat Ein- und Ausfahren. Reicht die Zeit nicht
 * für eine sinnvolle Einheit, liefert der Baustein `null`.
 */
import type { WorkoutSchritt, WorkoutStruktur } from "@/lib/garmin/workout-types";
import { laufDauerS } from "./dauer";

export interface RadZonen {
  z1: { von: number; bis: number };
  z2: { von: number; bis: number };
  z3: { von: number; bis: number };
  z4: { von: number; bis: number };
  z5: { von: number; bis: number };
}

export type RadEinheitTyp =
  | "grundlage"
  | "lang"
  | "erholung"
  | "sweetspot"
  | "schwelle"
  | "vo2max"
  | "sprints";

export const RAD_EINHEIT_NAME: Record<RadEinheitTyp, string> = {
  grundlage: "Grundlage",
  lang: "Lange Ausfahrt",
  erholung: "Erholungsfahrt",
  sweetspot: "Sweet Spot",
  schwelle: "Schwelle",
  vo2max: "VO2max-Intervalle",
  sprints: "Sprints",
};

/** Harte Einheiten (≥ 48 h Abstand im Plan) */
export const RAD_HART: RadEinheitTyp[] = ["sweetspot", "schwelle", "vo2max", "sprints"];

/** Mindestdauer in Minuten, ab der die Einheit sinnvoll ist */
export const RAD_MIN_DAUER: Record<RadEinheitTyp, number> = {
  grundlage: 30,
  lang: 75,
  erholung: 25,
  sweetspot: 52,
  schwelle: 56,
  vo2max: 52,
  sprints: 38,
};

export interface RadKontext {
  zonen: RadZonen;
  /** Functional Threshold Power in Watt — nur wenn von Jere eingetragen */
  ftpW: number | null;
}

const min = (m: number) => Math.round(m * 60);

function ziel(k: RadKontext, hr: { von: number; bis: number }, ftpVon?: number, ftpBis?: number): WorkoutSchritt["ziel"] {
  if (k.ftpW && ftpVon != null && ftpBis != null) {
    return { typ: "watt", vonW: Math.round(k.ftpW * ftpVon), bisW: Math.round(k.ftpW * ftpBis) };
  }
  return { typ: "hr", vonBpm: hr.von, bisBpm: hr.bis };
}

const einfahren = (k: RadKontext, m: number): WorkoutSchritt => ({
  art: "aufwaermen",
  dauerTyp: "zeit",
  dauerWert: min(m),
  ziel: { typ: "hr", vonBpm: k.zonen.z1.von, bisBpm: k.zonen.z2.bis },
  notiz: "Locker einfahren, die letzten Minuten mit 2–3 kurzen Steigerungen",
});
const ausfahren = (m: number): WorkoutSchritt => ({
  art: "auslaufen",
  dauerTyp: "zeit",
  dauerWert: min(m),
  notiz: "Locker ausfahren, hohe Trittfrequenz",
});
const grundlageBlock = (k: RadKontext, m: number, notiz = "Grundlage Z2, gleichmässig"): WorkoutSchritt => ({
  art: "intervall",
  dauerTyp: "zeit",
  dauerWert: min(m),
  ziel: ziel(k, k.zonen.z2, 0.56, 0.75),
  notiz,
});

function intervalle(
  k: RadKontext,
  anzahl: number,
  arbeitMin: number,
  pauseMin: number,
  hr: { von: number; bis: number },
  ftp: [number, number],
  notiz: string
): WorkoutSchritt {
  return {
    art: "wiederholung",
    dauerTyp: "offen",
    wiederholungen: anzahl,
    schritte: [
      { art: "intervall", dauerTyp: "zeit", dauerWert: min(arbeitMin), ziel: ziel(k, hr, ftp[0], ftp[1]), notiz },
      { art: "erholung", dauerTyp: "zeit", dauerWert: min(pauseMin), ziel: { typ: "hr", vonBpm: k.zonen.z1.von, bisBpm: k.zonen.z2.von }, notiz: "Locker kurbeln" },
    ],
  };
}

/** Wie viele Wiederholungen passen (zwischen minN und maxN)? null = nicht einmal minN */
function passend(zeit: number, ein: number, aus: number, proWdh: number, minN: number, maxN: number): number | null {
  const n = Math.min(maxN, Math.floor((zeit - ein - aus) / proWdh));
  return n >= minN ? n : null;
}

export interface RadEinheitErgebnis {
  struktur: WorkoutStruktur;
  titel: string;
  beschreibung: string;
  dauerMin: number;
  hart: boolean;
}

/**
 * Baut eine Rad-Einheit, die ≤ `verfuegbarMin` dauert (und bei Intervallen
 * den Rest mit Grundlage füllt, höchstens bis `zielMin`). `null`, wenn die
 * Zeit nicht für eine sinnvolle Einheit reicht.
 */
export function radEinheit(
  typ: RadEinheitTyp,
  verfuegbarMin: number,
  k: RadKontext,
  opt: { zielMin?: number; entlastung?: boolean } = {}
): RadEinheitErgebnis | null {
  const zeit = Math.min(verfuegbarMin, opt.zielMin ?? verfuegbarMin);
  if (zeit < RAD_MIN_DAUER[typ]) return null;
  const z = k.zonen;
  const watt = k.ftpW ? ` (FTP ${k.ftpW} W)` : "";
  let schritte: WorkoutSchritt[];
  let titel: string;
  let beschreibung: string;

  /** Hauptteil + Ein-/Ausfahren; Restzeit als Grundlage vor dem Ausfahren */
  const mitRest = (ein: number, haupt: WorkoutSchritt[], hauptMin: number, aus = 10): WorkoutSchritt[] => {
    const rest = Math.floor(zeit - ein - hauptMin - aus);
    return [einfahren(k, ein), ...haupt, ...(rest >= 10 ? [grundlageBlock(k, rest, "Danach Grundlage Z2")] : []), ausfahren(aus)];
  };

  switch (typ) {
    case "erholung": {
      const m = Math.min(zeit, 75);
      schritte = [{ art: "intervall", dauerTyp: "zeit", dauerWert: min(m), ziel: { typ: "hr", vonBpm: z.z1.von, bisBpm: z.z1.bis }, notiz: "Ganz locker, kleine Gänge" }];
      titel = `Rad: Erholungsfahrt ${m} Min`;
      beschreibung = `Aktive Erholung in Z1 (${z.z1.von}–${z.z1.bis} bpm), kein Druck aufs Pedal.`;
      break;
    }
    case "grundlage": {
      const m = Math.min(zeit, 120);
      schritte = [einfahren(k, 10), grundlageBlock(k, m - 15), ausfahren(5)];
      titel = `Rad: Grundlage ${m} Min`;
      beschreibung = `Grundlagenausdauer Z2 (${z.z2.von}–${z.z2.bis} bpm${k.ftpW ? `, ${Math.round(k.ftpW * 0.56)}–${Math.round(k.ftpW * 0.75)} W` : ""}), Trittfrequenz 85–95.`;
      break;
    }
    case "lang": {
      const m = Math.min(zeit, 240);
      schritte = [einfahren(k, 15), grundlageBlock(k, m - 25, "Lange Grundlage Z2, Anstiege ruhig — alle 30 Min essen/trinken"), ausfahren(10)];
      titel = `Rad: Lange Ausfahrt ${m} Min`;
      beschreibung = `Die lange Ausfahrt der Woche, überwiegend Z2 (${z.z2.von}–${z.z2.bis} bpm). Verpflegung mitnehmen.`;
      break;
    }
    case "sweetspot": {
      const lang = !opt.entlastung && zeit >= 80;
      const [arbeit, pause] = lang ? [20, 5] : [12, 4];
      const ein = zeit >= 60 ? 15 : 10;
      const n = passend(zeit, ein, 10, arbeit + pause, 2, opt.entlastung ? 2 : 3);
      if (n == null) return null;
      const haupt = [intervalle(k, n, arbeit, pause, { von: z.z3.von, bis: z.z4.von }, [0.88, 0.94], "Sweet Spot: zügig, aber kontrolliert (≈ 88–94 % FTP)")];
      schritte = mitRest(ein, haupt, n * (arbeit + pause));
      titel = `Rad: Sweet Spot ${n}×${arbeit} Min`;
      beschreibung = `${n} × ${arbeit} Min knapp unter der Schwelle${watt}, ${pause} Min locker dazwischen. Baut Dauerleistung effizient auf.`;
      break;
    }
    case "schwelle": {
      const ein = zeit >= 60 ? 15 : 10;
      const n = passend(zeit, ein, 10, 12, opt.entlastung ? 2 : 3, opt.entlastung ? 2 : 5);
      if (n == null) return null;
      const haupt = [intervalle(k, n, 8, 4, z.z4, [0.95, 1.05], "Schwelle: hart, aber 8 Min durchhaltbar (≈ 95–105 % FTP)")];
      schritte = mitRest(ein, haupt, n * 12);
      titel = `Rad: Schwelle ${n}×8 Min`;
      beschreibung = `${n} × 8 Min an der Schwelle (Z4, ${z.z4.von}–${z.z4.bis} bpm)${watt}, 4 Min locker. Hebt die FTP.`;
      break;
    }
    case "vo2max": {
      const ein = zeit >= 60 ? 15 : 10;
      const n = passend(zeit, ein, 10, 8, opt.entlastung ? 3 : 4, opt.entlastung ? 3 : 6);
      if (n == null) return null;
      const haupt = [intervalle(k, n, 4, 4, z.z5, [1.06, 1.2], "VO2max: sehr hart, gleichmässig über alle 4 Min (≈ 106–120 % FTP)")];
      schritte = mitRest(ein, haupt, n * 8);
      titel = `Rad: VO2max ${n}×4 Min`;
      beschreibung = `${n} × 4 Min in Z5 (${z.z5.von}–${z.z5.bis} bpm)${watt}, 4 Min locker. Der Puls steigt erst im Verlauf in Z5 — nach Gefühl fahren.`;
      break;
    }
    case "sprints": {
      const ein = zeit >= 60 ? 15 : 10;
      const saetze = !opt.entlastung && zeit >= ein + 10 + 41 ? 2 : 1;
      const block: WorkoutSchritt = {
        art: "wiederholung",
        dauerTyp: "offen",
        wiederholungen: 6,
        schritte: [
          { art: "intervall", dauerTyp: "zeit", dauerWert: 15, notiz: "Sprint: maximal, aus dem Sattel antreten, 15 s" },
          { art: "erholung", dauerTyp: "zeit", dauerWert: 165, ziel: { typ: "hr", vonBpm: z.z1.von, bisBpm: z.z2.von }, notiz: "Ganz locker kurbeln, volle Erholung" },
        ],
      };
      const haupt: WorkoutSchritt[] =
        saetze === 2 ? [block, { art: "erholung", dauerTyp: "zeit", dauerWert: min(5), notiz: "Satzpause locker" }, block] : [block];
      schritte = mitRest(ein, haupt, saetze * 18 + (saetze === 2 ? 5 : 0));
      titel = `Rad: Sprints ${saetze === 2 ? "2×" : ""}6×15 s`;
      beschreibung = `${saetze === 2 ? "2 Sätze à " : ""}6 × 15 s maximal mit vollständiger Erholung (2:45 Min). Trainiert Antritt und Spitzenleistung, keine Ermüdung durch Pausen sparen.`;
      break;
    }
  }

  const struktur: WorkoutStruktur = { name: titel.replace(/^Rad: /, ""), sport: "rad", schritte };
  const dauerMin = Math.ceil(laufDauerS(schritte) / 60);
  return { struktur: { ...struktur, dauerMin }, titel, beschreibung, dauerMin, hart: RAD_HART.includes(typ) };
}
