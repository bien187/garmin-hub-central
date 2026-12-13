import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

declare global {
  var __ghqDb: ReturnType<typeof createDb> | undefined;
}

/**
 * Neon (Vercel Storage) hängt teils `channel_binding=require` an. postgres.js
 * würde das als Server-Parameter weitergeben → entfernen. `sslmode` bleibt.
 */
export function bereinigeDbUrl(url: string): string {
  try {
    const u = new URL(url);
    u.searchParams.delete("channel_binding");
    return u.toString();
  } catch {
    return url;
  }
}

/** Verbindungs-Einstellungen (exportiert für den Test) */
export const POOL_OPTIONEN = {
  // kompatibel mit Supabase Transaction Pooler (PgBouncer/Supavisor)
  prepare: false,
  // max:1 war ein Fehler: postgres.js hat parallele Abfragen dann auf
  // EINE Verbindung gepipelinet, was der Transaction Pooler nicht
  // verträgt — das Dashboard (7 Abfragen in einem Promise.all) blieb
  // dadurch minutenlang hängen, bis der Statement-Timeout zuschlug.
  // Mit mehreren Verbindungen laufen dieselben Abfragen in ~1 s.
  max: 4,
  // Nie pipelinen: Sind alle Verbindungen belegt, schickt postgres.js weitere
  // Abfragen sonst hinterher (bis 100 je Verbindung, auch beim Verbindungs-
  // aufbau mehrere auf einmal). Mehr gleichzeitige Abfragen als `max` (z. B.
  // Dashboard + Wrapped-Kachel) liessen so seit dem 11.12.2026 bei Ben jede
  // Abfrage der Instanz hängen (60-s-Timeout). Mit 0 läuft je Verbindung genau
  // eine Abfrage, der Rest wartet im Client, bis eine frei wird.
  max_pipeline: 0,
  // Verbindungen zeitnah zurückgeben, damit Serverless-Instanzen den
  // Pooler des Free Tiers nicht mit Leerlauf-Verbindungen belegen.
  idle_timeout: 20,
  connect_timeout: 15,
} as const;

function createDb() {
  const roh = process.env.DATABASE_URL;
  if (!roh) throw new Error("DATABASE_URL ist nicht gesetzt");
  const url = bereinigeDbUrl(roh);
  const client = postgres(url, { ...POOL_OPTIONEN });
  return drizzle(client, { schema });
}

/** Lazy Singleton — überlebt HMR in dev, eine Verbindung pro Lambda */
export function getDb() {
  if (!globalThis.__ghqDb) globalThis.__ghqDb = createDb();
  return globalThis.__ghqDb;
}

export type Db = ReturnType<typeof getDb>;
export * as tables from "./schema";
