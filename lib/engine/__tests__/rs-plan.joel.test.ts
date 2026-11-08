import { describe, expect, it } from "vitest";
// Joëls Original-Tests (garmin-hub-joel, ac8d3c5) gegen den unveränderten RS-Generator
import {
  generiereRsWochenplan as generiereWochenplan,
  phasenVorgabe,
  type RsPlanInput as PlanInput,
  verteileTage,
} from "../generatoren/rs-gym";

const basis: PlanInput = {
  wochenstart: "2026-08-10", // Montag
  restwochen: 27,
  wochenIndex: 0,
  vorwocheLaufMin: 70,
  tsb: 0,
  acwr: 1.0,
  muscleState: {},
  readiness: 70,
  paces: null,
  zonen: {
    z2: { von: 141, bis: 155 },
    z4: { von: 168, bis: 182 },
    z5: { von: 182, bis: 195 },
  },
  gymTage: [0, 3],
  coreTag: 2,
  wochenBudgetMin: 330,
};

/** Wochentag-Index (0 = Mo) eines ISO-Datums relativ zum Wochenstart */
const tagIndex = (datum: string) =>
  Math.round(
    (new Date(datum + "T12:00:00").getTime() -
      new Date(basis.wochenstart + "T12:00:00").getTime()) /
      86_400_000
  );

describe("phasenVorgabe", () => {
  it("teilt die Zeit bis zur Einrückung in vier Phasen", () => {
    expect(phasenVorgabe(27).nr).toBe(1);
    expect(phasenVorgabe(20).nr).toBe(1);
    expect(phasenVorgabe(19).nr).toBe(2);
    expect(phasenVorgabe(10).nr).toBe(2);
    expect(phasenVorgabe(9).nr).toBe(3);
    expect(phasenVorgabe(3).nr).toBe(3);
    expect(phasenVorgabe(2).nr).toBe(4);
    expect(phasenVorgabe(0).nr).toBe(4);
  });

  it("nur die Basisphase arbeitet mit Gehpausen", () => {
    expect(phasenVorgabe(27).runWalk).toBe(true);
    expect(phasenVorgabe(15).runWalk).toBe(false);
  });

  it("Märsche gibt es erst in der militärspezifischen Phase", () => {
    expect(phasenVorgabe(27).marsch).toBe(false);
    expect(phasenVorgabe(15).marsch).toBe(false);
    expect(phasenVorgabe(8).marsch).toBe(true);
  });

  it("die Schlussphase fährt den Umfang zurück", () => {
    expect(phasenVorgabe(2).langMin).toBeLessThan(phasenVorgabe(8).langMin);
  });
});

describe("verteileTage", () => {
  it("Standard Mo/Do Gym + Mi Rumpf: lange Einheit aufs Wochenende", () => {
    const v = verteileTage([0, 3], 2);
    expect(v.langerTag).toBe(5); // Samstag
    expect([1, 4]).toContain(v.dauerlaufTag);
    expect(v.ruheTage).not.toContain(v.langerTag);
  });

  it("legt keine Laufeinheit auf einen Kraft-Tag", () => {
    const v = verteileTage([1, 4], 6);
    for (const belegt of [1, 4, 6]) {
      expect(v.langerTag).not.toBe(belegt);
      expect(v.dauerlaufTag).not.toBe(belegt);
    }
  });

  it("hält die beiden Läufe auseinander", () => {
    const v = verteileTage([0, 3], 2);
    const abstand = Math.abs(v.langerTag - v.dauerlaufTag);
    expect(Math.min(abstand, 7 - abstand)).toBeGreaterThanOrEqual(2);
  });

  it("kommt auch mit drei Gym-Tagen klar", () => {
    const v = verteileTage([0, 2, 4], 6);
    expect(v.langerTag).not.toBe(v.dauerlaufTag);
    expect([1, 3, 5]).toContain(v.langerTag);
  });
});

describe("generiereWochenplan", () => {
  it("Grundgerüst: zwei Gym-Tage, ein Rumpf-Tag, zwei Laufeinheiten", () => {
    const plan = generiereWochenplan(basis);
    const typen = plan.einheiten.map((e) => e.typ);
    expect(typen.filter((t) => t === "kraft_gym")).toHaveLength(2);
    expect(typen.filter((t) => t === "kraft_core")).toHaveLength(1);
    expect(typen.filter((t) => t === "run_walk")).toHaveLength(2);
  });

  it("legt Kraft auf die konfigurierten Tage", () => {
    const plan = generiereWochenplan({ ...basis, gymTage: [1, 4], coreTag: 6 });
    const gym = plan.einheiten.filter((e) => e.typ === "kraft_gym");
    expect(gym.map((e) => tagIndex(e.datum)).sort()).toEqual([1, 4]);
    const core = plan.einheiten.find((e) => e.typ === "kraft_core");
    expect(tagIndex(core!.datum)).toBe(6);
  });

  it("Phase 1 nutzt Run-Walk, Phase 2 durchgehende Läufe", () => {
    const p1 = generiereWochenplan(basis);
    expect(p1.einheiten.some((e) => e.typ === "run_walk")).toBe(true);
    const p2 = generiereWochenplan({ ...basis, restwochen: 15, vorwocheLaufMin: 120 });
    expect(p2.einheiten.some((e) => e.typ === "run_walk")).toBe(false);
    expect(p2.einheiten.some((e) => e.typ === "langer_lauf")).toBe(true);
  });

  it("steigert den Umfang um höchstens 10 % gegenüber der Vorwoche", () => {
    const plan = generiereWochenplan({ ...basis, vorwocheLaufMin: 60 });
    const laufMin = plan.einheiten
      .filter((e) => ["run_walk", "lauf_z2", "langer_lauf"].includes(e.typ))
      .reduce((s, e) => s + e.dauerMin, 0);
    expect(laufMin).toBeLessThanOrEqual(Math.round(60 * 1.1) + 5);
  });

  it("fällt nach einer Ausfallwoche nicht ins Bodenlose", () => {
    const plan = generiereWochenplan({ ...basis, vorwocheLaufMin: 0 });
    const laufMin = plan.einheiten
      .filter((e) => ["run_walk", "lauf_z2", "langer_lauf"].includes(e.typ))
      .reduce((s, e) => s + e.dauerMin, 0);
    expect(laufMin).toBeGreaterThan(30);
  });

  it("jede 4. Woche ist Entlastung", () => {
    const plan = generiereWochenplan({ ...basis, wochenIndex: 3 });
    expect(plan.hinweise.some((h) => h.includes("Entlastungswoche"))).toBe(true);
  });

  it("hoher ACWR deckelt den Umfang und wird erklärt", () => {
    const plan = generiereWochenplan({ ...basis, acwr: 1.45, vorwocheLaufMin: 100 });
    expect(plan.hinweise.some((h) => h.includes("ACWR"))).toBe(true);
  });

  it("TSB unter −20 streicht den mittleren Lauf", () => {
    const plan = generiereWochenplan({ ...basis, tsb: -25 });
    const laeufe = plan.einheiten.filter((e) =>
      ["run_walk", "lauf_z2", "langer_lauf"].includes(e.typ)
    );
    expect(laeufe).toHaveLength(1);
    expect(plan.einheiten.some((e) => e.typ === "ruhe")).toBe(true);
  });

  it("müde Beine machen die lange Einheit gelenkschonend", () => {
    const plan = generiereWochenplan({
      ...basis,
      muscleState: { quadrizeps: 72 },
    });
    expect(plan.einheiten.some((e) => e.typ === "alternativ")).toBe(true);
    expect(plan.einheiten.some((e) => e.typ === "langer_lauf")).toBe(false);
    expect(plan.hinweise.some((h) => h.includes("gelenkschonend"))).toBe(true);
  });

  it("Phase 3 plant Rucksackmärsche mit steigender Last", () => {
    const frueh = generiereWochenplan({ ...basis, restwochen: 8, vorwocheLaufMin: 140 });
    const marsch = frueh.einheiten.find((e) => e.typ === "marsch");
    expect(marsch).toBeDefined();
    expect(marsch!.titel).toMatch(/\d+ kg/);
    const spaet = generiereWochenplan({ ...basis, restwochen: 4, vorwocheLaufMin: 140 });
    const kg = (t: string) => Number(t.match(/(\d+) kg/)![1]);
    expect(kg(spaet.einheiten.find((e) => e.typ === "marsch")!.titel)).toBeGreaterThanOrEqual(
      kg(marsch!.titel)
    );
  });

  it("Rumpf-Ziele steigen, je näher die Einrückung rückt", () => {
    const frueh = generiereWochenplan(basis);
    const spaet = generiereWochenplan({ ...basis, restwochen: 5 });
    const plankZiel = (p: typeof frueh) =>
      p.einheiten.find((e) => e.typ === "kraft_core")!.beschreibung.match(/(\d+) s/)![1];
    expect(Number(plankZiel(spaet))).toBeGreaterThan(Number(plankZiel(frueh)));
  });

  it("warnt, wenn der Plan das Zeitbudget sprengt", () => {
    const plan = generiereWochenplan({ ...basis, wochenBudgetMin: 120 });
    expect(plan.hinweise.some((h) => h.includes("Budget"))).toBe(true);
  });

  it("rechnet die geplanten Minuten korrekt zusammen", () => {
    const plan = generiereWochenplan(basis);
    const summe = plan.einheiten.reduce((s, e) => s + e.dauerMin, 0);
    expect(plan.geplanteMin).toBe(summe);
  });

  it("jeder Wochentag ist genau einmal belegt", () => {
    const plan = generiereWochenplan(basis);
    const tage = plan.einheiten.map((e) => e.datum);
    expect(new Set(tage).size).toBe(7);
  });

  it("ist deterministisch", () => {
    expect(generiereWochenplan(basis)).toEqual(generiereWochenplan(basis));
  });
});
