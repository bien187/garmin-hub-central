/**
 * Garmin Wrapped — Toneinstellungen dieses Geräts (localStorage). Bewusst
 * nicht in der Datenbank: Lautstärke und Stummschaltung hängen vom Gerät ab
 * (Handy unterwegs, Laptop am Schreibtisch), nicht vom Athleten.
 */
import { STANDARD_TON, type AudioEinstellungen } from "./audio";

export const TON_SCHLUESSEL = "ghq-wrapped-ton";

/** Gespeicherte Werte prüfen; Unbrauchbares fällt auf den Standard zurück */
export function leseTon(roh: string | null): AudioEinstellungen {
  if (!roh) return STANDARD_TON;
  try {
    const o = JSON.parse(roh) as Partial<AudioEinstellungen>;
    const l = typeof o.lautstaerke === "number" && Number.isFinite(o.lautstaerke) ? Math.max(0, Math.min(1, o.lautstaerke)) : STANDARD_TON.lautstaerke;
    return {
      musik: typeof o.musik === "boolean" ? o.musik : STANDARD_TON.musik,
      effekte: typeof o.effekte === "boolean" ? o.effekte : STANDARD_TON.effekte,
      lautstaerke: l,
    };
  } catch {
    return STANDARD_TON;
  }
}

export function ladeTon(): AudioEinstellungen {
  try {
    return leseTon(window.localStorage.getItem(TON_SCHLUESSEL));
  } catch {
    return STANDARD_TON;
  }
}

export function speichereTon(e: AudioEinstellungen): void {
  try {
    window.localStorage.setItem(TON_SCHLUESSEL, JSON.stringify(e));
  } catch {
    /* privater Modus: dann eben nicht gespeichert */
  }
}
