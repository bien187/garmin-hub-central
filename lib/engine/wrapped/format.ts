/**
 * Garmin Wrapped — Zahlenformate (de-CH), gemeinsam für Story-Aufbau,
 * Player-Karten und Teilbild. Rein, client-sicher.
 */
import { formatDauer } from "@/lib/format";

export type WertFormat =
  | "anzahl"
  | "stunden"
  | "km"
  | "hm"
  | "tage"
  | "wochen"
  | "zeit"
  | "kmh"
  | "vo2"
  | "pace"
  | "dauer"
  | "prozent"
  | "bpm"
  | "ms"
  | "ctl"
  | "sportarten"
  | "schritte";

export const MONATE = [
  "Januar",
  "Februar",
  "März",
  "April",
  "Mai",
  "Juni",
  "Juli",
  "August",
  "September",
  "Oktober",
  "November",
  "Dezember",
] as const;
export const MONATE_KURZ = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"] as const;
export const WOCHENTAGE = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"] as const;
export const WOCHENTAGE_KURZ = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"] as const;

export const zahl = (n: number, stellen = 0) =>
  n.toLocaleString("de-CH", { minimumFractionDigits: stellen, maximumFractionDigits: stellen });

/** Pace s/km → „4:52" */
export function paceText(sProKm: number): string {
  const m = Math.floor(sProKm / 60);
  const s = Math.round(sProKm % 60);
  return s === 60 ? `${m + 1}:00` : `${m}:${String(s).padStart(2, "0")}`;
}

/** Wert und Einheit getrennt (grosse Zahl + kleine Einheit im Layout) */
export function wertText(wert: number, format: WertFormat): { wert: string; einheit: string } {
  switch (format) {
    case "anzahl":
      return { wert: zahl(wert), einheit: "" };
    case "schritte":
      return { wert: zahl(wert), einheit: "Schritte" };
    case "sportarten":
      return { wert: zahl(wert), einheit: wert === 1 ? "Sportart" : "Sportarten" };
    case "stunden":
      return { wert: zahl(wert / 3600, wert < 36_000 ? 1 : 0), einheit: "h" };
    case "km": {
      const km = wert / 1000;
      return { wert: zahl(km, km < 100 ? 1 : 0), einheit: "km" };
    }
    case "hm":
      return { wert: zahl(Math.round(wert)), einheit: "Hm" };
    case "tage":
      return { wert: zahl(wert), einheit: wert === 1 ? "Tag" : "Tage" };
    case "wochen":
      return { wert: zahl(wert), einheit: wert === 1 ? "Woche" : "Wochen" };
    case "zeit":
      return { wert: formatDauer(wert), einheit: "" };
    case "dauer": {
      const min = Math.round(wert / 60);
      return { wert: `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`, einheit: "h" };
    }
    case "kmh":
      return { wert: zahl(wert, 1), einheit: "km/h" };
    case "vo2":
      return { wert: `${wert > 0 ? "+" : wert < 0 ? "−" : "±"}${zahl(Math.abs(wert), 1)}`, einheit: "" };
    case "pace":
      return { wert: paceText(wert), einheit: "/km" };
    case "prozent":
      return { wert: zahl(wert * 100), einheit: "%" };
    case "bpm":
      return { wert: zahl(wert), einheit: "bpm" };
    case "ms":
      return { wert: zahl(wert), einheit: "ms" };
    case "ctl":
      return { wert: zahl(wert), einheit: "" };
  }
}

export function wertMitEinheit(wert: number, format: WertFormat): string {
  const t = wertText(wert, format);
  return t.einheit ? `${t.wert} ${t.einheit}` : t.wert;
}

/** „14. März" */
export function datumText(iso: string): string {
  return `${Number(iso.slice(8, 10))}. ${MONATE[Number(iso.slice(5, 7)) - 1]}`;
}

/** „14.3.2026" */
export function datumKurz(iso: string): string {
  return `${Number(iso.slice(8, 10))}.${Number(iso.slice(5, 7))}.${iso.slice(0, 4)}`;
}
