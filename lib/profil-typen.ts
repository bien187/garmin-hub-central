/** Pure Profil-Typen/Helfer — client-sicher (kein DB-Import) */

export interface Profil {
  name: string;
  gewichtKg: number;
  groesseCm: number;
  /** wird bei Sync live aus Garmin überschrieben (7-Tage-Median) */
  ruhepuls: number;
  /** geschätzt, editierbar */
  hfMax: number;
  /** ISO, Tag der Einrückung in die Rekrutenschule (Stingersoldat) */
  rsDatum: string;
  /** Zusatzlast-Kalibrierung gewichteter Läufe: s/km Zuschlag pro 10 kg (auto-kalibriert) */
  lastZuschlagSproKmPro10kg: number;
}

export const PROFIL_DEFAULTS: Profil = {
  name: "Joel",
  gewichtKg: 75,
  groesseCm: 178,
  ruhepuls: 55,
  hfMax: 200,
  rsDatum: "2027-02-15", // RS-Start (editierbar in /settings)
  lastZuschlagSproKmPro10kg: 8.5, // ~7–10 s/km pro 10 kg, Startwert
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
