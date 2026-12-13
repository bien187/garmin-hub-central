/**
 * Garmin Wrapped — Datenzugriff, Cache und Status (features.wrapped).
 *
 * Ablauf: `ladeWrapped(jahr)` bildet zuerst eine billige Signatur der
 * Eingangsdaten (Datenstand). Stimmt sie mit dem gespeicherten Cache
 * (`wrapped_jahre`) und der Engine-Version überein, wird nichts neu
 * berechnet. Sonst lädt der Dienst die Daten, rechnet über die reine Engine
 * (`lib/engine/wrapped`) und schreibt das Ergebnis idempotent per Upsert —
 * ein erneuter Sync erzeugt nie doppelte Zeilen, korrigierte oder gelöschte
 * Aktivitäten ändern die Signatur und damit das Ergebnis.
 *
 * Gesundheitswerte liegen in einer eigenen Spalte und verlassen die Instanz
 * nie. Der Vergleichsexport entsteht nur aus den Sportdaten (Whitelist).
 *
 * Alle Funktionen nehmen optional eine Datenbank entgegen (Tests mit PGlite).
 */
import { createHash } from "node:crypto";
import { and, eq, gte, inArray, isNull, lt, lte, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { athlet } from "@/config/athlet";
import { getDb } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { addTage, heuteIso } from "@/lib/format";
import { bestEffort } from "@/lib/engine/riegel";
import type { AerobPunkt } from "@/lib/engine/aerobe-leistung";
import { berechneWrapped, type WrappedEingabe } from "@/lib/engine/wrapped";
import { bereinige, istVorlaeufig, jahresGrenzen, liegtImJahr, tagZurich, wrappedSaison, wrappedSport } from "@/lib/engine/wrapped/jahr";
import { istBestzeitLauf } from "@/lib/engine/wrapped/rekorde";
import { vergleichExportAus, type VergleichExport } from "@/lib/engine/wrapped/vergleich";
import {
  BESTZEIT_DISTANZEN,
  MIN_AKTIVITAETEN,
  WRAPPED_ENGINE_VERSION,
  type BestzeitenJeLauf,
  type WrappedDaten,
  type WrappedGesundheit,
  type WrappedSport,
} from "@/lib/engine/wrapped/typen";

const t = schema;
export type WrappedDb = PgDatabase<PgQueryResultHKT, typeof schema>;
const standardDb = () => getDb() as unknown as WrappedDb;

export const hash = (wert: unknown) => createHash("sha256").update(JSON.stringify(wert)).digest("hex").slice(0, 32);

/* ------------------------------------------------------------------ */
/* Laufbestzeiten aus den Zeitreihen (inkrementeller Cache)            */
/* ------------------------------------------------------------------ */

const BESTZEITEN_KEY = "wrapped_bestzeiten";
const BESTZEITEN_VERSION = 1;

interface BestzeitenCache {
  v: number;
  /** je Lauf: Synchronisationsstand (ms) und Bestzeiten (Strecke → s) */
  laeufe: Record<string, { s: number; e: Partial<Record<string, number>> }>;
}

/**
 * Bestzeiten (1/5/10/21.1 km) je Lauf über `bestEffort` (gleiche Funktion wie
 * das Laufmodell). Ausgewertet werden nur neue oder geänderte Läufe, in
 * Paketen und mit Zeitbudget; der Rest folgt beim nächsten Aufruf.
 */
export async function aktualisiereBestzeiten(
  db: WrappedDb,
  laeufe: readonly { id: number; syncedMs: number }[],
  budgetMs: number
): Promise<{ bestzeiten: BestzeitenJeLauf; offen: number }> {
  const start = Date.now();
  const [zeile] = await db.select().from(t.appSettings).where(eq(t.appSettings.key, BESTZEITEN_KEY));
  const roh = zeile?.value as BestzeitenCache | undefined;
  const cache: BestzeitenCache = roh && roh.v === BESTZEITEN_VERSION ? roh : { v: BESTZEITEN_VERSION, laeufe: {} };

  const offen = laeufe.filter((l) => cache.laeufe[String(l.id)]?.s !== l.syncedMs);
  let erledigt = 0;
  for (let i = 0; i < offen.length && Date.now() - start < budgetMs; i += 15) {
    const paket = offen.slice(i, i + 15);
    const streams = await db
      .select({ id: t.activityStreams.activityId, zeitS: t.activityStreams.zeitS, distanzM: t.activityStreams.distanzM })
      .from(t.activityStreams)
      .where(inArray(t.activityStreams.activityId, paket.map((p) => p.id)));
    const nachId = new Map(streams.map((s) => [s.id, s]));
    for (const p of paket) {
      const s = nachId.get(p.id);
      const e: Partial<Record<string, number>> = {};
      if (s?.zeitS && s.distanzM) {
        for (const d of BESTZEIT_DISTANZEN) {
          const b = bestEffort(s.zeitS, s.distanzM, d);
          if (b) e[String(d)] = Math.round(b.zeitS * 10) / 10;
        }
      }
      cache.laeufe[String(p.id)] = { s: p.syncedMs, e };
      erledigt++;
    }
  }
  // Gelöschte Läufe aus dem Cache entfernen
  const ids = new Set(laeufe.map((l) => String(l.id)));
  for (const k of Object.keys(cache.laeufe)) if (!ids.has(k)) delete cache.laeufe[k];
  if (erledigt > 0 || Object.keys(cache.laeufe).length !== Object.keys(roh?.laeufe ?? {}).length) {
    await db
      .insert(t.appSettings)
      .values({ key: BESTZEITEN_KEY, value: cache })
      .onConflictDoUpdate({ target: t.appSettings.key, set: { value: cache } });
  }
  const bestzeiten: BestzeitenJeLauf = {};
  for (const [id, l] of Object.entries(cache.laeufe)) {
    bestzeiten[Number(id)] = Object.fromEntries(Object.entries(l.e).map(([d, z]) => [Number(d), z]));
  }
  return { bestzeiten, offen: offen.length - erledigt };
}

/* ------------------------------------------------------------------ */
/* Datenstand                                                          */
/* ------------------------------------------------------------------ */

/**
 * Billige Signatur aller Eingangsdaten eines Jahres: Aktivitäten (Anzahl,
 * letzte Synchronisation, Löschungen, ID-Prüfsumme — über alle Jahre wegen
 * Lifetime und Vorjahres-Bestwerten), Gesundheits-Sync, Nächte, Fitness.
 * Im laufenden Jahr gehört „heute" dazu (Wochen bis heute).
 */
export async function datenstand(db: WrappedDb, jahr: number, heute: string): Promise<string> {
  const { von, bis } = jahresGrenzen(jahr);
  const [[a], [h], [n], [c], s] = await Promise.all([
    db
      .select({
        anzahl: sql<number>`count(*)::int`,
        sync: sql<string | null>`max(${t.activities.syncedAt})::text`,
        geloescht: sql<number>`count(${t.activities.deletedAt})::int`,
        geloeschtZuletzt: sql<string | null>`max(${t.activities.deletedAt})::text`,
        pruefsumme: sql<string>`coalesce(sum(${t.activities.id} % 1000003), 0)::text`,
      })
      .from(t.activities),
    db
      .select({ anzahl: sql<number>`count(*)::int` })
      .from(t.dailyHealth)
      .where(and(gte(t.dailyHealth.datum, von), lte(t.dailyHealth.datum, bis))),
    db
      .select({ anzahl: sql<number>`count(*)::int`, zuletzt: sql<string | null>`max(${t.sleepNights.zuletztSynchronisiert})::text` })
      .from(t.sleepNights)
      .where(and(gte(t.sleepNights.datum, von), lte(t.sleepNights.datum, bis))),
    db
      .select({ anzahl: sql<number>`count(*)::int`, ctl: sql<string>`coalesce(round(sum(${t.computedDaily.ctl})::numeric, 1), 0)::text` })
      .from(t.computedDaily)
      .where(and(gte(t.computedDaily.datum, von), lte(t.computedDaily.datum, bis))),
    db
      .select({ aktualisiert: sql<string>`${t.syncState.aktualisiert}::text` })
      .from(t.syncState)
      .where(eq(t.syncState.key, "health")),
  ]);
  return hash({
    v: WRAPPED_ENGINE_VERSION,
    jahr,
    heute: istVorlaeufig(jahr, heute) ? heute : null,
    a,
    h,
    n,
    c,
    healthSync: s[0]?.aktualisiert ?? null,
  });
}

/* ------------------------------------------------------------------ */
/* Eingabe laden und berechnen                                         */
/* ------------------------------------------------------------------ */

export interface LadeOptionen {
  db?: WrappedDb;
  heute?: string;
  /** Aerobic Performance (Standard: bestehender aerob-service); null = nicht verfügbar */
  aerob?: (heute: string) => Promise<{ refHr: number; punkte: AerobPunkt[] } | null>;
  /** Zeitbudget für neue Laufbestzeiten */
  bestzeitenBudgetMs?: number;
  /** Cache ignorieren */
  erzwingen?: boolean;
}

async function standardAerob(heute: string) {
  const { ladeAerobeLeistung } = await import("./aerob-service");
  const a = await ladeAerobeLeistung(heute);
  return a ? { refHr: a.refHr, punkte: a.hauptreihe.punkte } : null;
}

export async function ladeEingabe(db: WrappedDb, jahr: number, heute: string, o: LadeOptionen = {}): Promise<WrappedEingabe> {
  const { von, bis } = jahresGrenzen(jahr);
  const ende = heute < bis ? heute : bis;
  const [akts, gesundheit, naechte, fitness] = await Promise.all([
    db
      .select({
        id: t.activities.id,
        typ: t.activities.typ,
        name: t.activities.name,
        startZeit: t.activities.startZeit,
        dauerS: t.activities.dauerS,
        distanzM: t.activities.distanzM,
        hmAuf: t.activities.hmAuf,
        vo2max: t.activities.vo2maxWert,
        teAnaerob: t.activities.trainingseffektAnaerob,
        syncedAt: t.activities.syncedAt,
      })
      .from(t.activities)
      .where(isNull(t.activities.deletedAt)),
    db
      .select({
        datum: t.dailyHealth.datum,
        ruhepuls: t.dailyHealth.ruhepuls,
        hrv: t.dailyHealth.hrvLetzteNacht,
        stress: t.dailyHealth.stressAvg,
        bodyBatteryMax: t.dailyHealth.bodyBatteryMax,
        readiness: t.dailyHealth.trainingReadiness,
        schritte: t.dailyHealth.schritte,
        schlafDauerS: t.dailyHealth.schlafDauerS,
        schlafScore: t.dailyHealth.schlafScore,
      })
      .from(t.dailyHealth)
      .where(and(gte(t.dailyHealth.datum, von), lte(t.dailyHealth.datum, ende))),
    db
      .select({ datum: t.sleepNights.datum, dauerS: t.sleepNights.schlafDauerS, score: t.sleepNights.garminScore })
      .from(t.sleepNights)
      .where(and(gte(t.sleepNights.datum, von), lte(t.sleepNights.datum, ende))),
    db
      .select({ datum: t.computedDaily.datum, ctl: t.computedDaily.ctl, acwr: t.computedDaily.acwr })
      .from(t.computedDaily)
      .where(and(gte(t.computedDaily.datum, von), lte(t.computedDaily.datum, ende))),
  ]);

  // Bestzeiten nur für Läufe, die dafür überhaupt zählen
  const { aktivitaeten } = bereinige(akts);
  const kandidaten = new Set(aktivitaeten.filter(istBestzeitLauf).map((a) => a.id));
  const laeufe = akts
    .filter((a) => kandidaten.has(a.id))
    .map((a) => ({ id: a.id, syncedMs: a.syncedAt ? new Date(a.syncedAt).getTime() : 0 }));
  const { bestzeiten, offen } = await aktualisiereBestzeiten(db, laeufe, o.bestzeitenBudgetMs ?? 12_000);

  const aerob = await (o.aerob ?? standardAerob)(ende).catch(() => null);

  return {
    jahr,
    heute,
    aktivitaeten: akts,
    bestzeiten,
    bestzeitenUnvollstaendig: offen > 0,
    fitnessTage: fitness,
    aerob,
    gesundheitTage: gesundheit,
    naechte,
  };
}

export interface WrappedZeile {
  jahr: number;
  vorlaeufig: boolean;
  daten: WrappedDaten;
  gesundheit: WrappedGesundheit | null;
  vergleichExport: VergleichExport | null;
  exportHash: string | null;
  berechnetAm: string;
  geaendertAm: string;
  /** true = in diesem Aufruf neu berechnet */
  neuBerechnet: boolean;
}

function zeileAus(r: typeof t.wrappedJahre.$inferSelect, neuBerechnet: boolean): WrappedZeile {
  return {
    jahr: r.jahr,
    vorlaeufig: r.vorlaeufig,
    daten: r.daten as WrappedDaten,
    gesundheit: (r.gesundheit as WrappedGesundheit | null) ?? null,
    vergleichExport: (r.vergleichExport as VergleichExport | null) ?? null,
    exportHash: r.exportHash,
    berechnetAm: new Date(r.berechnetAm).toISOString(),
    geaendertAm: new Date(r.geaendertAm).toISOString(),
    neuBerechnet,
  };
}

/**
 * Wrapped eines Jahres aus dem Cache bzw. neu berechnet. null = zu wenige
 * Aktivitäten (ein eventuell vorhandener alter Cache wird dann entfernt,
 * z. B. nach dem Löschen von Aktivitäten).
 */
export async function ladeWrapped(jahr: number, o: LadeOptionen = {}): Promise<WrappedZeile | null> {
  const db = o.db ?? standardDb();
  const heute = o.heute ?? heuteIso();
  const signatur = await datenstand(db, jahr, heute);
  const [alt] = await db
    .select()
    .from(t.wrappedJahre)
    .where(and(eq(t.wrappedJahre.athletId, athlet.id), eq(t.wrappedJahre.jahr, jahr)));
  if (!o.erzwingen && alt && alt.datenstand === signatur && alt.engineVersion === WRAPPED_ENGINE_VERSION) {
    return zeileAus(alt, false);
  }

  const eingabe = await ladeEingabe(db, jahr, heute, o);
  const ergebnis = berechneWrapped(eingabe);
  if (!ergebnis) {
    if (alt) await db.delete(t.wrappedJahre).where(and(eq(t.wrappedJahre.athletId, athlet.id), eq(t.wrappedJahre.jahr, jahr)));
    return null;
  }

  const jetzt = new Date();
  // Export: Stand = Zeitpunkt der letzten inhaltlichen Änderung der Aggregate
  const kern = vergleichExportAus(ergebnis.daten, athlet, "");
  const exportHash = hash(kern);
  const altStand = (alt?.vergleichExport as VergleichExport | null)?.stand;
  const vergleichExport: VergleichExport = { ...kern, stand: alt?.exportHash === exportHash && altStand ? altStand : jetzt.toISOString() };
  // Inhalt ohne „heute": unveränderte Werte lassen geaendert_am stehen
  const inhalt = hash({ d: { ...ergebnis.daten, heute: null }, g: ergebnis.gesundheit });
  const altInhalt = alt ? hash({ d: { ...(alt.daten as WrappedDaten), heute: null }, g: alt.gesundheit }) : null;
  const geaendertAm = alt && altInhalt === inhalt ? alt.geaendertAm : jetzt;
  // Unvollständige Bestzeiten: Signatur nie „fertig", damit der nächste Aufruf weiterrechnet
  const gespeicherteSignatur = ergebnis.daten.hinweise.bestzeitenUnvollstaendig ? `${signatur}:offen` : signatur;

  const werte = {
    athletId: athlet.id,
    jahr,
    engineVersion: WRAPPED_ENGINE_VERSION,
    datenstand: gespeicherteSignatur,
    vorlaeufig: ergebnis.daten.vorlaeufig,
    daten: ergebnis.daten,
    gesundheit: ergebnis.gesundheit,
    vergleichExport,
    exportHash,
    berechnetAm: jetzt,
    geaendertAm,
  };
  const [neu] = await db
    .insert(t.wrappedJahre)
    .values(werte)
    .onConflictDoUpdate({
      target: [t.wrappedJahre.athletId, t.wrappedJahre.jahr],
      set: {
        engineVersion: werte.engineVersion,
        datenstand: werte.datenstand,
        vorlaeufig: werte.vorlaeufig,
        daten: werte.daten,
        gesundheit: werte.gesundheit,
        vergleichExport: werte.vergleichExport,
        exportHash: werte.exportHash,
        berechnetAm: werte.berechnetAm,
        geaendertAm: werte.geaendertAm,
      },
    })
    .returning();
  return zeileAus(neu, true);
}

/** Täglicher Cron bzw. nach einem Sync: Wrapped der aktuellen Saison vorberechnen */
export async function aktualisiereWrapped(o: LadeOptionen = {}): Promise<{ jahr: number; neuBerechnet: boolean } | null> {
  const heute = o.heute ?? heuteIso();
  const { jahr } = wrappedSaison(heute);
  const w = await ladeWrapped(jahr, { ...o, heute });
  return w ? { jahr, neuBerechnet: w.neuBerechnet } : null;
}

/* ------------------------------------------------------------------ */
/* Status und Freigabe                                                 */
/* ------------------------------------------------------------------ */

export interface WrappedStatus {
  geoeffnetAm: string | null;
  vergleichFreigegebenAm: string | null;
}

export async function ladeStatus(jahr: number, db: WrappedDb = standardDb()): Promise<WrappedStatus> {
  const [s] = await db
    .select()
    .from(t.wrappedStatus)
    .where(and(eq(t.wrappedStatus.athletId, athlet.id), eq(t.wrappedStatus.jahr, jahr)));
  return {
    geoeffnetAm: s ? new Date(s.geoeffnetAm).toISOString() : null,
    vergleichFreigegebenAm: s?.vergleichFreigegebenAm ? new Date(s.vergleichFreigegebenAm).toISOString() : null,
  };
}

/**
 * Erster Klick auf „Jetzt starten": Zeitpunkt festhalten. Weitere Aufrufe
 * (erneutes Ansehen) ändern nichts. Rückgabe: true = jetzt erstmals geöffnet.
 */
export async function markiereGeoeffnet(jahr: number, db: WrappedDb = standardDb()): Promise<boolean> {
  const neu = await db
    .insert(t.wrappedStatus)
    .values({ athletId: athlet.id, jahr })
    .onConflictDoNothing({ target: [t.wrappedStatus.athletId, t.wrappedStatus.jahr] })
    .returning({ jahr: t.wrappedStatus.jahr });
  return neu.length > 0;
}

/** Vergleichswerte dieses Jahres freigeben bzw. zurückziehen */
export async function setzeFreigabe(jahr: number, freigegeben: boolean, db: WrappedDb = standardDb()): Promise<void> {
  const wert = freigegeben ? new Date() : null;
  await db
    .insert(t.wrappedStatus)
    .values({ athletId: athlet.id, jahr, vergleichFreigegebenAm: wert })
    .onConflictDoUpdate({
      target: [t.wrappedStatus.athletId, t.wrappedStatus.jahr],
      set: { vergleichFreigegebenAm: wert },
    });
}

/* ------------------------------------------------------------------ */
/* Dashboard-Kachel                                                    */
/* ------------------------------------------------------------------ */

export interface WrappedKachel {
  jahr: number;
  vorlaeufig: boolean;
  geoeffnet: boolean;
  /** Sportarten des Jahres (Teaser-Symbole, ohne Zahlen), häufigste zuerst */
  sportarten: WrappedSport[];
}

/** Höchstens so lange darf die Wrapped-Kachel das Dashboard aufhalten */
export const KACHEL_FRIST_MS = 4_000;

/**
 * Für die Startseite: `ladeKachel` mit Zeitgrenze. Ein Fehler oder eine
 * Zeitüberschreitung blendet nur die Kachel aus und landet im Log —
 * ausschliesslich die Fehlermeldung bzw. die Dauer, nie Werte.
 */
export async function ladeKachelSicher(
  o: { db?: WrappedDb; heute?: string; fristMs?: number; laden?: typeof ladeKachel } = {}
): Promise<WrappedKachel | null> {
  const frist = o.fristMs ?? KACHEL_FRIST_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const zeitUm = new Promise<"zeit">((r) => {
    timer = setTimeout(() => r("zeit"), frist);
  });
  try {
    const ergebnis = await Promise.race([(o.laden ?? ladeKachel)({ db: o.db, heute: o.heute }), zeitUm]);
    if (ergebnis === "zeit") {
      console.warn(`Wrapped-Kachel: nach ${frist} ms abgebrochen, Dashboard ohne Kachel`);
      return null;
    }
    return ergebnis;
  } catch (e) {
    console.error("Wrapped-Kachel nicht geladen:", e instanceof Error ? e.message : "unbekannter Fehler");
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Was die Dashboard-Kacheln brauchen — ohne Berechnung: Status und die
 * Sportarten des Saisonjahres. null = kein Wrapped (zu wenige Aktivitäten).
 */
export async function ladeKachel(o: { db?: WrappedDb; heute?: string } = {}): Promise<WrappedKachel | null> {
  const db = o.db ?? standardDb();
  const heute = o.heute ?? heuteIso();
  const { jahr, vorlaeufig } = wrappedSaison(heute);
  const { von, bis } = jahresGrenzen(jahr);
  // Grenzen in UTC grosszügig, der Zürcher Kalendertag entscheidet unten
  const [akts, status] = await Promise.all([
    db
      .select({ typ: t.activities.typ, startZeit: t.activities.startZeit })
      .from(t.activities)
      .where(
        and(
          isNull(t.activities.deletedAt),
          gte(t.activities.startZeit, new Date(addTage(von, -1) + "T00:00:00Z")),
          lt(t.activities.startZeit, new Date(addTage(bis, 2) + "T00:00:00Z"))
        )
      ),
    ladeStatus(jahr, db),
  ]);
  const ende = heute < bis ? heute : bis;
  const imJahr = akts.filter((a) => {
    const d = tagZurich(a.startZeit);
    return liegtImJahr(d, jahr) && d <= ende;
  });
  if (imJahr.length < MIN_AKTIVITAETEN) return null;
  const zaehler = new Map<WrappedSport, number>();
  for (const a of imJahr) zaehler.set(wrappedSport(a.typ), (zaehler.get(wrappedSport(a.typ)) ?? 0) + 1);
  const sportarten = [...zaehler.entries()]
    .sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))
    .map(([s]) => s)
    .slice(0, 5);
  return { jahr, vorlaeufig, geoeffnet: status.geoeffnetAm != null, sportarten };
}
