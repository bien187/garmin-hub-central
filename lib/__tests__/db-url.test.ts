import { describe, expect, it } from "vitest";
import { bereinigeDbUrl } from "@/lib/db";

describe("bereinigeDbUrl (Neon über Vercel Storage)", () => {
  it("entfernt channel_binding, behält sslmode", () => {
    const u = bereinigeDbUrl("postgresql://u:p@ep-x-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require");
    expect(u).toContain("sslmode=require");
    expect(u).not.toContain("channel_binding");
    expect(u).toContain("ep-x-pooler.eu-central-1.aws.neon.tech");
  });
  it("lässt Supabase-URLs unverändert", () => {
    const s = "postgres://postgres.abc:pw@aws-0-eu-central-1.pooler.supabase.com:6543/postgres?sslmode=require";
    expect(bereinigeDbUrl(s)).toBe(s);
  });
});

describe("Verbindungspool", () => {
  it("pipelinet nie: postgres.js übernimmt max_pipeline 0 (nicht den Standard 100)", async () => {
    const { POOL_OPTIONEN } = await import("@/lib/db");
    const postgres = (await import("postgres")).default;
    expect(POOL_OPTIONEN.max_pipeline).toBe(0);
    expect(POOL_OPTIONEN.max).toBeGreaterThanOrEqual(2);
    // Client anlegen verbindet noch nicht — geprüft wird nur die übernommene Einstellung
    const sql = postgres("postgres://x@localhost:5432/x", { ...POOL_OPTIONEN });
    expect((sql.options as unknown as { max_pipeline: number }).max_pipeline).toBe(0);
    expect(sql.options.prepare).toBe(false);
    await sql.end({ timeout: 0 });
  });
});

/* Regression 14.12.2026: postgres.js `begin` setzt mit max_pipeline 0 nie seine
   Verbindung (UNSAFE_TRANSACTION) und liess ein offenes BEGIN zurück — jede
   Transaktion (Woche planen, Schlaf, Zielplan) scheiterte. */
describe("Transaktionen über eine reservierte Verbindung", () => {
  async function fake() {
    const { beginUeberReserve } = await import("@/lib/db");
    const log: string[] = [];
    let freigegeben = 0;
    const tx = {
      unsafe: async (s: string) => {
        log.push(s);
        if (s.includes("kaputt")) throw new Error("SQL-Fehler");
        return [];
      },
      release: () => {
        freigegeben++;
      },
    };
    const begin = beginUeberReserve({ reserve: async () => tx } as never) as unknown as (
      f: (s: typeof tx & { savepoint: (g: (s: typeof tx) => unknown) => Promise<unknown> }) => unknown
    ) => Promise<unknown>;
    return { begin, log, freigegeben: () => freigegeben };
  }

  it("begin → Abfragen → commit, danach Verbindung zurück", async () => {
    const f = await fake();
    const r = await f.begin(async (tx) => {
      await tx.unsafe("insert 1");
      return "ok";
    });
    expect(r).toBe("ok");
    expect(f.log).toEqual(["begin", "insert 1", "commit"]);
    expect(f.freigegeben()).toBe(1);
  });

  it("Fehler → rollback, Fehler wird weitergereicht, Verbindung zurück", async () => {
    const f = await fake();
    await expect(f.begin(async (tx) => tx.unsafe("kaputt"))).rejects.toThrow("SQL-Fehler");
    expect(f.log).toEqual(["begin", "kaputt", "rollback"]);
    expect(f.freigegeben()).toBe(1);
  });

  it("verschachtelte Transaktion als Savepoint", async () => {
    const f = await fake();
    await f.begin(async (tx) => {
      await tx.savepoint(async (s) => s.unsafe("insert 2"));
      await tx.savepoint(async (s) => s.unsafe("kaputt")).catch(() => {});
    });
    expect(f.log).toEqual([
      "begin",
      "savepoint s0",
      "insert 2",
      "release savepoint s0",
      "savepoint s1",
      "kaputt",
      "rollback to savepoint s1",
      "commit",
    ]);
  });
});
