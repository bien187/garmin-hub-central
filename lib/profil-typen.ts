/** Pure Profil-Typen/Helfer — client-sicher (kein DB-Import) */

/** Wochentag-Index: 0 = Montag … 6 = Sonntag */
export type WochentagIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export const WOCHENTAG_NAMEN = [
  "Montag",
  "Dienstag",
  "Mittwoch",
  "Donnerstag",
  "Freitag",
  "Samstag",
  "Sonntag",
] as const;

export interface Profil {
  name: string;
  gewichtKg: number;
  groesseCm: number;
  /** wird bei Sync live aus Garmin überschrieben (7-Tage-Median) */
  ruhepuls: number;
  /** geschätzt, editierbar (Max-Puls-Test steht noch aus) */
  hfMax: number;
  /** ISO, Tag der Einrückung in die Rekrutenschule (Stingersoldat) */
  rsDatum: string;
  /** Gym-Tage (Geräte-Training), frei konfigurierbar — Standard Mo/Do */
  gymTage: WochentagIndex[];
  /** Körpergewichts-/Rumpf-Tag zuhause — Standard Mi */
  coreTag: WochentagIndex;
  /** Wochenbudget in Minuten (Trainingszeit gesamt) */
  wochenBudgetMin: number;
  /** Zusatzlast-Kalibrierung gewichteter Läufe: s/km Zuschlag pro 10 kg (auto-kalibriert) */
  lastZuschlagSproKmPro10kg: number;
  /** Jahrgang (für Plausibilitäten; HFmax bleibt bewusst Schätzung/Messung) */
  geburtsjahr: number;
  /** ISO, erster Tag des strukturierten Trainingsblocks */
  trainingsStart: string;
  /** Gewicht am Trainingsstart (kg) */
  startGewichtKg: number;
  /** Zielgewicht bis zum RS-Eintritt (kg) */
  zielGewichtKg: number;
}

export const PROFIL_DEFAULTS: Profil = {
  name: "Joël",
  gewichtKg: 106,
  groesseCm: 188,
  // Startwert; der Sync überschreibt ihn mit dem 7-Tage-Median aus Garmin.
  // Der Puls von 115 aus der Rekrutierung ist ein Stresswert und taugt nicht.
  ruhepuls: 60,
  hfMax: 195, // Schätzung, bis ein Max-Puls-Test vorliegt
  rsDatum: "2027-02-15", // Einrückung RS (editierbar in /settings)
  gymTage: [0, 3], // Mo + Do, laut Joël vorläufig
  coreTag: 2, // Mi — gerätefrei zuhause, Schwerpunkt Rumpf
  wochenBudgetMin: 330, // 5.5 h als Mitte von 5–6 h
  lastZuschlagSproKmPro10kg: 8.5, // ~7–10 s/km pro 10 kg, Startwert
  geburtsjahr: 2007,
  trainingsStart: "2026-11-11",
  startGewichtKg: 106,
  zielGewichtKg: 99.9, // Zwischenziel „unter 100 kg" bis zum RS-Eintritt
};

/** Karvonen-Herzfrequenzzonen aus Profil */
export function hrZonen(p: Pick<Profil, "ruhepuls" | "hfMax">) {
  const reserve = p.hfMax - p.ruhepuls;
  const k = (f: number) => Math.round(p.ruhepuls + f * reserve);
  return {
    z1: { von: k(0.5), bis: k(0.6) },
    z2: { von: k(0.6), bis: k(0.7) },
    z3: { von: k(0.7), bis: k(0.8) },
    z4: { von: k(0.8), bis: k(0.9) },
    z5: { von: k(0.9), bis: p.hfMax },
  };
}

/**
 * Referenzpuls für den Fortschrittsindikator „Pace bei gegebenem Puls".
 * Mitte von Z2 — dort soll der Grossteil der Läufe stattfinden.
 */
export function referenzPuls(p: Pick<Profil, "ruhepuls" | "hfMax">): number {
  const z2 = hrZonen(p).z2;
  return Math.round((z2.von + z2.bis) / 2);
}
