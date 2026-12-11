import { describe, expect, it } from "vitest";
import { bereinige } from "@/lib/engine/wrapped/jahr";
import { berechneRekorde, bestzeitPlausibel } from "@/lib/engine/wrapped/rekorde";
import { aerobEntwicklung, fitnessEntwicklung, vo2maxEntwicklung } from "@/lib/engine/wrapped/entwicklung";
import { bestimmePersona, zeitraumFaktor } from "@/lib/engine/wrapped/persona";
import { berechneGesundheit } from "@/lib/engine/wrapped/gesundheit";
import { berechneLifetime } from "@/lib/engine/wrapped/lifetime";
import { berechneWrapped } from "@/lib/engine/wrapped";
import type { RohAktivitaet } from "@/lib/engine/wrapped/typen";
import { akt, eingabe, gesundheitsTage, serie } from "./wrapped-hilfen";

const norm = (roh: RohAktivitaet[]) => bereinige(roh).aktivitaeten;
const rekord = (liste: ReturnType<typeof berechneRekorde>, id: string) => liste.find((r) => r.id === id);

describe("Wrapped: Rekorde", () => {
  it("Krafttraining erscheint nie in Distanz-Rekorden", () => {
    const r = berechneRekorde(norm([akt({ typ: "strength_training", start: "2026-03-01T07:00:00Z", distanzM: 50_000, dauerS: 3600 })]), [], {});
    expect(r.filter((x) => x.einheit === "m" || x.einheit === "kmh")).toEqual([]);
    expect(rekord(r, "krafteinheiten")?.wert).toBe(1);
  });

  it("Laufband und Rollentrainer zählen nicht für Distanz- und Tempo-Rekorde", () => {
    const r = berechneRekorde(
      norm([
        akt({ id: 1, typ: "treadmill_running", start: "2026-03-01T07:00:00Z", distanzM: 30_000 }),
        akt({ id: 2, typ: "running", start: "2026-03-02T07:00:00Z", distanzM: 12_000 }),
        akt({ id: 3, typ: "indoor_cycling", start: "2026-03-03T07:00:00Z", distanzM: 200_000, dauerS: 7200 }),
      ]),
      [],
      { 1: { 1000: 200 } }
    );
    expect(rekord(r, "laengsterLauf")).toMatchObject({ wert: 12_000, aktivitaetId: 2 });
    expect(rekord(r, "schnellster1km")).toBeUndefined();
    expect(rekord(r, "laengsteFahrt")).toBeUndefined();
  });

  it("Bestzeiten nur aus plausiblen Teilstücken passender Läufe (ohne Zusatzlast, ohne GPS-Artefakt)", () => {
    expect(bestzeitPlausibel(1000, 149)).toBe(false); // schneller als 2:30/km
    expect(bestzeitPlausibel(1000, 150)).toBe(true);
    const r = berechneRekorde(
      norm([
        akt({ id: 10, start: "2026-04-01T07:00:00Z", distanzM: 10_500 }),
        akt({ id: 11, start: "2026-04-03T07:00:00Z", distanzM: 6_000, name: "Lastlauf 15 kg" }),
        akt({ id: 12, start: "2026-04-05T07:00:00Z", distanzM: 5_200 }),
      ]),
      [],
      {
        10: { 1000: 230, 5000: 1300, 10000: 2700 },
        11: { 1000: 210, 5000: 1200 }, // Zusatzlast: zählt nicht
        12: { 1000: 100, 5000: 1250 }, // 1 km = GPS-Artefakt
      }
    );
    expect(rekord(r, "schnellster1km")).toMatchObject({ wert: 230, aktivitaetId: 10, quelle: "aufzeichnung" });
    expect(rekord(r, "schnellste5km")).toMatchObject({ wert: 1250, aktivitaetId: 12 });
    expect(rekord(r, "schnellste10km")).toMatchObject({ wert: 2700 });
    expect(rekord(r, "schnellsterHalbmarathon")).toBeUndefined();
  });

  it("Velo-Schnitt erst ab 30 km und nur plausibel", () => {
    const r = berechneRekorde(
      norm([
        akt({ id: 1, typ: "road_biking", start: "2026-05-01T07:00:00Z", distanzM: 20_000, dauerS: 1800 }), // 40 km/h, aber zu kurz
        akt({ id: 2, typ: "road_biking", start: "2026-05-02T07:00:00Z", distanzM: 60_000, dauerS: 7200 }), // 30 km/h
      ]),
      [],
      {}
    );
    expect(rekord(r, "schnellsterSchnittFahrt")).toMatchObject({ wert: 30, aktivitaetId: 2 });
    expect(rekord(r, "laengsteFahrt")).toMatchObject({ wert: 60_000 });
  });

  it("„Neuer Bestwert“ nur mit Vergleichsdaten aus früheren Jahren", () => {
    const jahr = norm([akt({ id: 1, start: "2026-06-01T07:00:00Z", distanzM: 21_000 })]);
    expect(rekord(berechneRekorde(jahr, [], {}), "laengsterLauf")?.neuerBestwert).toBeNull();
    const kuerzer = norm([akt({ id: 2, start: "2025-06-01T07:00:00Z", distanzM: 15_000 })]);
    expect(rekord(berechneRekorde(jahr, kuerzer, {}), "laengsterLauf")?.neuerBestwert).toBe(true);
    const laenger = norm([akt({ id: 3, start: "2025-06-01T07:00:00Z", distanzM: 25_000 })]);
    expect(rekord(berechneRekorde(jahr, laenger, {}), "laengsterLauf")?.neuerBestwert).toBe(false);
  });

  it("keine doppelten Rekorde: Höhenrekord derselben Fahrt erscheint nur einmal", () => {
    const r = berechneRekorde(norm([akt({ id: 1, typ: "road_biking", start: "2026-05-02T07:00:00Z", distanzM: 90_000, hmAuf: 1800, dauerS: 14_400 })]), [], {});
    expect(r.filter((x) => x.aktivitaetId === 1 && x.einheit === "hm")).toHaveLength(1);
  });

  it("ohne gültige Distanz entsteht kein Distanzrekord", () => {
    const r = berechneRekorde(norm([akt({ start: "2026-05-02T07:00:00Z", distanzM: null })]), [], {});
    expect(rekord(r, "laengsterLauf")).toBeUndefined();
    expect(rekord(r, "laengsteAktivitaet")).toBeDefined();
  });
});

describe("Wrapped: Entwicklung (bestehende Engines)", () => {
  it("VO₂max braucht mindestens 8 Wochen Abstand", () => {
    const kurz = norm([akt({ start: "2026-03-01T07:00:00Z", vo2max: 50 }), akt({ start: "2026-03-20T07:00:00Z", vo2max: 52 })]);
    expect(vo2maxEntwicklung(kurz)).toBeNull();
    const lang = norm([akt({ start: "2026-02-01T07:00:00Z", vo2max: 50 }), akt({ start: "2026-09-20T07:00:00Z", vo2max: 53 })]);
    expect(vo2maxEntwicklung(lang)).toMatchObject({ sport: "lauf", start: 50, ende: 53, delta: 3 });
  });

  it("Aerobic Performance aus dem rollierenden Trend: schnellere Pace = Verbesserung", () => {
    const punkte = [
      ...Array.from({ length: 6 }, (_, i) => ({ id: i, datum: `2026-02-${String(i * 3 + 2).padStart(2, "0")}`, paceSKm: 360, art: "gemessen" as const, hf: 145, q: 1, hoehe: true })),
      ...Array.from({ length: 6 }, (_, i) => ({ id: 100 + i, datum: `2026-10-${String(i * 3 + 2).padStart(2, "0")}`, paceSKm: 340, art: "gemessen" as const, hf: 145, q: 1, hoehe: true })),
    ];
    const e = aerobEntwicklung({ refHr: 145, punkte }, 2026, "2026-10-31")!;
    expect(e.startPaceSKm).toBe(360);
    expect(e.endePaceSKm).toBe(340);
    expect(e.verbesserungSKm).toBe(20);
    expect(e.prozent).toBeGreaterThan(5);
    expect(aerobEntwicklung(null, 2026, "2026-10-31")).toBeNull();
  });

  it("Fitness nur mit genug Tagen, ACWR-Sweet-Spot über die bestehende Einstufung", () => {
    const tage = Array.from({ length: 100 }, (_, i) => {
      const d = new Date(Date.UTC(2026, 0, 1 + i));
      return { datum: d.toISOString().slice(0, 10), ctl: 10 + i * 0.3, acwr: i % 2 ? 1.0 : 1.6 };
    });
    const f = fitnessEntwicklung(tage, 2026, "2026-12-11")!;
    expect(f.ctlStart).toBe(10);
    expect(f.ctlMax).toBeCloseTo(39.7);
    expect(f.tageSweetSpot).toBe(50);
    expect(fitnessEntwicklung(tage.slice(0, 20), 2026, "2026-12-11")).toBeNull();
  });
});

describe("Wrapped: Persona", () => {
  const basis = (roh: RohAktivitaet[], heute = "2026-12-11") => berechneWrapped(eingabe({ aktivitaeten: roh, heute }))!.daten;

  it("zu wenige Daten → keine Persona", () => {
    expect(basis(serie("2026-02-01", 10)).persona).toBeNull();
  });

  it("viele Höhenmeter → Mountain Goat, mit nachvollziehbarer Begründung", () => {
    const d = basis(serie("2026-01-05", 340, { typ: "hiking", hmAuf: 900, dauerS: 3600, distanzM: 6000 }, 17));
    expect(d.persona?.id).toBe("mountain_goat");
    expect(d.persona?.begruendung[0]).toMatch(/Höhenmeter/);
  });

  it("jede Woche Training → Consistency King", () => {
    const d = basis(serie("2026-01-05", 336, { typ: "yoga", distanzM: null, hmAuf: null, dauerS: 2400 }, 7));
    expect(d.persona?.id).toBe("consistency_king");
  });

  it("deterministisch und mit Kandidaten-Liste", () => {
    const roh = serie("2026-01-05", 336, { typ: "running", dauerS: 3000, hmAuf: 20 }, 3);
    const a = basis(roh).persona;
    const b = basis([...roh].reverse()).persona;
    expect(a).toEqual(b);
    expect(a?.kandidaten.length).toBe(8);
  });

  it("Mengen-Schwellen werden auf den Zeitraum ab der ersten Aktivität skaliert", () => {
    const akts = norm(serie("2026-09-01", 30));
    expect(zeitraumFaktor(akts, 2026, "2026-12-11")).toBeCloseTo(102 / 365, 2);
    expect(zeitraumFaktor(norm(serie("2026-12-01", 3)), 2026, "2026-12-11")).toBe(0.25);
  });

  it("bestimmePersona prüft die Mindestdaten selbst", () => {
    const d = basis(serie("2026-01-05", 336, { typ: "running" }, 7));
    expect(bestimmePersona({ jahr: 2026, heute: "2026-12-11", akts: [], zahlen: { ...d.zahlen, aktivitaeten: 3 }, sportarten: d.sportarten, konstanz: d.konstanz, entwicklung: d.entwicklung })).toBeNull();
  });
});

describe("Wrapped: Gesundheit (privat)", () => {
  it("unter 14 Tagen mit Werten bleibt jede Kennzahl null", () => {
    const g = berechneGesundheit(gesundheitsTage("2026-03-01", 10, () => ({ ruhepuls: 50, hrv: 60, schlafDauerS: 25_000, schlafScore: 80 })), [], [], 2026, "2026-12-11");
    expect(g.ruhepuls).toBeNull();
    expect(g.hrv).toBeNull();
    expect(g.schlaf).toBeNull();
  });

  it("Mittelwerte, Entwicklung und Bestwerte aus echten Werten; Nächte aus sleep_nights haben Vorrang", () => {
    const tage = gesundheitsTage("2026-01-01", 120, (i) => ({ ruhepuls: i < 60 ? 52 : 48, hrv: 70, stress: 30, bodyBatteryMax: i % 10 === 0 ? 100 : 80, readiness: 80, schritte: 10_000 + i, schlafDauerS: 25_200, schlafScore: 70 }));
    const naechte = [{ datum: "2026-02-01", dauerS: 30_000, score: 95 }];
    const g = berechneGesundheit(tage, naechte, [], 2026, "2026-12-11");
    expect(g.ruhepuls).toMatchObject({ anfang: 52, ende: 48, tiefster: { wert: 48 } });
    expect(g.schlaf?.besteNacht).toEqual({ datum: "2026-02-01", score: 95 });
    expect(g.bodyBattery?.tageVoll).toBe(12);
    expect(g.readiness?.tageHoch).toBe(120);
    expect(g.schritte?.besterTag.wert).toBe(10_119);
  });

  it("andere Jahre fliessen nicht ein", () => {
    const g = berechneGesundheit(gesundheitsTage("2025-09-01", 60, () => ({ ruhepuls: 50 })), [], [], 2026, "2026-12-11");
    expect(g.ruhepuls).toBeNull();
  });

  it("Zusammenhang nur bei ≥ 15 Wochen und |r| ≥ 0.3", () => {
    // Wochen mit mehr Training → höherer Sleep Score
    const akts = norm(Array.from({ length: 20 }, (_, w) => akt({ start: new Date(Date.UTC(2026, 0, 5 + w * 7, 7)).toISOString(), dauerS: 1800 * (1 + (w % 4)) })));
    const tage = gesundheitsTage("2026-01-05", 140, (i) => ({ schlafScore: 60 + 5 * (Math.floor(i / 7) % 4), schlafDauerS: 25_000 }));
    const g = berechneGesundheit(tage, [], akts, 2026, "2026-12-11");
    expect(g.zusammenhang?.metrik).toBe("schlafScore");
    expect(g.zusammenhang!.r).toBeGreaterThan(0.3);
    const wenig = berechneGesundheit(tage.slice(0, 70), [], akts, 2026, "2026-12-11");
    expect(wenig.zusammenhang).toBeNull();
  });
});

describe("Wrapped: Lifetime", () => {
  it("Meilensteine mit dem Datum der Aktivität, die die Schwelle überschreitet", () => {
    const l = berechneLifetime(norm(serie("2025-01-01", 30, { distanzM: 10_000, dauerS: 7200 })))!;
    expect(l.meilensteine[0]).toEqual({ label: "100 km", datum: "2025-01-10" });
    expect(l.meilensteine.find((m) => m.label === "50 Stunden")?.datum).toBe("2025-01-25");
    expect(l.ersteAktivitaet).toEqual({ datum: "2025-01-01", sport: "lauf" });
  });
});
