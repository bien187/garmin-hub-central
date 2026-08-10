import { tageDiff } from "@/lib/format";

export interface Countdown {
  wochen: number;
  tage: number;
  gesamtTage: number;
  vorbei: boolean;
}

/** Countdown bis zum RS-Start (Tag der Einrückung) */
export function rsCountdown(heute: string, rsDatum: string): Countdown {
  const diff = tageDiff(heute, rsDatum);
  if (diff < 0) return { wochen: 0, tage: 0, gesamtTage: 0, vorbei: true };
  return {
    wochen: Math.floor(diff / 7),
    tage: diff % 7,
    gesamtTage: diff,
    vorbei: false,
  };
}

/** Restwochen (aufgerundet) bis zum RS-Start — Basis für Plan-Interpolationen */
export function restwochen(heute: string, rsDatum: string): number {
  return Math.max(0, Math.ceil(tageDiff(heute, rsDatum) / 7));
}
