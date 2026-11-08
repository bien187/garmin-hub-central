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
