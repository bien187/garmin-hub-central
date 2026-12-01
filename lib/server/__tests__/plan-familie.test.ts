// Plan-Familien: Ben (fitness-block) und Jere (ep-bodyweight) behalten ihre Zuordnung —
// die RS-Regeln (gehen/ausdauer/mobility, Schweizer Tag) greifen nur bei rs-gym.
import { describe, expect, it } from "vitest";
import { zielplanMatchRegel } from "../zielplan-matching";
import { GENERATOR, RS_PLAN } from "@/lib/engine/variante";
import { feature } from "@/config/athlet";

describe("Plan-Familie", () => {
  it("RS-Trainingssystem genau mit Generator rs-gym", () => {
    expect(RS_PLAN).toBe(GENERATOR === "rs-gym");
    expect(feature("rsTrainingssystem")).toBe(RS_PLAN);
  });

  it("ohne rs-gym keine RS-Zuordnungsarten", () => {
    if (RS_PLAN) return;
    for (const t of ["wandern", "mobility", "ausdauer_ga", "lauf_z2", "kraft", "ruhe"]) {
      const r = zielplanMatchRegel({ typ: t, struktur: null });
      expect(["gehen", "ausdauer", "mobility"]).not.toContain(r.braucht);
      expect(r.tagZurich).toBeUndefined();
    }
  });
});
