import { describe, expect, it } from "vitest";
import { bildeBloecke, erkennungVon, LANGE_PAUSE_S } from "../bloecke";
import { parseExerciseSets } from "../../garmin/parser";
import { antwort, pause, satz } from "../../__tests__/hilfen";

const bloecke = (...saetze: object[]) => bildeBloecke(parseExerciseSets(antwort(...saetze)).saetze);
const groessen = (b: ReturnType<typeof bildeBloecke>) => b.map((x) => x.saetze.length);

describe("bildeBloecke — Sätze zu Übungen gruppieren", () => {
  it("gleiche Kategorie bleibt zusammen, neue Kategorie beginnt eine neue Übung", () => {
    const b = bloecke(
      satz({ kat: "BENCH_PRESS", kg: 60 }),
      pause(90),
      satz({ kat: "BENCH_PRESS", kg: 60 }),
      pause(180),
      satz({ kat: "SHOULDER_PRESS", kg: 30 }),
      pause(90),
      satz({ kat: "SHOULDER_PRESS", kg: 30 })
    );
    expect(groessen(b)).toEqual([2, 2]);
    expect(b.map((x) => x.erkennung?.kategorie)).toEqual(["BENCH_PRESS", "SHOULDER_PRESS"]);
  });

  it("falsch erkannter Satz mit gleichem Gewicht, kurzer Pause und überlappender Erkennung bleibt in der Übung", () => {
    const b = bloecke(
      satz({ kat: "CHEST_PRESS", kg: 55, alt: [{ kat: "PUSH_UP", p: 20 }] }),
      pause(100),
      satz({ kat: "PUSH_UP", kg: 55, alt: [{ kat: "CHEST_PRESS", p: 30 }] }),
      pause(100),
      satz({ kat: "CHEST_PRESS", kg: 55 })
    );
    expect(groessen(b)).toEqual([3]);
    expect(b[0].erkennung?.kategorie).toBe("CHEST_PRESS"); // Mehrheit
  });

  it("gleiches Gewicht allein reicht nicht: ohne überlappende Erkennung neue Übung", () => {
    const b = bloecke(satz({ kat: "LEG_CURL", kg: 40 }), pause(60), satz({ kat: "TRICEPS_EXTENSION", kg: 40 }));
    expect(groessen(b)).toEqual([1, 1]);
  });

  it("anderes Gewicht und andere Erkennung: neue Übung", () => {
    const b = bloecke(
      satz({ kat: "ROW", kg: 50, alt: [{ kat: "PULL_UP", p: 10 }] }),
      pause(60),
      satz({ kat: "PULL_UP", kg: 45, alt: [{ kat: "ROW", p: 10 }] })
    );
    expect(groessen(b)).toEqual([1, 1]);
  });

  it("lange Pause (Gerätewechsel) trennt auch bei gleicher Kategorie", () => {
    const b = bloecke(satz({ kat: "CURL", kg: 14 }), pause(LANGE_PAUSE_S + 1), satz({ kat: "CURL", kg: 10 }));
    expect(groessen(b)).toEqual([1, 1]);
  });

  it("Sätze ohne Erkennung hängen an der vorigen Übung, wenn das Gewicht gleich bleibt — sonst eigene Übung", () => {
    const b = bloecke(
      satz({ kat: "CALF_RAISE", kg: 80 }),
      pause(60),
      satz({ kat: null, name: null, kg: 80 }),
      pause(60),
      satz({ kat: null, name: null, kg: 20 })
    );
    expect(groessen(b)).toEqual([2, 1]);
    expect(b[0].erkennung?.kategorie).toBe("CALF_RAISE");
    expect(b[1].erkennung).toBeNull();
  });

  it("keine Sätze → keine Übungen", () => {
    expect(bildeBloecke([])).toEqual([]);
  });
});

describe("erkennungVon", () => {
  it("häufigste Top-Erkennung, bei Gleichstand die zuerst gesehene", () => {
    const s = parseExerciseSets(antwort(satz({ kat: "ROW" }), satz({ kat: "PULL_UP" }))).saetze;
    expect(erkennungVon(s)?.kategorie).toBe("ROW");
    expect(erkennungVon([])).toBeNull();
  });
});
