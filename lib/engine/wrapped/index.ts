/**
 * Garmin Wrapped — Einstieg der Engine: aus Rohdaten ein Jahresrückblick.
 * Rein und deterministisch (gleiche Eingabe → gleiches Ergebnis). Die
 * Datenbank liest `lib/server/wrapped-service.ts`.
 */
import { addTage } from "@/lib/format";
import type { AerobPunkt } from "@/lib/engine/aerobe-leistung";
import { aerobEntwicklung, fitnessEntwicklung, vo2maxEntwicklung } from "./entwicklung";
import { berechneGesundheit } from "./gesundheit";
import { aktivitaetenImJahr, bereinige, istVorlaeufig, jahresEnde, jahresGrenzen } from "./jahr";
import { berechneJahreszahlen, berechneKonstanz, berechneSportarten } from "./kennzahlen";
import { berechneLifetime } from "./lifetime";
import { bestimmePersona } from "./persona";
import { berechneRekorde } from "./rekorde";
import {
  MIN_AKTIVITAETEN,
  WRAPPED_ENGINE_VERSION,
  type BestzeitenJeLauf,
  type RohAktivitaet,
  type RohGesundheitsTag,
  type RohNacht,
  type WrappedDaten,
  type WrappedGesundheit,
} from "./typen";

export interface WrappedEingabe {
  jahr: number;
  /** heute in Europe/Zurich */
  heute: string;
  /** alle nicht gelöschten Aktivitäten (auch frühere Jahre: Lifetime, „neuer Bestwert") */
  aktivitaeten: readonly RohAktivitaet[];
  bestzeiten: BestzeitenJeLauf;
  bestzeitenUnvollstaendig: boolean;
  /** computed_daily */
  fitnessTage: readonly { datum: string; ctl: number; acwr: number | null }[];
  /** Aerobic Performance (Hauptreihe) oder null */
  aerob: { refHr: number; punkte: readonly AerobPunkt[] } | null;
  gesundheitTage: readonly RohGesundheitsTag[];
  naechte: readonly RohNacht[];
}

export interface WrappedErgebnis {
  daten: WrappedDaten;
  gesundheit: WrappedGesundheit;
}

/** null = zu wenige Aktivitäten im Jahr für einen Rückblick */
export function berechneWrapped(e: WrappedEingabe): WrappedErgebnis | null {
  const bis = jahresEnde(e.jahr, e.heute);
  const { aktivitaeten: alle, duplikate } = bereinige(e.aktivitaeten);
  // Bis heute (Zürich): spätere Zeitstempel (Uhrzeit-Fehler) zählen nie
  const bisHeute = alle.filter((a) => a.datum <= e.heute);
  const jahr = aktivitaetenImJahr(bisHeute, e.jahr, bis);
  if (jahr.length < MIN_AKTIVITAETEN) return null;
  const vorher = bisHeute.filter((a) => a.datum < jahresGrenzen(e.jahr).von);

  const zahlen = berechneJahreszahlen(jahr, e.jahr, e.heute);
  const sportarten = berechneSportarten(jahr);
  const konstanz = berechneKonstanz(jahr, e.jahr, e.heute);
  const entwicklung = {
    vo2max: vo2maxEntwicklung(jahr),
    aerob: aerobEntwicklung(e.aerob, e.jahr, bis),
    fitness: fitnessEntwicklung(e.fitnessTage, e.jahr, bis),
  };
  const daten: WrappedDaten = {
    version: WRAPPED_ENGINE_VERSION,
    jahr: e.jahr,
    vorlaeufig: istVorlaeufig(e.jahr, e.heute),
    heute: e.heute,
    bis,
    zahlen,
    sportarten,
    vielfalt: sportarten.length,
    konstanz,
    rekorde: berechneRekorde(jahr, vorher, e.bestzeiten),
    entwicklung,
    // Lifetime: alles bis zum Ende dieses Jahres (ein früheres Wrapped zeigt den damaligen Stand)
    lifetime: berechneLifetime(bisHeute.filter((a) => a.datum <= bis)),
    persona: bestimmePersona({ jahr: e.jahr, heute: e.heute, akts: jahr, zahlen, sportarten, konstanz, entwicklung }),
    hinweise: { duplikate, bestzeitenUnvollstaendig: e.bestzeitenUnvollstaendig },
  };
  const gesundheit = berechneGesundheit(e.gesundheitTage, e.naechte, jahr, e.jahr, bis);
  return { daten, gesundheit };
}

/** Tag nach dem Jahresende (für Abfragen mit Zeitstempeln) */
export const tagNachJahr = (jahr: number) => addTage(jahresGrenzen(jahr).bis, 1);

export * from "./typen";
export { wrappedSaison, istVorlaeufig, wrappedSport, tagZurich } from "./jahr";
