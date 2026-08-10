import { describe, expect, it } from "vitest";
import {
  anteilUeberZone,
  intensitaetsStufe,
  paceBeiHf,
  paceTrend,
  wochenSerie,
} from "../hr-pace";

/**
 * Baut Streams mit konstanter Pace und konstantem Puls.
 * paceSKm → Meter pro Sekunde = 1000 / paceSKm
 */
function streams(sekunden: number, paceSKm: number, hr: number) {
  const zeitS: number[] = [];
  const distanzM: number[] = [];
  const hrArr: number[] = [];
  const mProS = 1000 / paceSKm;
  for (let t = 0; t <= sekunden; t++) {
    zeitS.push(t);
    distanzM.push(t * mProS);
    hrArr.push(hr);
  }
  return { zeitS, distanzM, hr: hrArr };
}

describe("paceBeiHf", () => {
  it("findet die Pace bei konstantem Puls im Zielband", () => {
    expect(paceBeiHf(streams(600, 540, 150), 150)).toBe(540);
  });

  it("ignoriert Segmente ausserhalb des Pulsbands", () => {
    expect(paceBeiHf(streams(600, 540, 175), 150)).toBeNull();
  });

  it("akzeptiert Puls innerhalb der Toleranz", () => {
    expect(paceBeiHf(streams(600, 500, 154), 150, 5)).toBe(500);
  });

  it("liefert null bei zu wenig verwertbaren Segmenten", () => {
    expect(paceBeiHf(streams(10, 540, 150), 150)).toBeNull();
  });

  it("verwirft Standzeiten und GPS-Sprünge", () => {
    // 400 s stehend (keine Distanz) + 400 s echtes Laufen
    const echt = streams(400, 540, 150);
    const zeitS = [...Array(400).keys(), ...echt.zeitS.map((t) => t + 400)];
    const distanzM = [...Array(400).fill(0), ...echt.distanzM];
    const hr = [...Array(400).fill(150), ...echt.hr];
    expect(paceBeiHf({ zeitS, distanzM, hr }, 150)).toBe(540);
  });

  it("kommt mit fehlenden Werten zurecht", () => {
    expect(paceBeiHf({ zeitS: null, distanzM: null, hr: null }, 150)).toBeNull();
  });
});

describe("anteilUeberZone", () => {
  it("erkennt einen durchgehend lockeren Lauf", () => {
    const s = streams(1200, 600, 140);
    expect(anteilUeberZone(s, 155)).toBe(0);
  });

  it("erkennt einen durchgehend zu harten Lauf", () => {
    const s = streams(1200, 480, 170);
    expect(anteilUeberZone(s, 155)).toBe(1);
  });

  it("berechnet den Anteil bei gemischter Intensität", () => {
    const locker = streams(600, 600, 140);
    const hart = streams(600, 480, 170);
    const zeitS = [...locker.zeitS, ...hart.zeitS.map((t) => t + 601)];
    const hr = [...locker.hr, ...hart.hr];
    const anteil = anteilUeberZone({ zeitS, hr }, 155);
    expect(anteil).toBeGreaterThan(0.45);
    expect(anteil).toBeLessThan(0.55);
  });

  it("ist bei sehr kurzer Messzeit nicht aussagekräftig", () => {
    expect(anteilUeberZone(streams(120, 600, 140), 155)).toBeNull();
  });
});

describe("intensitaetsStufe", () => {
  it("stuft nach Anteil über Zone 2 ein", () => {
    expect(intensitaetsStufe(0.1)).toBe("locker");
    expect(intensitaetsStufe(0.25)).toBe("locker");
    expect(intensitaetsStufe(0.4)).toBe("grenzwertig");
    expect(intensitaetsStufe(0.8)).toBe("zu_hart");
  });
});

describe("wochenSerie", () => {
  it("bildet je Woche den Median und zählt die Läufe", () => {
    const serie = wochenSerie([
      { woche: "2026-08-10", paceSKm: 600 },
      { woche: "2026-08-10", paceSKm: 560 },
      { woche: "2026-08-10", paceSKm: 520 },
      { woche: "2026-08-17", paceSKm: 540 },
    ]);
    expect(serie).toEqual([
      { woche: "2026-08-10", paceSKm: 560, laeufe: 3 },
      { woche: "2026-08-17", paceSKm: 540, laeufe: 1 },
    ]);
  });

  it("sortiert chronologisch", () => {
    const serie = wochenSerie([
      { woche: "2026-09-07", paceSKm: 500 },
      { woche: "2026-08-10", paceSKm: 600 },
    ]);
    expect(serie.map((p) => p.woche)).toEqual(["2026-08-10", "2026-09-07"]);
  });
});

describe("paceTrend", () => {
  const serie = (paces: number[]) =>
    paces.map((p, i) => ({
      woche: `2026-08-${String(10 + i * 7).padStart(2, "0")}`,
      paceSKm: p,
      laeufe: 1,
    }));

  it("meldet negative Werte, wenn die Pace sinkt", () => {
    const t = paceTrend(serie([600, 595, 590, 570, 560, 550]));
    expect(t).toBeLessThan(0);
  });

  it("meldet positive Werte, wenn die Pace steigt", () => {
    const t = paceTrend(serie([540, 545, 550, 570, 580, 590]));
    expect(t).toBeGreaterThan(0);
  });

  it("braucht mindestens sechs Wochen", () => {
    expect(paceTrend(serie([600, 590, 580]))).toBeNull();
  });
});
