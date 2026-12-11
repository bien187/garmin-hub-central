import { describe, expect, it } from "vitest";
import { intervallForm, PROGRAMM_START, trainingsblock } from "../block";

describe("trainingsblock", () => {
  it("startet am Programmstart mit Aufbau 1", () => {
    expect(PROGRAMM_START).toBe("2026-11-23");
    expect(trainingsblock("2026-11-23")).toMatchObject({ woche: 1, index: 0, name: "Aufbau 1", entlastung: false });
  });

  it("gilt für die ganze Woche (massgebend ist der Montag)", () => {
    expect(trainingsblock("2026-11-29").woche).toBe(1);
    expect(trainingsblock("2026-11-30").woche).toBe(2);
  });

  it("jede vierte Woche ist Entlastung, danach beginnt der nächste Block", () => {
    expect(trainingsblock("2026-12-14")).toMatchObject({ woche: 4, index: 3, entlastung: true });
    expect(trainingsblock("2026-12-21")).toMatchObject({ woche: 1, index: 4 });
  });

  it("rechnet auch rückwärts lückenlos weiter", () => {
    expect(trainingsblock("2026-11-16")).toMatchObject({ woche: 4, index: -1 });
    expect(trainingsblock("2026-11-09").woche).toBe(3);
  });
});

describe("Intervallform: norwegisches 4×4, pro Block genau eine Abwechslung", () => {
  const zyklus = Array.from({ length: 12 }, (_, i) => intervallForm(i));

  it("12 Wochen: Hügel (Block 1, Woche 3), Tempo (Block 2, Woche 3), Spitzen (Block 3, Entlastung)", () => {
    expect(zyklus).toEqual([
      "norwegisch", "norwegisch", "huegel", "norwegisch_entlastung",
      "norwegisch", "norwegisch", "tempo", "norwegisch_entlastung",
      "norwegisch", "norwegisch", "norwegisch", "spitzen",
    ]);
  });

  it("selten: genau eine Abwechslung je 4-Wochen-Block, sonst 4×4", () => {
    for (let block = 0; block < 3; block++) {
      const wochen = zyklus.slice(block * 4, block * 4 + 4);
      expect(wochen.filter((f) => !f.startsWith("norwegisch"))).toHaveLength(1);
    }
    expect(zyklus.filter((f) => f.startsWith("norwegisch"))).toHaveLength(9);
  });

  it("wiederholt sich alle 12 Wochen, auch vor dem Programmstart (Archiv)", () => {
    for (let i = -24; i < 24; i++) expect(intervallForm(i), String(i)).toBe(zyklus[((i % 12) + 12) % 12]);
  });

  it("Abwechslung nie in Woche 1 oder 2 eines Blocks", () => {
    for (let i = 0; i < 48; i++) if (i % 4 < 2) expect(intervallForm(i)).toBe("norwegisch");
  });

  it("Wochenkopf im Plan zeigt die tatsächliche Einheit", () => {
    expect(trainingsblock("2026-11-30")).toMatchObject({ name: "Aufbau 2", intervall: "norwegisch", fokus: "Norwegisches 4×4" });
    expect(trainingsblock("2026-12-07")).toMatchObject({ name: "Aufbau 3", intervall: "huegel", fokus: "Hügel und Laufkraft" });
    expect(trainingsblock("2026-12-14")).toMatchObject({ name: "Entlastung", intervall: "norwegisch_entlastung" });
    expect(trainingsblock("2027-01-04")).toMatchObject({ intervall: "tempo", fokus: "Tempo an der Schwelle" });
  });
});
