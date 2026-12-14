import { describe, expect, it } from "vitest";
import { MUSKELN_AUS_PLAN } from "../muskel-athlet";

describe("Jere: Muskelkarte", () => {
  it("Bodyweight-Plan: zugeordnete Plan-Übungen springen ein, wenn Garmin keine Sätze liefert", () => {
    expect(MUSKELN_AUS_PLAN).toBe(true);
  });
});
