import { describe, expect, it } from "vitest";
import { gesundheitsTrends, laufBestwerte, radBestwerte, sportartVon, summen, vo2maxVerlauf, wochenUmfang, type DatenAktivitaet } from "../daten";

const HEUTE = "2026-11-08"; // Sonntag
const akt = (id: number, typ: string, datum: string, min: number, km: number | null, hm: number | null = null, extra: Partial<DatenAktivitaet> = {}): DatenAktivitaet => ({
  id, typ, name: null, startZeit: `${datum}T08:00:00Z`, dauerS: min * 60, distanzM: km == null ? null : km * 1000, hmAuf: hm, vo2max: null, ...extra,
});
const acts = [
  akt(1, "road_biking", "2026-11-03", 120, 60, 800, { raw: { normPower: 231, avgPower: 205 }, vo2max: 56 }),
  akt(2, "road_biking", "2026-11-07", 90, 45, 300, { raw: { normPower: "x" } }),
  akt(3, "running", "2026-11-05", 50, 10, 80, { vo2max: 54 }),
  akt(4, "strength_training", "2026-11-06", 40, null),
  akt(5, "hiking", "2026-10-01", 180, 12, 900),
  akt(6, "running", "2026-08-01", 30, 6),
];

describe("Datenseite", () => {
  it("ordnet Sportarten zu", () => {
    expect(["road_biking", "running", "strength_training", "hiit", "hiking"].map(sportartVon)).toEqual(["rad", "lauf", "kraft", "kraft", "sonstiges"]);
  });

  it("Umfang pro Woche in Stunden je Sportart, letzte Woche = laufende", () => {
    const u = wochenUmfang(acts, HEUTE, 12);
    expect(u).toHaveLength(12);
    expect(u.at(-1)).toEqual({ woche: "2026-11-02", rad: 3.5, lauf: 0.8, kraft: 0.7, sonstiges: 0 });
    expect(u.some((w) => w.sonstiges === 3)).toBe(true);
  });

  it("Summen je Zeitraum", () => {
    const s30 = summen(acts, HEUTE, 30);
    expect(s30.rad).toEqual({ anzahl: 2, stunden: 3.5, km: 105, hm: 1100 });
    expect(s30.sonstiges.anzahl).toBe(0);
    expect(summen(acts, HEUTE, 365).lauf.anzahl).toBe(2);
  });

  it("Rad-Bestwerte inkl. Leistung nur aus gültigen Zahlen", () => {
    const b = radBestwerte(acts);
    expect(b.find((x) => x.label === "Längste Fahrt")).toMatchObject({ wert: "60 km", aktivitaetId: 1 });
    expect(b.find((x) => x.label === "Höchste NP")?.wert).toBe("231 W");
    expect(b.find((x) => x.label.startsWith("Schnellster"))?.wert).toBe("30 km/h");
  });

  it("Lauf-Bestwerte: Pace nur ab Mindestdistanz", () => {
    const b = laufBestwerte(acts);
    expect(b.find((x) => x.label === "Schnellster Schnitt (≥ 5 km)")?.wert).toBe("5:00/km");
    expect(b.find((x) => x.label === "Schnellster Schnitt (≥ 10 km)")?.wert).toBe("5:00/km");
  });

  it("VO2max je Woche und Sportart, Lücken bleiben leer", () => {
    const v = vo2maxVerlauf(acts, HEUTE, 4);
    expect(v.at(-1)).toEqual({ woche: "2026-11-02", lauf: 54, rad: 56 });
    expect(v[0]).toEqual({ woche: "2026-10-12", lauf: null, rad: null });
  });

  it("Gesundheitstrends: fehlende Tage null, Mittel nur aus vorhandenen Werten", () => {
    const t = gesundheitsTrends([{ datum: "2026-11-08", ruhepuls: 48, hrvLetzteNacht: null, schlafScore: 80, bodyBatteryMax: null, stressAvg: null, schritte: 9000 }], HEUTE, 28);
    const rp = t.find((x) => x.metrik === "ruhepuls")!;
    expect(rp.punkte).toHaveLength(28);
    expect(rp.letzter).toBe(48);
    expect(rp.mittel7).toBe(48);
    expect(rp.mittelVorher).toBeNull();
    expect(t.find((x) => x.metrik === "hrvLetzteNacht")!.letzter).toBeNull();
  });
});
