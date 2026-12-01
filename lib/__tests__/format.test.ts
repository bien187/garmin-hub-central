import { describe, expect, it } from "vitest";
import {
  formatPaceKurz,
  formatStundenMinuten,
  relativerTag,
  stundeZuerich,
  syncStandText,
  tageszeitGruss,
} from "../format";

describe("Formatierung", () => {
  it("Pace ohne Einheit", () => {
    expect(formatPaceKurz(312)).toBe("5:12");
    expect(formatPaceKurz(359.6)).toBe("6:00");
    expect(formatPaceKurz(null)).toBe("–");
  });
  it("Stunden:Minuten", () => {
    expect(formatStundenMinuten(13500)).toBe("3:45");
    expect(formatStundenMinuten(0)).toBe("0:00");
  });
  it("relativer Tag", () => {
    expect(relativerTag("2026-11-24", "2026-11-24")).toBe("Heute");
    expect(relativerTag("2026-11-25", "2026-11-24")).toBe("Morgen");
    expect(relativerTag("2026-11-23", "2026-11-24")).toBe("Gestern");
    expect(relativerTag("2026-11-27", "2026-11-24")).toMatch(/27/);
  });
  it("Stunde in Zürich und Gruss", () => {
    expect(stundeZuerich(Date.parse("2026-11-24T06:30:00Z"))).toBe(7); // MEZ
    expect(stundeZuerich(Date.parse("2026-07-01T06:30:00Z"))).toBe(8); // MESZ
    expect(tageszeitGruss(7)).toBe("Guten Morgen");
    expect(tageszeitGruss(14)).toBe("Hallo");
    expect(tageszeitGruss(20)).toBe("Guten Abend");
    expect(tageszeitGruss(2)).toMatch(/Nacht/);
  });
  it("Datenstand des letzten Syncs in Zürich", () => {
    const jetzt = Date.parse("2026-11-30T12:00:00Z");
    // Cron 05:35 UTC = 06:35 MEZ
    expect(syncStandText(Date.parse("2026-11-30T05:35:53.857505Z"), jetzt)).toBe("Stand 06:35");
    expect(syncStandText(Date.parse("2026-11-29T18:42:00Z"), jetzt)).toBe("Stand gestern 19:42");
    expect(syncStandText(Date.parse("2026-11-28T17:50:00Z"), jetzt)).toBe("Stand 28.11. 18:50");
    // 23:30 UTC ist in Zürich schon der nächste Tag
    expect(syncStandText(Date.parse("2026-11-29T23:30:00Z"), jetzt)).toBe("Stand 00:30");
    // Sommerzeit
    expect(syncStandText(Date.parse("2026-07-01T05:35:00Z"), Date.parse("2026-07-01T09:00:00Z"))).toBe("Stand 07:35");
  });
});
