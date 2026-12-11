/**
 * Garmin Wrapped — kontrollierte Vergleichsschnittstelle zwischen den
 * Instanzen (keine Zusammenführung von Datenbanken, kein viertes Konto).
 *
 * Jede Instanz bietet unter GET /api/wrapped/export?jahr=JJJJ genau ihren
 * Vergleichsexport an (Whitelist aus lib/engine/wrapped/vergleich.ts) — nur
 * mit dem gemeinsamen Schlüssel und nur, wenn der Athlet die Werte dieses
 * Jahres selbst freigegeben hat. Gegenseitig: Wer nicht freigibt, sieht auch
 * die anderen nicht.
 *
 * Konfiguration (Umgebungsvariablen, nie im Code — Domains sind persönlich):
 *  - WRAPPED_VERGLEICH_SCHLUESSEL: gemeinsames Geheimnis aller Instanzen (≥ 32 Zeichen)
 *  - WRAPPED_PARTNER: Basis-URLs der anderen Instanzen, durch Komma getrennt
 *
 * Abgerufene Exporte werden geprüft (unbekannte Felder verworfen) und in
 * `wrapped_vergleich` gepuffert. Neu geholt wird höchstens alle 15 Minuten
 * und dann mit ETag — unveränderte Aggregate überträgt der Partner nicht
 * erneut (304). Zieht ein Partner die Freigabe zurück (403), wird sein
 * Puffer sofort gelöscht.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { athlet } from "@/config/athlet";
import { getDb } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { berechneRanglisten, berechneScore, pruefeExport, type VergleichExport } from "@/lib/engine/wrapped/vergleich";
import type { PartnerStatus, VergleichStand } from "@/lib/engine/wrapped/story";
import { hash, type WrappedDb } from "./wrapped-service";

const t = schema;
const standardDb = () => getDb() as unknown as WrappedDb;

export const PUFFER_MS = 15 * 60_000;
const ABRUF_TIMEOUT_MS = 5_000;

/** Gemeinsamer Schlüssel; null = Vergleich auf dieser Instanz nicht eingerichtet */
export function vergleichsSchluessel(env: NodeJS.ProcessEnv = process.env): string | null {
  const s = env.WRAPPED_VERGLEICH_SCHLUESSEL?.trim();
  return s && s.length >= 32 ? s : null;
}

/** Partner-URLs (https, ohne Pfad, ohne Duplikate); localhost nur ausserhalb der Produktion */
export function partnerUrls(env: NodeJS.ProcessEnv = process.env): string[] {
  const roh = (env.WRAPPED_PARTNER ?? "").split(/[,\s]+/).filter(Boolean);
  const out = new Set<string>();
  for (const r of roh) {
    try {
      const u = new URL(r);
      const lokal = u.hostname === "localhost" || u.hostname === "127.0.0.1";
      if (u.protocol !== "https:" && !(lokal && env.NODE_ENV !== "production")) continue;
      if (u.username || u.password) continue;
      out.add(u.origin);
    } catch {
      /* ungültige URL ignorieren */
    }
  }
  return [...out];
}

export function vergleichKonfiguriert(env: NodeJS.ProcessEnv = process.env): boolean {
  return vergleichsSchluessel(env) != null && partnerUrls(env).length > 0;
}

/** Bearer-Token zeitkonstant prüfen */
export function schluesselGueltig(header: string | null, env: NodeJS.ProcessEnv = process.env): boolean {
  const soll = vergleichsSchluessel(env);
  if (!soll || !header?.startsWith("Bearer ")) return false;
  const a = createHash("sha256").update(header.slice(7)).digest();
  const b = createHash("sha256").update(soll).digest();
  return timingSafeEqual(a, b);
}

/* ------------------------------------------------------------------ */
/* Partner abrufen                                                     */
/* ------------------------------------------------------------------ */

type Abruf =
  | { art: "ok"; daten: VergleichExport; hash: string }
  | { art: "unveraendert" }
  | { art: "nicht_freigegeben" }
  | { art: "keine_daten" }
  | { art: "ungueltig" }
  | { art: "nicht_erreichbar" };

export async function rufePartnerAb(
  basis: string,
  jahr: number,
  etag: string | null,
  f: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env
): Promise<Abruf> {
  const schluessel = vergleichsSchluessel(env);
  if (!schluessel) return { art: "nicht_erreichbar" };
  try {
    const res = await f(`${basis}/api/wrapped/export?jahr=${jahr}`, {
      headers: { authorization: `Bearer ${schluessel}`, ...(etag ? { "if-none-match": `"${etag}"` } : {}) },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(ABRUF_TIMEOUT_MS),
    });
    if (res.status === 304) return { art: "unveraendert" };
    if (res.status === 403) return { art: "nicht_freigegeben" };
    if (res.status === 404) return { art: "keine_daten" };
    if (!res.ok) return { art: "nicht_erreichbar" };
    const daten = pruefeExport(await res.json().catch(() => null));
    if (!daten || daten.jahr !== jahr || daten.athletId === athlet.id) return { art: "ungueltig" };
    return { art: "ok", daten, hash: hash({ ...daten, stand: "" }) };
  } catch {
    return { art: "nicht_erreichbar" };
  }
}

/**
 * Vergleichsstand für die Story: eigener Export plus die Exporte der
 * Partner, die selbst freigegeben haben. Ohne eigene Freigabe wird nichts
 * abgerufen.
 */
export async function ladeVergleich(
  jahr: number,
  eigenerExport: VergleichExport | null,
  freigegeben: boolean,
  o: { db?: WrappedDb; fetch?: typeof fetch; env?: NodeJS.ProcessEnv; jetzt?: number } = {}
): Promise<VergleichStand> {
  const env = o.env ?? process.env;
  const urls = partnerUrls(env);
  const konfiguriert = vergleichsSchluessel(env) != null && urls.length > 0;
  const leer: VergleichStand = { konfiguriert, freigegeben, partner: [], ranglisten: [], score: null };
  if (!konfiguriert || !freigegeben || !eigenerExport) return leer;

  const db = o.db ?? standardDb();
  const jetzt = o.jetzt ?? Date.now();
  const partner: PartnerStatus[] = [];
  const exporte: VergleichExport[] = [eigenerExport];

  await Promise.all(
    urls.map(async (url) => {
      const [puffer] = await db
        .select()
        .from(t.wrappedVergleich)
        .where(and(eq(t.wrappedVergleich.quelle, url), eq(t.wrappedVergleich.jahr, jahr)));
      const gepuffert = puffer ? pruefeExport(puffer.daten) : null;
      if (puffer && gepuffert && jetzt - new Date(puffer.abgerufenAm).getTime() < PUFFER_MS) {
        partner.push({ name: gepuffert.anzeigename, status: "ok" });
        exporte.push(gepuffert);
        return;
      }
      const r = await rufePartnerAb(url, jahr, puffer?.exportHash ?? null, o.fetch, env);
      if (r.art === "ok") {
        const geaendert = puffer?.exportHash !== r.hash;
        await db
          .insert(t.wrappedVergleich)
          .values({ partnerId: r.daten.athletId, jahr, quelle: url, daten: r.daten, exportHash: r.hash, abgerufenAm: new Date(jetzt), geaendertAm: new Date(jetzt) })
          .onConflictDoUpdate({
            target: [t.wrappedVergleich.partnerId, t.wrappedVergleich.jahr],
            set: {
              quelle: url,
              abgerufenAm: new Date(jetzt),
              // nur bei neuen oder veränderten Aggregaten überschreiben
              ...(geaendert ? { daten: r.daten, exportHash: r.hash, geaendertAm: new Date(jetzt) } : {}),
            },
          });
        partner.push({ name: r.daten.anzeigename, status: "ok" });
        exporte.push(r.daten);
      } else if (r.art === "unveraendert" && puffer && gepuffert) {
        await db
          .update(t.wrappedVergleich)
          .set({ abgerufenAm: new Date(jetzt) })
          .where(and(eq(t.wrappedVergleich.partnerId, puffer.partnerId), eq(t.wrappedVergleich.jahr, jahr)));
        partner.push({ name: gepuffert.anzeigename, status: "ok" });
        exporte.push(gepuffert);
      } else if (r.art === "nicht_freigegeben" || r.art === "keine_daten") {
        // Freigabe zurückgezogen bzw. keine Daten: nichts Gepuffertes mehr zeigen
        if (puffer) {
          await db.delete(t.wrappedVergleich).where(and(eq(t.wrappedVergleich.partnerId, puffer.partnerId), eq(t.wrappedVergleich.jahr, jahr)));
        }
        partner.push({ name: gepuffert?.anzeigename ?? null, status: r.art });
      } else if (r.art === "nicht_erreichbar" && gepuffert) {
        // vorübergehend nicht erreichbar: letzter freigegebener Stand
        partner.push({ name: gepuffert.anzeigename, status: "ok" });
        exporte.push(gepuffert);
      } else {
        partner.push({ name: gepuffert?.anzeigename ?? null, status: r.art === "unveraendert" ? "nicht_erreichbar" : r.art });
      }
    })
  );

  // Doppelte Athleten (zwei URLs derselben Instanz) nur einmal
  const eindeutig = [...new Map(exporte.map((e) => [e.athletId, e])).values()].sort((a, b) => (a.athletId < b.athletId ? -1 : 1));
  partner.sort((a, b) => (a.name ?? "~").localeCompare(b.name ?? "~"));
  return {
    konfiguriert,
    freigegeben,
    partner,
    ranglisten: berechneRanglisten(eindeutig, athlet.id),
    score: berechneScore(eindeutig, athlet.id),
  };
}

/* ------------------------------------------------------------------ */
/* Eigener Export für die Partner                                      */
/* ------------------------------------------------------------------ */

export type ExportAntwort =
  | { status: 200; daten: VergleichExport; etag: string }
  | { status: 304; etag: string }
  | { status: 401 | 403 | 404 };

/**
 * Antwort für GET /api/wrapped/export. Reihenfolge: Schlüssel → Freigabe →
 * Daten. Ohne eingerichteten Schlüssel existiert der Endpunkt nicht (404).
 */
export async function exportFuerPartner(
  jahr: number,
  authorization: string | null,
  ifNoneMatch: string | null,
  deps: {
    env?: NodeJS.ProcessEnv;
    freigabe: (jahr: number) => Promise<boolean>;
    wrapped: (jahr: number) => Promise<{ vergleichExport: VergleichExport | null; exportHash: string | null } | null>;
  }
): Promise<ExportAntwort> {
  const env = deps.env ?? process.env;
  if (!vergleichsSchluessel(env)) return { status: 404 };
  if (!schluesselGueltig(authorization, env)) return { status: 401 };
  if (!(await deps.freigabe(jahr))) return { status: 403 };
  const w = await deps.wrapped(jahr);
  if (!w?.vergleichExport || !w.exportHash) return { status: 404 };
  if (ifNoneMatch && ifNoneMatch.replace(/^W\//, "").replace(/"/g, "") === w.exportHash) return { status: 304, etag: w.exportHash };
  return { status: 200, daten: w.vergleichExport, etag: w.exportHash };
}
