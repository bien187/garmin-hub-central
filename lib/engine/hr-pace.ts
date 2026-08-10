/**
 * Pace bei gegebenem Puls — der aussagekräftigste Fortschrittsindikator für
 * den Grundlagenaufbau. Sinkt die Pace bei gleichbleibendem Puls, wächst die
 * aerobe Basis; Bestzeiten sagen darüber wenig aus.
 *
 * Zusätzlich: Anteil der Laufzeit oberhalb von Zone 2 — die Grundlage für
 * die Intensitäts-Ampel („war der lockere Lauf wirklich locker?").
 */

/** Unplausible Segmente aussortieren: Stehen, GPS-Sprünge, Tunnel */
const MIN_PACE_S_KM = 150; // 2:30/km — schneller ist kein Dauerlauf
const MAX_PACE_S_KM = 1500; // 25:00/km — langsamer ist Stehen

function median(werte: number[]): number {
  const s = [...werte].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[m - 1] + s[m]) / 2 : s[m];
}

export interface Streams {
  zeitS: (number | null)[] | null;
  distanzM: (number | null)[] | null;
  hr: (number | null)[] | null;
}

/**
 * Median-Pace über alle Sample-Segmente, deren Puls im Band um `zielHf`
 * liegt. `null`, wenn zu wenig verwertbare Segmente vorliegen.
 */
export function paceBeiHf(
  streams: Streams,
  zielHf: number,
  toleranzBpm = 5,
  minSegmente = 20
): number | null {
  const { zeitS, distanzM, hr } = streams;
  if (!zeitS || !distanzM || !hr) return null;
  const n = Math.min(zeitS.length, distanzM.length, hr.length);
  if (n < 2) return null;

  const paces: number[] = [];
  for (let i = 1; i < n; i++) {
    const t0 = zeitS[i - 1];
    const t1 = zeitS[i];
    const d0 = distanzM[i - 1];
    const d1 = distanzM[i];
    const h0 = hr[i - 1];
    const h1 = hr[i];
    if (t0 == null || t1 == null || d0 == null || d1 == null) continue;
    if (h0 == null || h1 == null) continue;

    const dt = t1 - t0;
    const dd = d1 - d0;
    if (dt <= 0 || dd <= 0) continue;

    const hfMittel = (h0 + h1) / 2;
    if (Math.abs(hfMittel - zielHf) > toleranzBpm) continue;

    const pace = dt / (dd / 1000);
    if (pace < MIN_PACE_S_KM || pace > MAX_PACE_S_KM) continue;
    paces.push(pace);
  }

  if (paces.length < minSegmente) return null;
  return Math.round(median(paces));
}

/**
 * Anteil der erfassten Zeit oberhalb der Z2-Obergrenze (0–1).
 * `null`, wenn keine brauchbaren Pulsdaten vorliegen.
 */
export function anteilUeberZone(
  streams: Pick<Streams, "zeitS" | "hr">,
  obergrenzeBpm: number
): number | null {
  const { zeitS, hr } = streams;
  if (!zeitS || !hr) return null;
  const n = Math.min(zeitS.length, hr.length);
  if (n < 2) return null;

  let gesamt = 0;
  let darueber = 0;
  for (let i = 1; i < n; i++) {
    const t0 = zeitS[i - 1];
    const t1 = zeitS[i];
    const h0 = hr[i - 1];
    const h1 = hr[i];
    if (t0 == null || t1 == null || h0 == null || h1 == null) continue;
    const dt = t1 - t0;
    if (dt <= 0 || dt > 60) continue; // Lücken (Pause) nicht mitzählen
    gesamt += dt;
    if ((h0 + h1) / 2 > obergrenzeBpm) darueber += dt;
  }

  if (gesamt < 300) return null; // unter 5 Min Messzeit nicht aussagekräftig
  return darueber / gesamt;
}

export type IntensitaetsStufe = "locker" | "grenzwertig" | "zu_hart";

/**
 * Ampel für einen Lauf. Bewusst grosszügig: Ein Viertel der Zeit über Z2
 * ist bei Wellen im Gelände normal, erst darüber wird konsequent zu hart
 * gelaufen.
 */
export function intensitaetsStufe(anteilUeberZ2: number): IntensitaetsStufe {
  if (anteilUeberZ2 <= 0.25) return "locker";
  if (anteilUeberZ2 <= 0.5) return "grenzwertig";
  return "zu_hart";
}

export interface WochenPacePunkt {
  /** Montag der Woche (ISO) */
  woche: string;
  paceSKm: number;
  /** Anzahl Läufe, die in den Wert eingeflossen sind */
  laeufe: number;
}

/**
 * Wochenserie aus Einzelmessungen: Median je Woche, damit ein einzelner
 * Ausreisser den Trend nicht kippt.
 */
export function wochenSerie(
  messungen: { woche: string; paceSKm: number }[]
): WochenPacePunkt[] {
  const proWoche = new Map<string, number[]>();
  for (const m of messungen) {
    const list = proWoche.get(m.woche) ?? [];
    list.push(m.paceSKm);
    proWoche.set(m.woche, list);
  }
  return [...proWoche.entries()]
    .map(([woche, paces]) => ({
      woche,
      paceSKm: Math.round(median(paces)),
      laeufe: paces.length,
    }))
    .sort((a, b) => a.woche.localeCompare(b.woche));
}

/**
 * Trend über die Serie: Differenz der Median-Pace zwischen erstem und
 * letztem Drittel, in Sekunden pro km. Negativ = schneller bei gleichem
 * Puls = die Basis wächst.
 */
export function paceTrend(serie: WochenPacePunkt[]): number | null {
  if (serie.length < 6) return null;
  const drittel = Math.floor(serie.length / 3);
  const frueh = serie.slice(0, drittel).map((p) => p.paceSKm);
  const spaet = serie.slice(-drittel).map((p) => p.paceSKm);
  return Math.round(median(spaet) - median(frueh));
}
