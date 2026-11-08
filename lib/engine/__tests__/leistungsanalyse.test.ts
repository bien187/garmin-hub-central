import { describe, expect, it } from "vitest";
import { analysiereLeistung, erholungszeitAus, trainingsstatusAus, type AnalyseInput } from "../leistungsanalyse";
import { AUSRUESTUNG_KEINE, type Ausgangswerte } from "@/lib/profil-typen";
import jere from "@/config/athletes/jere";

// Fixture: Selbstangaben wie in Jeres Konfiguration (unabhängig vom aktiven Athleten)
const AUSGANGSWERTE_STANDARD: Ausgangswerte = { ...jere.training.ausgangswerte! };

const leer: AnalyseInput = {
  heute: "2026-11-07",
  tageBisEp: 68,
  laeufe: [],
  fuenfKmS: null,
  anzahlEfforts: 0,
  marschSchaetzungS: null,
  gesundheit: [],
  fitness: { ctl: null, ctlVor28: null, atl: null, tsb: null, acwr: null },
  benchmarks: {},
  ausgangswerte: AUSGANGSWERTE_STANDARD,
  ausruestung: AUSRUESTUNG_KEINE,
};

describe("Leistungsanalyse ohne Daten", () => {
  it("erfindet nichts: alles unbekannt, keine Noten, keine Steigerung", () => {
    const a = analysiereLeistung(leer);
    expect(a.ausdauer.bewertung).toBe("unbekannt");
    expect(a.ausdauer.fuenfKmS).toBeNull();
    expect(a.erholung.bewertung).toBe("unbekannt");
    expect(a.belastung.ctl).toBeNull();
    for (const d of a.disziplinen) {
      expect(d.note, d.id).toBeNull();
      expect(d.messwert, d.id).toBeNull();
      expect(d.steigerung, d.id).toBeNull();
    }
  });

  it("Selbstangaben erscheinen als Selbstangabe, nie als Messwert/Note", () => {
    const a = analysiereLeistung(leer);
    const kl = a.disziplinen.find((d) => d.id === "klimmzuege")!;
    expect(kl.messwert).toBeNull();
    expect(kl.einordnung).toContain("Selbstangabe");
    expect(kl.einordnung).toContain("nicht trainierbar");
    expect(kl.trainierbar).toBe(false);
    const ls = a.disziplinen.find((d) => d.id === "liegestuetze")!;
    expect(ls.einordnung).toContain("Selbstangabe 30–40");
  });
});

describe("Leistungsanalyse mit Daten", () => {
  const voll: AnalyseInput = {
    ...leer,
    laeufe: [
      { datum: "2026-10-20", distanzM: 8000, dauerS: 2700, avgHr: 150, vo2max: 55 },
      { datum: "2026-11-01", distanzM: 6000, dauerS: 1800, avgHr: 160, vo2max: 56 },
      { datum: "2026-11-05", distanzM: 10000, dauerS: 3000, avgHr: 148, vo2max: null },
    ],
    fuenfKmS: 19 * 60 + 30,
    anzahlEfforts: 6,
    marschSchaetzungS: 27 * 60,
    gesundheit: Array.from({ length: 10 }, (_, i) => ({
      datum: `2026-11-${String(7 - (i % 7)).padStart(2, "0")}`,
      ruhepuls: 48,
      hrvLetzteNacht: 70,
      hrvStatus: "BALANCED",
      schlafScore: 82,
      schlafDauerS: 8 * 3600,
      stressAvg: 25,
      bodyBatteryMax: 90,
      trainingReadiness: 75,
      raw: { readiness: { recoveryTime: 600 }, trainingStatus: { x: { trainingStatusFeedbackPhrase: "PRODUCTIVE_3" } } },
    })),
    fitness: { ctl: 45, ctlVor28: 40, atl: 50, tsb: -5, acwr: 1.1 },
    benchmarks: {
      liegestuetze: { wert: 28, datum: "2026-11-02" },
      rumpf_seitlich: { wert: 72, datum: "2026-11-02" },
      rumpf_dorsal: { wert: 140, datum: "2026-11-02" },
    },
  };

  it("bewertet Ausdauer, Belastung, Erholung aus Garmin-Werten", () => {
    const a = analysiereLeistung(voll);
    expect(a.ausdauer.bewertung).toBe("gut");
    expect(a.ausdauer.vo2max).toBe(56);
    expect(a.belastung.bewertung).toBe("gut");
    expect(a.belastung.ctlTrend).toBe(5);
    expect(a.erholung.bewertung).toBe("gut");
    expect(a.erholung.trainingsstatus).toBe("produktiv");
    expect(a.erholung.erholungszeitH).toBe(10);
  });

  it("Bedarf folgt den Noten: Rumpf seitlich (72 s = 4.0) hoch, dorsal (140 s = 4.8) gering", () => {
    const a = analysiereLeistung(voll);
    const seit = a.disziplinen.find((d) => d.id === "rumpf_seitlich")!;
    const dors = a.disziplinen.find((d) => d.id === "rumpf_dorsal")!;
    expect(seit.note).toBe(4.0);
    expect(dors.note).toBe(4.8);
    expect(["hoch", "mittel"]).toContain(seit.bedarf);
    expect(dors.bedarf).toBe("mittel");
    expect(a.prioritaeten[0]).toMatch(/Rumpf seitlich|Liegestütze/);
  });

  it("Steigerung bis zur EP ist begrenzt (Reglement-Maximum) und als Richtwert formuliert", () => {
    const a = analysiereLeistung(voll);
    const dors = a.disziplinen.find((d) => d.id === "rumpf_dorsal")!;
    expect(dors.steigerung!.bis).toBeLessThanOrEqual(150);
    const marsch = a.disziplinen.find((d) => d.id === "lastlauf")!;
    expect(marsch.messwert).toBeNull();
    expect(marsch.einordnung).toContain("Schätzung");
    expect(marsch.steigerung!.text).toContain("Schätzung");
  });

  it("Rohfelder werden defensiv gelesen: unbekannte Werte → null", () => {
    expect(trainingsstatusAus({ trainingStatus: { foo: "bar" } })).toBeNull();
    expect(trainingsstatusAus(null)).toBeNull();
    expect(erholungszeitAus({ readiness: { recoveryTime: "viel" } })).toBeNull();
    expect(erholungszeitAus({})).toBeNull();
  });
});
