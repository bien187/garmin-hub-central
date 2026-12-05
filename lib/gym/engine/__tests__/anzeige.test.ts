import { describe, expect, it } from "vitest";
import { formatKg, formatVolumen, garminAnzeigeName, satzVolumen, summeVolumen } from "../anzeige";

describe("garminAnzeigeName", () => {
  it("macht Garmin-Schlüssel lesbar, genauer Name vor Kategorie", () => {
    expect(garminAnzeigeName("BENCH_PRESS", "BARBELL_BENCH_PRESS")).toBe("Barbell Bench Press");
    expect(garminAnzeigeName("LAT_PULLDOWN", null)).toBe("Lat Pulldown");
    expect(garminAnzeigeName(null, "CURL")).toBe("Curl");
  });
  it("ohne Erkennung → null statt geratenem Namen", () => {
    expect(garminAnzeigeName(null, null)).toBeNull();
    expect(garminAnzeigeName("UNKNOWN", null)).toBeNull();
    expect(garminAnzeigeName("", "")).toBeNull();
  });
});

describe("Volumen", () => {
  it("Satz: Wiederholungen × kg, fehlender Wert → null", () => {
    expect(satzVolumen(8, 62.5)).toBe(500);
    expect(satzVolumen(null, 62.5)).toBeNull();
    expect(satzVolumen(8, null)).toBeNull();
  });
  it("Summe nur aus vollständigen Sätzen; keiner vollständig → null (nie 0)", () => {
    expect(summeVolumen([{ wdh: 10, gewichtKg: 50 }, { wdh: 8, gewichtKg: null }, { wdh: 8, gewichtKg: 50 }])).toBe(900);
    expect(summeVolumen([{ wdh: 10, gewichtKg: null }])).toBeNull();
    expect(summeVolumen([])).toBeNull();
  });
});

describe("Formatierung", () => {
  it("kg ohne unnötige Nachkommastellen", () => {
    expect(formatKg(60)).toBe("60");
    expect(formatKg(62.5)).toBe("62.5");
    expect(formatKg(22.68)).toBe("22.7");
    expect(formatKg(null)).toBeNull();
  });
  it("Volumen mit Schweizer Tausendertrennung", () => {
    expect(formatVolumen(12345.4)).toBe(`${(12345).toLocaleString("de-CH")} kg`);
    expect(formatVolumen(null)).toBeNull();
  });
});
