/**
 * Kleine, reine Hilfen für die Anzeige von Krafttrainings (Gym-Bereich).
 */

/**
 * Lesbarer Name einer Garmin-Erkennung, z. B. `BARBELL_BENCH_PRESS` →
 * „Barbell Bench Press". Der genaue Name schlägt die Kategorie. Bis zur
 * Zuordnung zur Übungsbibliothek (Matching) ist das die einzige Bezeichnung.
 */
export function garminAnzeigeName(kategorie: string | null, name: string | null): string | null {
  const roh = (name ?? kategorie ?? "").trim();
  if (!roh || roh.toUpperCase() === "UNKNOWN") return null;
  return roh
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
}

/** Volumen eines Satzes (Wiederholungen × kg); fehlt ein Wert → null, nie 0 */
export function satzVolumen(wdh: number | null, gewichtKg: number | null): number | null {
  return wdh != null && gewichtKg != null ? wdh * gewichtKg : null;
}

/** Summe der Satz-Volumen; null, wenn kein Satz Wiederholungen UND Gewicht hat */
export function summeVolumen(saetze: { wdh: number | null; gewichtKg: number | null }[]): number | null {
  let summe: number | null = null;
  for (const s of saetze) {
    const v = satzVolumen(s.wdh, s.gewichtKg);
    if (v != null) summe = (summe ?? 0) + v;
  }
  return summe;
}

/** Kilogramm ohne unnötige Nachkommastellen: 62.5 → „62.5", 60 → „60", 22.68 → „22.7" */
export function formatKg(kg: number | null): string | null {
  if (kg == null) return null;
  const r = Math.round(kg * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

/** Volumen in kg mit Tausendertrennung (de-CH): 12345 → „12'345 kg" */
export function formatVolumen(kg: number | null): string | null {
  if (kg == null) return null;
  return `${Math.round(kg).toLocaleString("de-CH")} kg`;
}
