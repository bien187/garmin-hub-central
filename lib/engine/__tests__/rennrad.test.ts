import { describe, expect, it } from "vitest";
import { erkenneRennradMuster, istRennrad, musterText, rennradDauerAm, type RennradFahrt } from "../rennrad";
import { addTage } from "@/lib/format";

const HEUTE = "2026-11-23"; // Montag
// 8 Wochen: dienstags 60–70 Min, samstags 110–130 Min, einmal ein Ausreisser am Donnerstag
const fahrten: RennradFahrt[] = [];
for (let w = 1; w <= 8; w++) {
  const montag = addTage(HEUTE, -7 * w);
  fahrten.push({ datum: addTage(montag, 1), dauerS: (w % 2 ? 60 : 70) * 60 });
  fahrten.push({ datum: addTage(montag, 5), dauerS: (w % 2 ? 110 : 130) * 60 });
}
fahrten.push({ datum: addTage(HEUTE, -10), dauerS: 45 * 60 }); // Do, einmalig

describe("Rennrad-Muster aus vergangenen Fahrten", () => {
  it("erkennt Dienstag und Samstag mit der durchschnittlichen Dauer, ignoriert Einzelfahrten", () => {
    const m = erkenneRennradMuster(fahrten, HEUTE)!;
    expect(m.tage.map((t) => [t.wochentag, t.dauerMin])).toEqual([
      [1, 65],
      [5, 120],
    ]);
    expect(m.fahrten).toBe(17);
    expect(musterText(m)).toBe("Di 65′ · Sa 120′");
    expect(rennradDauerAm(m, "2026-11-28")).toBe(120);
    expect(rennradDauerAm(m, "2026-11-26")).toBeNull();
  });

  it("ohne genug Fahrten gibt es kein Muster (nichts wird erfunden)", () => {
    expect(erkenneRennradMuster([], HEUTE)).toBeNull();
    expect(erkenneRennradMuster([{ datum: "2026-11-17", dauerS: 3600 }], HEUTE)).toBeNull();
  });

  it("zählt nur Strassen-/Gravel-Rad als Rennrad", () => {
    expect(istRennrad("road_biking")).toBe(true);
    expect(istRennrad("cycling")).toBe(true);
    expect(istRennrad("mountain_biking")).toBe(false);
    expect(istRennrad("indoor_cycling")).toBe(false);
    expect(istRennrad("running")).toBe(false);
  });
});

