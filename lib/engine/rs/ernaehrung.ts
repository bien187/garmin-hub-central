/**
 * RS-Trainingssystem (Joël, features.rsTrainingssystem) — übernommen aus
 * bien187/garmin-hub-joel (lib/engine/ernaehrung.ts, Stand 2b0cf79), inhaltlich unverändert.
 */
/**
 * Ernährungs-Leitplanken — pure Logik, client-sicher.
 *
 * Bewusst zurückhaltend: Die ersten drei Wochen wird nur erfasst. Danach ein
 * moderates Defizit, beurteilt ausschliesslich über den Wochenschnitt des
 * Gewichts. Die App ändert nie selbst etwas — sie gibt Hinweise.
 */
import { addTage, tageDiff } from "@/lib/format";
import { GewichtTrend } from "./gewicht";

export const ERFASSUNGS_TAGE = 21;
export const DEFIZIT_KCAL = { von: 300, bis: 500 } as const;
export const PROTEIN_G = { von: 150, bis: 180 } as const;
/** So viele erfasste Tage braucht es, bis ein Schnitt als Ausgangswert taugt */
export const MIN_TAGE_AUSGANGSWERT = 10;

export interface ErnaehrungTag {
  datum: string;
  kcal?: number;
  proteinG?: number;
}

export interface ErnaehrungStatus {
  modus: "erfassen" | "defizit";
  /** letzter Tag der Erfassungsphase */
  erfassenBis: string;
  /** Tage bis zum Ende der Erfassungsphase (0 = vorbei) */
  resttageErfassen: number;
  /** erfasste Tage in der Erfassungsphase */
  erfassteTage: number;
  /** Schnitt der letzten 7 Tage mit Eintrag */
  kcalSchnitt7: number | null;
  proteinSchnitt7: number | null;
  /** Schnitt der Erfassungsphase — der gemessene Ausgangswert */
  kcalAusgang: number | null;
  /** Zielbereich für die Kalorien; nur wenn ein Ausgangswert vorliegt */
  kcalZiel: { von: number; bis: number } | null;
  proteinZiel: { von: number; bis: number };
  titel: string;
  hinweise: string[];
}

function schnitt(werte: number[]): number | null {
  return werte.length ? Math.round(werte.reduce((s, w) => s + w, 0) / werte.length) : null;
}

export function ernaehrungStatus(inp: {
  heute: string;
  trainingsStart: string;
  tage: ErnaehrungTag[];
  /** Wochentrend des Gewichts aus der Gewichtsauswertung */
  gewichtTrend: GewichtTrend | null;
}): ErnaehrungStatus {
  const erfassenBis = addTage(inp.trainingsStart, ERFASSUNGS_TAGE - 1);
  const resttageErfassen = Math.max(0, tageDiff(inp.heute, erfassenBis) + 1);
  const modus = inp.heute <= erfassenBis ? "erfassen" : "defizit";

  const inPhase = inp.tage.filter((t) => t.datum >= inp.trainingsStart && t.datum <= erfassenBis && t.kcal != null);
  const letzte7 = inp.tage.filter((t) => t.datum > addTage(inp.heute, -7) && t.datum <= inp.heute);

  const kcalAusgangRoh = inPhase.length >= MIN_TAGE_AUSGANGSWERT ? schnitt(inPhase.map((t) => t.kcal as number)) : null;
  const kcalSchnitt7 = schnitt(letzte7.filter((t) => t.kcal != null).map((t) => t.kcal as number));
  const proteinSchnitt7 = schnitt(letzte7.filter((t) => t.proteinG != null).map((t) => t.proteinG as number));

  const kcalZiel =
    modus === "defizit" && kcalAusgangRoh != null
      ? {
          von: Math.round((kcalAusgangRoh - DEFIZIT_KCAL.bis) / 50) * 50,
          bis: Math.round((kcalAusgangRoh - DEFIZIT_KCAL.von) / 50) * 50,
        }
      : null;

  const hinweise: string[] = [];
  let titel: string;

  if (modus === "erfassen") {
    titel = "Erst erfassen, noch nichts ändern";
    hinweise.push(
      `Bis ${erfassenBis.slice(8, 10)}.${erfassenBis.slice(5, 7)}. normal weiteressen und Kalorien und Protein notieren. Der Schnitt dieser Wochen ist später der Ausgangswert.`
    );
    if (inPhase.length < MIN_TAGE_AUSGANGSWERT) {
      hinweise.push(
        `${inPhase.length} von mindestens ${MIN_TAGE_AUSGANGSWERT} Tagen erfasst — auch Wochenenden mitnehmen, sonst ist der Schnitt zu tief.`
      );
    }
  } else {
    titel = "Moderates Defizit";
    if (kcalZiel) {
      hinweise.push(
        `Dein erfasster Schnitt liegt bei rund ${kcalAusgangRoh} kcal. ${DEFIZIT_KCAL.von}–${DEFIZIT_KCAL.bis} kcal darunter ergibt ${kcalZiel.von}–${kcalZiel.bis} kcal pro Tag.`
      );
    } else {
      hinweise.push(
        `Rund ${DEFIZIT_KCAL.von}–${DEFIZIT_KCAL.bis} kcal unter deinem üblichen Tagesbedarf. Ein eigener Ausgangswert fehlt, weil weniger als ${MIN_TAGE_AUSGANGSWERT} Tage erfasst wurden — es wird kein Wert geschätzt.`
      );
    }
    switch (inp.gewichtTrend) {
      case "zu_schnell":
        hinweise.push("Das Gewicht fällt sehr schnell. Hält das zwei Wochen an: Defizit Richtung 300 kcal verkleinern.");
        break;
      case "im_ziel":
        hinweise.push("Der Wochenschnitt sinkt im Zielbereich — so weitermachen.");
        break;
      case "langsam":
      case "stabil":
        hinweise.push(
          "Der Wochenschnitt bewegt sich kaum. Erst reagieren, wenn das zwei Wochen so bleibt — dann das Defizit Richtung 500 kcal schieben."
        );
        break;
      case "zunahme":
        hinweise.push("Der Wochenschnitt steigt. Zuerst prüfen, ob wirklich alles erfasst ist (Getränke, Snacks), bevor du etwas änderst.");
        break;
      default:
        hinweise.push("Noch kein belastbarer Wochentrend beim Gewicht — die Ernährung bleibt, wie sie ist.");
    }
  }

  if (proteinSchnitt7 != null && proteinSchnitt7 < PROTEIN_G.von) {
    hinweise.push(
      `Protein im 7-Tage-Schnitt bei ${proteinSchnitt7} g — Ziel sind ${PROTEIN_G.von}–${PROTEIN_G.bis} g, damit im Defizit Muskulatur erhalten bleibt.`
    );
  }
  hinweise.push("Einzelne Tage oder eine einzelne Gewichtsmessung ändern nichts am Plan. Beurteilt wird der Wochenschnitt.");

  return {
    modus,
    erfassenBis,
    resttageErfassen,
    erfassteTage: inPhase.length,
    kcalSchnitt7,
    proteinSchnitt7,
    kcalAusgang: kcalAusgangRoh,
    kcalZiel,
    proteinZiel: { von: PROTEIN_G.von, bis: PROTEIN_G.bis },
    titel,
    hinweise,
  };
}
