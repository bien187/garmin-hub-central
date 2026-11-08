import { describe, expect, it } from "vitest";
import { aktuellePhase, berechnePhasen, restwochen } from "@/lib/ep/phasen";
import { phasenVorgabe } from "@/lib/engine/generatoren/rs-gym";
import { taperRegelFuerTag } from "@/lib/engine/taper";
import { istEpTag } from "@/lib/ep/konstanten";
import { addTage } from "@/lib/format";
import { athlet } from "@/config/athlet";

describe("RS-Phasen (Joël)", () => {
  it("decken sich Tag für Tag mit Joëls Original-Regel phasenVorgabe(restwochen)", () => {
    for (let d = athlet.ziel.vorbereitungAb; d <= athlet.ziel.datum; d = addTage(d, 1)) {
      expect(aktuellePhase(d).nr, d).toBe(phasenVorgabe(restwochen(d)).nr);
    }
  });

  it("sind lückenlos und enden am Einrückungstag", () => {
    const p = berechnePhasen();
    expect(p.map((x) => x.name)).toEqual(["Basis", "Aufbau", "Militärspezifisch", "Einrücken"]);
    for (let i = 1; i < p.length; i++) expect(p[i].von).toBe(addTage(p[i - 1].bis, 1));
    expect(p[3].bis).toBe(athlet.ziel.datum);
  });

  it("kein EP-Taper, keine EP-Tage", () => {
    for (let i = -20; i <= 3; i++) {
      const d = addTage(athlet.ziel.datum, i);
      expect(taperRegelFuerTag(d)).toBeNull();
      expect(istEpTag(d)).toBe(false);
    }
  });
});
