/**
 * Garmin Wrapped — Kalenderjahr, Saison und Normalisierung der Aktivitäten.
 *
 * Regeln:
 *  - Ein Wrapped umfasst genau den 1. Januar bis 31. Dezember in Europe/Zurich.
 *    Massgebend ist der Kalendertag des Aktivitätsstarts in Zürich — eine
 *    Aktivität über Mitternacht gehört zum Starttag, egal in welcher
 *    Zeitzone der Server läuft (Vercel: UTC).
 *  - Saison: Im Dezember läuft das Wrapped des laufenden Jahres (vorläufig),
 *    von Januar bis November das des Vorjahres (abgeschlossen).
 *  - Doppelte Aktivitäten: gleiche ID nur einmal; zwei Aufzeichnungen
 *    derselben Sportart, die sich zu ≥ 80 % zeitlich überdecken und höchstens
 *    10 Minuten versetzt starten, sind dieselbe Einheit (zweites Gerät) — es
 *    zählt die vollständigere. Ein Mensch kann nicht zweimal gleichzeitig
 *    dieselbe Sportart betreiben; ähnliche Zeiten allein genügen nie.
 */
import { istGehen, sportart } from "@/lib/engine/sport";
import { istRadTyp } from "@/lib/engine/rad-analyse";
import { lokalDatum } from "@/lib/format";
import {
  DISTANZ_SPORTARTEN,
  HOEHEN_SPORTARTEN,
  type RohAktivitaet,
  type WrappedAktivitaet,
  type WrappedSport,
} from "./typen";

/** Monat, ab dem das laufende Jahr gezeigt wird (Dezember) */
export const SAISON_START_MONAT = 12;

export interface Saison {
  jahr: number;
  vorlaeufig: boolean;
}

/** Welches Wrapped gehört zu `heute`? */
export function wrappedSaison(heute: string): Saison {
  const jahr = Number(heute.slice(0, 4));
  const monat = Number(heute.slice(5, 7));
  return monat >= SAISON_START_MONAT ? { jahr, vorlaeufig: true } : { jahr: jahr - 1, vorlaeufig: false };
}

/** Gültiges Wrapped-Jahr aus einem Parameter (fehlt er: aktuelle Saison), nie in der Zukunft */
export function wrappedJahr(param: string | null, heute: string): number | null {
  if (param == null) return wrappedSaison(heute).jahr;
  if (!/^\d{4}$/.test(param)) return null;
  const jahr = Number(param);
  return jahr >= 2000 && jahr <= Number(heute.slice(0, 4)) ? jahr : null;
}

/** Ist das Jahr (aus Sicht von `heute`) noch nicht abgeschlossen? */
export function istVorlaeufig(jahr: number, heute: string): boolean {
  return heute <= `${jahr}-12-31`;
}

export function jahresGrenzen(jahr: number): { von: string; bis: string } {
  return { von: `${jahr}-01-01`, bis: `${jahr}-12-31` };
}

/** Letzter berücksichtigter Tag: heute (laufendes Jahr) bzw. 31. Dezember */
export function jahresEnde(jahr: number, heute: string): string {
  const { bis } = jahresGrenzen(jahr);
  return heute < bis ? heute : bis;
}

export function liegtImJahr(datum: string, jahr: number): boolean {
  return datum.slice(0, 4) === String(jahr);
}

/** Kalendertag des Starts in Europe/Zurich */
export function tagZurich(start: Date | string): string {
  return lokalDatum(start instanceof Date ? start : new Date(start));
}

/** Wochentag eines ISO-Datums, 0 = Montag … 6 = Sonntag (unabhängig von der Server-Zeitzone) */
export function wochentag(datum: string): number {
  return (new Date(datum + "T12:00:00Z").getUTCDay() + 6) % 7;
}

/* ------------------------------------------------------------------ */
/* Sportarten                                                          */
/* ------------------------------------------------------------------ */

const MOBILITY = ["yoga", "pilates", "stretch", "breathwork", "flexibility", "mobility"];

/**
 * Sportart für das Wrapped — baut auf dem bestehenden Mapping
 * (`lib/engine/sport.ts`) auf und unterscheidet zusätzlich Ski, Mobility
 * und virtuelle Radfahrten. Krafttraining bleibt Kraft (keine Distanz).
 */
export function wrappedSport(typ: string): WrappedSport {
  const t = (typ ?? "").toLowerCase();
  if (t.includes("ski") || t.includes("snowboard")) return "ski";
  if (istRadTyp(t)) return "velo";
  const s = sportart(t);
  if (s !== "sonstiges") return s;
  if (istGehen(t)) return "wandern";
  if (MOBILITY.some((m) => t.includes(m))) return "mobility";
  return "sonstiges";
}

export function istIndoor(typ: string): boolean {
  const t = (typ ?? "").toLowerCase();
  return t.includes("indoor") || t.includes("treadmill") || t.includes("virtual");
}

/** Lauf mit Zusatzlast (Rucksack/Weste) — gleiche Regel wie compute.ts */
export function hatZusatzlast(name: string | null): boolean {
  const n = (name ?? "").toLowerCase();
  return n.includes("lastlauf") || n.includes("ruck") || n.includes("weste");
}

const zahlOderNull = (v: number | null | undefined, min: number, max: number): number | null =>
  v != null && Number.isFinite(v) && v >= min && v <= max ? v : null;

/** Eine Rohaktivität normalisieren; null = unbrauchbar (keine Dauer, ungültiger Start) */
export function normalisiere(a: RohAktivitaet): WrappedAktivitaet | null {
  const start = a.startZeit instanceof Date ? a.startZeit : new Date(a.startZeit);
  const startMs = start.getTime();
  if (!Number.isFinite(startMs)) return null;
  // Dauer: über 0 und höchstens 48 h (sonst defekte Aufzeichnung)
  if (!(a.dauerS > 0) || a.dauerS > 48 * 3600) return null;
  const sport = wrappedSport(a.typ);
  const distanz = DISTANZ_SPORTARTEN.includes(sport) ? zahlOderNull(a.distanzM, 1, 2_000_000) : null;
  const hm = HOEHEN_SPORTARTEN.includes(sport) ? zahlOderNull(a.hmAuf, 0, 20_000) : null;
  return {
    id: a.id,
    typ: a.typ,
    sport,
    datum: tagZurich(start),
    startMs,
    dauerS: a.dauerS,
    distanzM: distanz,
    hmAuf: hm,
    indoor: istIndoor(a.typ),
    zusatzlast: hatZusatzlast(a.name),
    vo2max: zahlOderNull(a.vo2max ?? null, 20, 95),
    teAnaerob: zahlOderNull(a.teAnaerob ?? null, 0, 5),
  };
}

/** Informationsgehalt einer Aufzeichnung (bei Duplikaten gewinnt die vollständigere) */
function gehalt(a: WrappedAktivitaet): number {
  return (a.distanzM != null ? 2 : 0) + (a.hmAuf != null ? 1 : 0) + a.dauerS / 1e6;
}

/** Zwei Aufzeichnungen derselben Einheit? (gleiche Sportart, ≥ 80 % Überdeckung, Start ≤ 10 Min. versetzt) */
export function istDoppelaufzeichnung(a: WrappedAktivitaet, b: WrappedAktivitaet): boolean {
  if (a.sport !== b.sport) return false;
  if (Math.abs(a.startMs - b.startMs) > 10 * 60_000) return false;
  const ende = Math.min(a.startMs + a.dauerS * 1000, b.startMs + b.dauerS * 1000);
  const anfang = Math.max(a.startMs, b.startMs);
  const ueberdeckung = Math.max(0, ende - anfang);
  const kuerzere = Math.min(a.dauerS, b.dauerS) * 1000;
  return kuerzere > 0 && ueberdeckung / kuerzere >= 0.8;
}

/**
 * Normalisieren und Duplikate entfernen. Ergebnis nach Start sortiert.
 * `duplikate` zählt zusammengeführte Aufzeichnungen (gleiche ID oder Doppelaufzeichnung).
 */
export function bereinige(roh: readonly RohAktivitaet[]): { aktivitaeten: WrappedAktivitaet[]; duplikate: number } {
  const nachId = new Map<number, WrappedAktivitaet>();
  let duplikate = 0;
  for (const r of roh) {
    const a = normalisiere(r);
    if (!a) continue;
    if (nachId.has(a.id)) duplikate++;
    nachId.set(a.id, a); // gleiche ID: letzte Fassung zählt
  }
  const sortiert = [...nachId.values()].sort((x, y) => x.startMs - y.startMs || x.id - y.id);
  const behalten: WrappedAktivitaet[] = [];
  for (const a of sortiert) {
    // Nur Nachbarn im 10-Minuten-Fenster prüfen (sortiert nach Start)
    let ersetzt = false;
    for (let i = behalten.length - 1; i >= 0 && a.startMs - behalten[i].startMs <= 10 * 60_000; i--) {
      if (istDoppelaufzeichnung(behalten[i], a)) {
        duplikate++;
        if (gehalt(a) > gehalt(behalten[i])) behalten[i] = a;
        ersetzt = true;
        break;
      }
    }
    if (!ersetzt) behalten.push(a);
  }
  return { aktivitaeten: behalten, duplikate };
}

/** Nur die Aktivitäten des Kalenderjahres (bis `bis`, Zürcher Kalendertag) */
export function aktivitaetenImJahr(akts: readonly WrappedAktivitaet[], jahr: number, bis?: string): WrappedAktivitaet[] {
  return akts.filter((a) => liegtImJahr(a.datum, jahr) && (bis == null || a.datum <= bis));
}
