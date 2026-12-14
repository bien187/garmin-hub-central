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
  // Dashboard + Wrapped-Kachel) liessen so jede Abfrage der Instanz hängen
  // (60-s-Timeout der Startseite). Mit 0 läuft je Verbindung genau
  // eine Abfrage, der Rest wartet im Client, bis eine frei wird.
  // Achtung: postgres.js `begin` funktioniert damit nicht — Transaktionen
  // laufen deshalb über `beginUeberReserve` (siehe unten).
  max_pipeline: 0,
  // Verbindungen zeitnah zurückgeben, damit Serverless-Instanzen den
  // Pooler des Free Tiers nicht mit Leerlauf-Verbindungen belegen.
  idle_timeout: 20,
  connect_timeout: 15,
} as const;

type PgClient = ReturnType<typeof postgres>;
type Reserviert = Awaited<ReturnType<PgClient["reserve"]>>;

/**
 * Transaktion auf einer reservierten Verbindung — Ersatz für postgres.js
 * `begin` (drizzle `db.transaction()` ruft `client.begin`).
 *
 * postgres.js übergibt einer Transaktion ihre Verbindung in `execute()` nur,
 * wenn `sent.length < max_pipeline` gilt — mit `max_pipeline: 0` nie. Seit
 * dem 13.12.2026 scheiterte darum jede Transaktion (UNSAFE_TRANSACTION:
 * Woche planen, Schlaf aufbereiten, Zielplan), und das bereits gesendete
 * BEGIN blieb offen: Folgende Abfragen derselben Verbindung liefen in einer
 * nie bestätigten Transaktion und gingen beim Schliessen verloren.
 * `reserve()` kommt ohne diesen Weg aus und pipelinet ebenfalls nicht.
 */
export function beginUeberReserve(client: Pick<PgClient, "reserve">): PgClient["begin"] {
  async function begin(optionen: unknown, fn?: unknown): Promise<unknown> {
    const [modus, aufruf] = typeof optionen === "function" ? ["", optionen] : [String(optionen ?? ""), fn];
    if (typeof aufruf !== "function") throw new Error("Transaktion ohne Funktion");
    const tx: Reserviert = await client.reserve();
    try {
      await tx.unsafe(`begin ${modus.replace(/[^a-z ]/gi, "")}`.trim());
      let nummer = 0;
      // Verschachtelte Transaktionen (drizzle `tx.transaction()`) als Savepoint
      const savepoint = async (f: (s: Reserviert) => unknown) => {
        const name = `s${nummer++}`;
        await tx.unsafe(`savepoint ${name}`);
        try {
          const ergebnis = await f(tx);
          await tx.unsafe(`release savepoint ${name}`);
          return ergebnis;
        } catch (e) {
          await tx.unsafe(`rollback to savepoint ${name}`).catch(() => {});
          throw e;
        }
      };
      Object.assign(tx, { savepoint });
      try {
        const x = (aufruf as (s: Reserviert) => unknown)(tx);
        const ergebnis = await (Array.isArray(x) ? Promise.all(x) : x);
        await tx.unsafe("commit");
        return ergebnis;
      } catch (e) {
        await tx.unsafe("rollback").catch(() => {});
        throw e;
      }
    } finally {
      tx.release();
    }
  }
  return begin as unknown as PgClient["begin"];
}

function createDb() {
  const roh = process.env.DATABASE_URL;
  if (!roh) throw new Error("DATABASE_URL ist nicht gesetzt");
  const url = bereinigeDbUrl(roh);
  const client = postgres(url, { ...POOL_OPTIONEN });
  client.begin = beginUeberReserve(client);
  return drizzle(client, { schema });
}

/** Lazy Singleton — überlebt HMR in dev, eine Verbindung pro Lambda */
export function getDb() {
  if (!globalThis.__ghqDb) globalThis.__ghqDb = createDb();
  return globalThis.__ghqDb;
}

export type Db = ReturnType<typeof getDb>;
export * as tables from "./schema";
