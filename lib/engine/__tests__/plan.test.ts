import { describe, expect, it } from "vitest";
import { generiereWochenplan, PlanInput } from "../plan";

const basis: PlanInput = {
  wochenstart: "2026-08-10",
  restwochen: 27,
  wochenIndex: 0,
  vorwocheLaufMin: 180,
  tsb: 0,
  acwr: 1.0,
  muscleState: {},
  readiness: 70,
  paces: null,
  zonen: {
    z2: { von: 142, bis: 157 },
    z4: { von: 171, bis: 186 },
    z5: { von: 186, bis: 200 },
  },
};

describe("generiereWochenplan", () => {
  it("liefert eine leere Woche, solange kein Trainingsplan hinterlegt ist", () => {
    const plan = generiereWochenplan(basis);
    expect(plan.einheiten).toHaveLength(0);
  });

  it("übernimmt den Wochenstart und erklärt den leeren Zustand", () => {
    const plan = generiereWochenplan(basis);
    expect(plan.wochenstart).toBe("2026-08-10");
    expect(plan.hinweise.length).toBeGreaterThan(0);
    expect(plan.hinweise[0]).toContain("kein Trainingsplan");
  });

  it("ist deterministisch — gleiche Eingabe, gleiche Ausgabe", () => {
    expect(generiereWochenplan(basis)).toEqual(generiereWochenplan(basis));
  });
});
