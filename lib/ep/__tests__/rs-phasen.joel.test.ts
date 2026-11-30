import { describe, expect, it } from "vitest";
import { aktuellePhase, berechnePhasen } from "@/lib/ep/phasen";
import { PHASEN, phaseFuer } from "@/lib/engine/rs/phasen";
import { taperRegelFuerTag } from "@/lib/engine/taper";
import { EP_DATUM, istEpTag } from "@/lib/ep/konstanten";
import { addTage } from "@/lib/format";

describe("RS-Phasen (Joël)", () => {
  it("relativ zur Konfiguration berechnet = exakt Joëls Original-Daten (garmin-hub-joel 2b0cf79)", () => {
    expect(PHASEN.map((p) => [p.nr, p.von, p.bis])).toEqual([
      [1, "2026-11-11", "2026-11-29"],
      [2, "2026-11-30", "2026-12-20"],
      [3, "2026-12-21", "2027-01-24"],
      [4, "2027-01-25", "2027-02-07"],
      [5, "2027-02-08", "2027-02-15"],
    ]);
  });

  it("Countdown-Phasen decken sich Tag für Tag mit phaseFuer", () => {
    for (let d = "2026-11-11"; d <= EP_DATUM; d = addTage(d, 1)) {
      expect(aktuellePhase(d).nr, d).toBe(phaseFuer(d).nr);
    }
    expect(berechnePhasen().map((p) => p.name)).toEqual(PHASEN.map((p) => p.name));
  });

  it("kein EP-Taper, keine EP-Tage", () => {
    for (let i = -20; i <= 3; i++) {
      const d = addTage(EP_DATUM, i);
      expect(taperRegelFuerTag(d)).toBeNull();
      expect(istEpTag(d)).toBe(false);
    }
  });
});
