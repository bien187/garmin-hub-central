// Joëls Original-Tests (garmin-hub-joel 2b0cf79) gegen das übernommene RS-Trainingssystem
import { describe, expect, it } from "vitest";
import { MIN_MESSTAGE_TREND, tagesmittel, werteGewichtAus } from "../rs/gewicht";
import { DEFIZIT_KCAL, ERFASSUNGS_TAGE, MIN_TAGE_AUSGANGSWERT, ernaehrungStatus } from "../rs/ernaehrung";
import { empfehle, garminAmpel, garminSignale, GesundheitHeute, istStossbelastend, median } from "../rs/empfehlung";
import { Vertraeglichkeit } from "../rs/vertraeglichkeit";
import { BESTEHEND_MONTAG, alsKraftUebung } from "../rs/uebungen";
import { addTage } from "@/lib/format";

const ZONEN = { z1: { von: 128, bis: 141 }, z2: { von: 141, bis: 155 }, z3: { von: 155, bis: 168 } };

/* ------------------------------------------------------------------ */
describe("Gewicht", () => {
  const basis = { startKg: 106, zielKg: 99.9, zielDatum: "2027-02-15" };

  it("mittelt mehrere Messungen am selben Tag", () => {
    const t = tagesmittel([
      { datum: "2026-11-12", wert: 106.4 },
      { datum: "2026-11-12", wert: 105.6 },
      { datum: "2026-11-11", wert: 106 },
    ]);
    expect(t).toEqual([
      { datum: "2026-11-11", wert: 106 },
      { datum: "2026-11-12", wert: 106 },
    ]);
  });

  it("liefert ohne Messung leere Werte und einen Hinweis statt erfundener Zahlen", () => {
    const a = werteGewichtAus({ ...basis, messungen: [], heute: "2026-11-12" });
    expect(a.aktuell).toBeNull();
    expect(a.schnitt7).toBeNull();
    expect(a.fortschritt).toBeNull();
    expect(a.seitStartKg).toBeNull();
    expect(a.verlauf).toEqual([]);
    expect(a.hinweise[0]).toMatch(/Noch keine Messung/);
  });

  it("berechnet 7-Tage-Schnitt, Veränderung seit Start und Zielfortschritt", () => {
    const messungen = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ datum: addTage("2026-12-01", i), wert: 104 - i * 0.1 }));
    const a = werteGewichtAus({ ...basis, messungen, heute: "2026-12-07" });
    expect(a.messtage7).toBe(7);
    expect(a.schnitt7).toBeCloseTo(103.7, 1);
    expect(a.seitStartKg).toBeCloseTo(-2.3, 1);
    expect(a.restKg).toBeCloseTo(3.8, 1);
    expect(a.fortschritt).toBeCloseTo(2.3 / 6.1, 2);
    expect(a.noetigProWocheKg).toBeCloseTo(3.8 / 10, 1);
  });

  it("weist einen Wochentrend nur bei genug Messtagen in beiden Wochen aus", () => {
    const zweiTage = [
      { datum: "2026-12-01", wert: 105 },
      { datum: "2026-12-09", wert: 103 },
    ];
    const a = werteGewichtAus({ ...basis, messungen: zweiTage, heute: "2026-12-09" });
    expect(a.wochenTrendKg).toBeNull();
    expect(a.trend).toBeNull();
    expect(a.hinweise.join(" ")).toContain(`${MIN_MESSTAGE_TREND} Messtage`);

    const beide = [
      ...[0, 2, 4].map((i) => ({ datum: addTage("2026-12-01", i), wert: 105 })),
      ...[0, 2, 4].map((i) => ({ datum: addTage("2026-12-08", i), wert: 104.5 })),
    ];
    const b = werteGewichtAus({ ...basis, messungen: beide, heute: "2026-12-13" });
    expect(b.wochenTrendKg).toBeCloseTo(-0.5, 2);
    expect(b.trend).toBe("im_ziel");
  });

  it("stuft eine einzelne Ausreisser-Messung als Schwankung ein, nicht als Trend", () => {
    const messungen = [
      ...[0, 1, 2, 3, 4, 5].map((i) => ({ datum: addTage("2026-12-01", i), wert: 104 })),
      { datum: "2026-12-07", wert: 105.8 },
    ];
    const a = werteGewichtAus({ ...basis, messungen, heute: "2026-12-07" });
    expect(a.aktuell?.wert).toBe(105.8);
    // Der Bezugswert für den Fortschritt ist der Schnitt, nicht der Ausreisser
    expect(a.bezugKg).toBeCloseTo(104.3, 1);
    expect(a.hinweise.join(" ")).toMatch(/kein Grund, die Ernährung anzupassen/);
  });

  it("warnt bei zu schneller Abnahme und meldet das erreichte Ziel", () => {
    const schnell = [
      ...[0, 2, 4].map((i) => ({ datum: addTage("2026-12-01", i), wert: 105 })),
      ...[0, 2, 4].map((i) => ({ datum: addTage("2026-12-08", i), wert: 103.5 })),
    ];
    const a = werteGewichtAus({ ...basis, messungen: schnell, heute: "2026-12-13" });
    expect(a.trend).toBe("zu_schnell");
    expect(a.hinweise.join(" ")).toMatch(/Defizit verkleinern/);

    const amZiel = werteGewichtAus({ ...basis, messungen: [{ datum: "2027-02-01", wert: 99.4 }], heute: "2027-02-01" });
    expect(amZiel.restKg).toBe(0);
    expect(amZiel.fortschritt).toBe(1);
    expect(amZiel.noetigProWocheKg).toBeNull();
  });

  it("ignoriert Messungen in der Zukunft", () => {
    const a = werteGewichtAus({
      ...basis,
      messungen: [
        { datum: "2026-11-12", wert: 106 },
        { datum: "2026-11-20", wert: 90 },
      ],
      heute: "2026-11-12",
    });
    expect(a.aktuell).toEqual({ datum: "2026-11-12", wert: 106 });
    expect(a.verlauf).toHaveLength(1);
  });
});

/* ------------------------------------------------------------------ */
describe("Ernährung", () => {
  const start = "2026-11-11";

  it("erfasst in den ersten drei Wochen nur und schlägt kein Defizit vor", () => {
    const s = ernaehrungStatus({ heute: "2026-11-20", trainingsStart: start, tage: [], gewichtTrend: null });
    expect(s.modus).toBe("erfassen");
    expect(s.erfassenBis).toBe(addTage(start, ERFASSUNGS_TAGE - 1));
    expect(s.resttageErfassen).toBe(12);
    expect(s.kcalZiel).toBeNull();
    expect(s.proteinZiel).toEqual({ von: 150, bis: 180 });
  });

  it("leitet das Defizit aus dem erfassten Schnitt ab — 300 bis 500 kcal darunter", () => {
    const tage = Array.from({ length: 14 }, (_, i) => ({ datum: addTage(start, i), kcal: 3000, proteinG: 160 }));
    const s = ernaehrungStatus({ heute: "2026-12-05", trainingsStart: start, tage, gewichtTrend: "im_ziel" });
    expect(s.modus).toBe("defizit");
    expect(s.kcalAusgang).toBe(3000);
    expect(s.kcalZiel).toEqual({ von: 3000 - DEFIZIT_KCAL.bis, bis: 3000 - DEFIZIT_KCAL.von });
  });

  it("schätzt keinen Kalorienwert, wenn zu wenig erfasst wurde", () => {
    const tage = Array.from({ length: MIN_TAGE_AUSGANGSWERT - 1 }, (_, i) => ({ datum: addTage(start, i), kcal: 2800 }));
    const s = ernaehrungStatus({ heute: "2026-12-05", trainingsStart: start, tage, gewichtTrend: null });
    expect(s.kcalAusgang).toBeNull();
    expect(s.kcalZiel).toBeNull();
    expect(s.hinweise.join(" ")).toMatch(/kein Wert geschätzt/);
  });

  it("reagiert nie auf Einzelwerte, sondern nennt den Wochenschnitt", () => {
    for (const trend of ["zu_schnell", "im_ziel", "langsam", "stabil", "zunahme", null] as const) {
      const s = ernaehrungStatus({ heute: "2026-12-10", trainingsStart: start, tage: [], gewichtTrend: trend });
      expect(s.hinweise.at(-1)).toMatch(/Wochenschnitt/);
    }
  });

  it("weist auf zu wenig Protein im 7-Tage-Schnitt hin", () => {
    const tage = [0, 1, 2].map((i) => ({ datum: addTage("2026-12-08", i), kcal: 2600, proteinG: 110 }));
    const s = ernaehrungStatus({ heute: "2026-12-10", trainingsStart: start, tage, gewichtTrend: null });
    expect(s.proteinSchnitt7).toBe(110);
    expect(s.hinweise.join(" ")).toMatch(/Protein im 7-Tage-Schnitt bei 110 g/);
  });
});

/* ------------------------------------------------------------------ */
describe("Tagesempfehlung", () => {
  const gruen: Vertraeglichkeit = {
    stufe: "gruen",
    steigernErlaubt: true,
    laufenErlaubt: true,
    medizinischAbklaeren: false,
    hinweise: [],
    maxIntensitaet7: 0,
  };
  const gut: GesundheitHeute = {
    trainingReadiness: 78,
    bodyBatteryMax: 85,
    hrvStatus: "BALANCED",
    schlafScore: 82,
    ruhepuls: 55,
    ruhepulsBasis: 55,
  };
  const schlecht: GesundheitHeute = {
    trainingReadiness: 22,
    bodyBatteryMax: 38,
    hrvStatus: "LOW",
    schlafScore: 48,
    ruhepuls: 64,
    ruhepulsBasis: 55,
  };
  const lauf = { datum: "2026-11-14", typ: "run_walk", titel: "Run-Walk 30 Min", dauerMin: 30 };
  const oberkoerper = {
    datum: "2026-11-16",
    typ: "kraft_gym",
    titel: "Brust & Bizeps (bestehend)",
    dauerMin: 60,
    fest: true,
    struktur: { name: "Brust & Bizeps", sport: "kraft" as const, uebungen: BESTEHEND_MONTAG.map((id) => alsKraftUebung(id)) },
  };
  const eingabe = { last: { acwr: 1.0, tsb: 2 }, beinRestbelastung: null, zonen: ZONEN };

  it("lässt die Einheit bei guten Werten wie geplant", () => {
    const e = empfehle({ ...eingabe, einheit: lauf, gesundheit: gut, vertraeglichkeit: gruen });
    expect(e.art).toBe("wie_geplant");
    expect(e.ersatz).toBeNull();
    expect(e.garminStufe).toBe("gruen");
  });

  it("gibt Beschwerden Vorrang vor guten Garmin-Werten", () => {
    const rot: Vertraeglichkeit = { ...gruen, stufe: "rot", laufenErlaubt: false, steigernErlaubt: false, maxIntensitaet7: 6 };
    const e = empfehle({ ...eingabe, einheit: lauf, gesundheit: gut, vertraeglichkeit: rot });
    expect(e.art).toBe("alternativ");
    expect(e.ausschlag).toBe("beschwerden");
    expect(e.ersatz?.typ).toBe("alternativ");
    expect(e.gruende.join(" ")).toMatch(/Beschwerden zählen trotzdem mehr/);
  });

  it("schlägt bei Warnzeichen keine Laufbelastung vor und verweist auf Abklärung", () => {
    const warn: Vertraeglichkeit = { ...gruen, stufe: "rot", laufenErlaubt: false, steigernErlaubt: false, medizinischAbklaeren: true };
    for (const typ of ["run_walk", "lauf_z2", "wandern"]) {
      const e = empfehle({ ...eingabe, einheit: { ...lauf, typ }, gesundheit: gut, vertraeglichkeit: warn });
      expect(e.art).toBe("alternativ");
      expect(e.medizinischAbklaeren).toBe(true);
      expect(istStossbelastend(e.ersatz!.typ)).toBe(false);
    }
  });

  it("reduziert bei leichten Beschwerden nur die Lauf- und Geheinheiten", () => {
    const gelb: Vertraeglichkeit = { ...gruen, stufe: "gelb", steigernErlaubt: false };
    expect(empfehle({ ...eingabe, einheit: lauf, gesundheit: gut, vertraeglichkeit: gelb }).art).toBe("reduziert");
    expect(empfehle({ ...eingabe, einheit: oberkoerper, gesundheit: gut, vertraeglichkeit: gelb }).art).toBe("wie_geplant");
  });

  it("schlägt bei mehreren roten Garmin-Werten Regeneration vor", () => {
    const e = empfehle({ ...eingabe, einheit: lauf, gesundheit: schlecht, vertraeglichkeit: gruen });
    expect(e.garminStufe).toBe("rot");
    expect(e.art).toBe("ruhe");
    expect(e.ausschlag).toBe("garmin");
    expect(e.ersatz?.typ).toBe("ruhe");
  });

  it("baut das bestehende Oberkörpertraining nie um", () => {
    const mittel: GesundheitHeute = { ...gut, schlafScore: 60, trainingReadiness: 50 };
    const e = empfehle({ ...eingabe, einheit: oberkoerper, gesundheit: mittel, vertraeglichkeit: gruen });
    expect(e.art).toBe("reduziert");
    expect(e.ersatz?.fest).toBe(true);
    // gleiche Übungen, gleiche Reihenfolge
    expect(e.ersatz?.struktur?.uebungen?.map((u) => u.uebungId)).toEqual(BESTEHEND_MONTAG);
    expect(e.gruende.join(" ")).toMatch(/Übungen bleiben dieselben/);
  });

  it("lässt Mobility auch bei schlechten Werten stehen", () => {
    const mob = { datum: "2026-11-17", typ: "mobility", titel: "Mobility Fuss", dauerMin: 12 };
    const e = empfehle({ ...eingabe, einheit: mob, gesundheit: schlecht, vertraeglichkeit: gruen });
    expect(e.art).toBe("wie_geplant");
  });

  it("funktioniert ohne Garmin-Daten und sagt das offen", () => {
    const e = empfehle({ einheit: lauf, gesundheit: null, last: { acwr: null, tsb: null }, vertraeglichkeit: gruen, beinRestbelastung: null, zonen: ZONEN });
    expect(e.art).toBe("wie_geplant");
    expect(e.garminStufe).toBeNull();
    expect(e.signale).toEqual([]);
    expect(e.gruende.join(" ")).toMatch(/Keine aktuellen Garmin-Werte/);
  });

  it("berücksichtigt vorbelastete Beine beim Beinmodul", () => {
    const beine = { datum: "2026-11-16", typ: "beine", titel: "Beinmodul", dauerMin: 25 };
    const e = empfehle({ ...eingabe, einheit: beine, gesundheit: gut, vertraeglichkeit: gruen, beinRestbelastung: 82 });
    expect(e.art).toBe("reduziert");
    expect(e.gruende.join(" ")).toMatch(/82 %/);
  });

  it("bewertet erhöhten Ruhepuls und hohes Belastungsverhältnis", () => {
    const s = garminSignale({ ...gut, ruhepuls: 63 }, { acwr: 1.6, tsb: -5 });
    expect(s.find((x) => x.id === "ruhepuls")?.stufe).toBe("rot");
    expect(s.find((x) => x.id === "acwr")?.stufe).toBe("rot");
    expect(garminAmpel(s)).toBe("rot");
    expect(garminAmpel([])).toBeNull();
  });

  it("median verlangt eine Mindestanzahl Werte", () => {
    expect(median([50, 54, 52])).toBe(52);
    expect(median([50, 54], 4)).toBeNull();
    expect(median([50, 52, 54, 56], 4)).toBe(53);
  });
});
