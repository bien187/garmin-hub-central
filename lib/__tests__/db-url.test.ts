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
