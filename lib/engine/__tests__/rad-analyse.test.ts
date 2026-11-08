import { describe, expect, it } from "vitest";
import { analysiereRadfahrt, istRadTyp, type RadStreams } from "../rad-analyse";

/**
 * Synthetische Fahrt, 1 Hz: 8 km flach mit 30 km/h, dann 2 km Anstieg mit
 * 5 % (100 Hm) bei 15 km/h, oben 5 Min Pause, danach 10 km flach mit 30 km/h.
 * Ein einzelner GPS-Sprung (+200 m in 1 s) darf die Max-Geschwindigkeit nicht
 * verfälschen.
 */
function fahrt(): RadStreams {
  const zeitS: number[] = [];
  const distanzM: number[] = [];
  const ele: number[] = [];
  const hr: number[] = [];
  let t = 0;
  let d = 0;
  let e = 400;
  const fahre = (meter: number, kmh: number, steigung: number) => {
    const v = kmh / 3.6;
    const ziel = d + meter;
    while (d < ziel) {
      zeitS.push(t);
      distanzM.push(d);
      ele.push(e);
      hr.push(steigung > 0 ? 160 : 135);
      t += 1;
      d += v;
      e += v * steigung;
    }
  };
  fahre(8000, 30, 0);
  fahre(2000, 15, 0.05);
  for (let i = 0; i < 300; i++) {
    zeitS.push(t);
    distanzM.push(d);
    ele.push(e);
    hr.push(110);
    t += 1;
  }
  fahre(10000, 30, 0);
  // GPS-Ausreisser
  distanzM[500] = distanzM[499] + 200;
  for (let i = 501; i < distanzM.length; i++) distanzM[i] += 200 - 30 / 3.6;
  return { zeitS, distanzM, ele, hr };
}

describe("Rad-Analyse", () => {
  const s = fahrt();
  const dauerS = s.zeitS!.at(-1)!;
  const distanz = s.distanzM!.at(-1)! as number;
  const a = analysiereRadfahrt(s, {
    dauerS,
    distanzM: distanz,
    hmAuf: 100,
    raw: { avgPower: 205, normPower: 228, maxPower: 690, averageBikingCadenceInRevPerMinute: 88, trainingStressScore: 74.3, intensityFactor: 0.81 },
  });

  it("Geschwindigkeit gesamt vs. in Bewegung, Pause erkannt", () => {
    expect(a.pausenS!).toBeGreaterThanOrEqual(290);
    expect(a.pausenS!).toBeLessThanOrEqual(320);
    expect(a.kmhBewegung!).toBeGreaterThan(a.kmhGesamt!);
    expect(a.kmhBewegung!).toBeGreaterThan(24);
    expect(a.kmhBewegung!).toBeLessThan(30);
  });

  it("Max-Geschwindigkeit ist geglättet — der GPS-Sprung zählt nicht", () => {
    expect(a.kmhMax!).toBeLessThan(60);
    expect(a.kmhMax!).toBeGreaterThanOrEqual(29);
  });

  it("erkennt genau den Anstieg: ~2 km, ~100 Hm, ~5 %, VAM ~750 m/h", () => {
    expect(a.anstiege).toHaveLength(1);
    const x = a.anstiege[0];
    expect(x.startKm).toBeGreaterThan(7.5);
    expect(x.startKm).toBeLessThan(8.5);
    expect(x.laengeKm).toBeGreaterThan(1.7);
    expect(x.laengeKm).toBeLessThan(2.3);
    expect(x.hm).toBeGreaterThan(85);
    expect(x.hm).toBeLessThanOrEqual(105);
    expect(x.steigungProzent).toBeGreaterThan(4.3);
    expect(x.steigungProzent).toBeLessThan(5.5);
    expect(x.vam).toBeGreaterThan(600);
    expect(x.vam).toBeLessThan(900);
  });

  it("Abschnitte à 5 km mit km/h, Hm und Puls; der Anstiegsabschnitt ist langsamer", () => {
    expect(a.abschnitte.length).toBe(4);
    expect(a.abschnitte[0].kmh).toBeGreaterThan(28);
    const anstieg = a.abschnitte[1];
    expect(anstieg.hmAuf).toBeGreaterThan(80);
    expect(anstieg.kmh).toBeLessThan(a.abschnitte[0].kmh);
    expect(anstieg.avgHr).toBeGreaterThan(a.abschnitte[0].avgHr!);
  });

  it("Leistung, Kadenz, TSS und IF aus der Garmin-Zusammenfassung", () => {
    expect(a.leistung).toEqual({ avgW: 205, normW: 228, maxW: 690 });
    expect(a.kadenz).toEqual({ avgRpm: 88, maxRpm: null });
    expect(a.tss).toBe(74.3);
    expect(a.intensityFactor).toBe(0.81);
    expect(a.hmProKm).toBe(Math.round((100 / (distanz / 1000)) * 10) / 10);
  });

  it("ohne Leistungsmesser/Streams: nichts wird erfunden", () => {
    const leer = analysiereRadfahrt(null, { dauerS: 3600, distanzM: 30000, hmAuf: null, raw: { avgPower: "x", normPower: -5 } });
    expect(leer.kmhGesamt).toBe(30);
    expect(leer.leistung).toBeNull();
    expect(leer.kadenz).toBeNull();
    expect(leer.kmhBewegung).toBeNull();
    expect(leer.anstiege).toEqual([]);
    expect(leer.abschnitte).toEqual([]);
    expect(leer.hmProKm).toBeNull();
  });

  it("erkennt Radtypen", () => {
    for (const t of ["road_biking", "cycling", "gravel_cycling", "mountain_biking", "indoor_cycling", "virtual_ride"]) expect(istRadTyp(t)).toBe(true);
    for (const t of ["running", "hiking", "strength_training"]) expect(istRadTyp(t)).toBe(false);
  });
});
