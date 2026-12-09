import { describe, expect, it } from "vitest";
import { analysiereSkitag, istSkiTyp, MAX_PLAUSIBEL_KMH, type SkiStreams } from "../ski-analyse";

type Teil =
  | { art: "lift"; dauerS: number; hm: number }
  | { art: "abfahrt"; dauerS: number; hm: number; ms: number; hr?: number }
  | { art: "stehen"; dauerS: number };

/** Synthetischer Skitag im 5-s-Raster (wie Garmin-Zeitreihen), optional mit Höhenrauschen */
function skitag(teile: Teil[], o: { start?: number; rauschen?: number; ohneDistanz?: boolean } = {}): SkiStreams {
  const zeitS: number[] = [0];
  const ele: (number | null)[] = [o.start ?? 1500];
  const distanzM: (number | null)[] = [0];
  const hr: (number | null)[] = [90];
  let e = o.start ?? 1500;
  let d = 0;
  let t = 0;
  let k = 0;
  for (const teil of teile) {
    const n = Math.round(teil.dauerS / 5);
    for (let i = 0; i < n; i++) {
      t += 5;
      if (teil.art === "lift") {
        e += teil.hm / n;
        d += 15; // Sessellift ~3 m/s
      } else if (teil.art === "abfahrt") {
        e -= teil.hm / n;
        d += teil.ms * 5;
      }
      k++;
      zeitS.push(t);
      ele.push(e + (o.rauschen ? o.rauschen * Math.sin(k * 1.7) : 0));
      distanzM.push(d);
      hr.push(teil.art === "abfahrt" ? (teil.hr ?? 140) : 95);
    }
  }
  return { zeitS, ele, distanzM: o.ohneDistanz ? null : distanzM, hr };
}

const tag = skitag([
  { art: "lift", dauerS: 600, hm: 300 },
  { art: "stehen", dauerS: 60 }, // oben warten
  { art: "abfahrt", dauerS: 300, hm: 300, ms: 12, hr: 150 },
  { art: "stehen", dauerS: 120 }, // unten anstehen
  { art: "lift", dauerS: 700, hm: 400 },
  { art: "abfahrt", dauerS: 360, hm: 400, ms: 15, hr: 165 },
  { art: "stehen", dauerS: 900 }, // Mittagspause
  { art: "lift", dauerS: 500, hm: 250 },
  { art: "abfahrt", dauerS: 250, hm: 250, ms: 10 },
]);

describe("istSkiTyp", () => {
  it("Piste und Skitour ja, Langlauf und andere nein", () => {
    for (const t of ["resort_skiing_snowboarding_ws", "resort_skiing", "resort_snowboarding", "backcountry_skiing", "skiing"])
      expect(istSkiTyp(t), t).toBe(true);
    for (const t of ["cross_country_skiing_ws", "skate_skiing_ws", "running", "hiking", null]) expect(istSkiTyp(t), String(t)).toBe(false);
  });
});

describe("analysiereSkitag", () => {
  const s = analysiereSkitag(tag, { typ: "resort_skiing_snowboarding_ws" })!;

  it("erkennt Abfahrten und Liftfahrten mit ihren Höhenmetern", () => {
    expect(s.abfahrten.map((a) => a.nr)).toEqual([1, 2, 3]);
    expect(s.aufstiege).toBe(3);
    s.abfahrten.forEach((a, i) => expect(Math.abs(a.hm - [300, 400, 250][i])).toBeLessThanOrEqual(15));
    expect(Math.abs(s.hmAbfahrt - 950)).toBeLessThanOrEqual(30);
    expect(s.aufstiegArt).toBe("lift");
  });

  it("Geschwindigkeit: Ø je Abfahrt = Fahrtempo, Höchstwert plausibel", () => {
    s.abfahrten.forEach((a, i) => expect(Math.abs(a.kmhSchnitt! - [12, 15, 10][i] * 3.6)).toBeLessThan(3));
    expect(s.kmhMax).toBeGreaterThanOrEqual(15 * 3.6 - 1);
    expect(s.kmhMax).toBeLessThan(15 * 3.6 + 3);
    expect(s.schnellsteNr).toBe(2);
    expect(s.laengsteNr).toBe(2);
  });

  it("Stehzeit oben/unten zählt nicht zur Abfahrt; Zeitaufteilung Piste/Lift/Pause", () => {
    s.abfahrten.forEach((a, i) => expect(Math.abs(a.dauerS - [300, 360, 250][i])).toBeLessThanOrEqual(20));
    expect(Math.abs(s.zeitLiftS - 1800)).toBeLessThanOrEqual(60);
    expect(s.zeitPauseS).toBeGreaterThanOrEqual(900);
    expect(s.zeitPisteS + s.zeitLiftS + s.zeitPauseS).toBe(tag.zeitS![tag.zeitS!.length - 1]);
  });

  it("Pistenkilometer, Länge je Abfahrt, Puls, höchster/tiefster Punkt", () => {
    expect(Math.abs(s.pistenKm! - (12 * 300 + 15 * 360 + 10 * 250) / 1000)).toBeLessThan(0.4);
    expect(s.abfahrten[1].hfMax).toBe(165);
    expect(s.hoechsterPunkt).toBe(1900);
    expect(s.tiefsterPunkt).toBe(1500);
  });

  it("Halt mitten in der Abfahrt: bleibt EINE Abfahrt, Ø nur aus Bewegungszeit", () => {
    const r = analysiereSkitag(
      skitag([
        { art: "lift", dauerS: 600, hm: 300 },
        { art: "abfahrt", dauerS: 150, hm: 150, ms: 12 },
        { art: "stehen", dauerS: 180 },
        { art: "abfahrt", dauerS: 150, hm: 150, ms: 12 },
      ]),
      { typ: "resort_skiing" }
    )!;
    expect(r.abfahrten).toHaveLength(1);
    expect(Math.abs(r.abfahrten[0].kmhSchnitt! - 12 * 3.6)).toBeLessThan(3);
    expect(r.abfahrten[0].dauerS).toBeGreaterThanOrEqual(470);
  });

  it("Höhenrauschen (±6 m) erzeugt keine Schein-Abfahrten", () => {
    const r = analysiereSkitag(
      skitag(
        [
          { art: "stehen", dauerS: 1200 },
          { art: "lift", dauerS: 600, hm: 300 },
          { art: "abfahrt", dauerS: 300, hm: 300, ms: 12 },
          { art: "stehen", dauerS: 1200 },
        ],
        { rauschen: 6 }
      ),
      { typ: "resort_skiing" }
    )!;
    expect(r.abfahrten).toHaveLength(1);
    expect(r.aufstiege).toBe(1);
  });

  it("GPS-Sprung: Höchstgeschwindigkeit bleibt plausibel", () => {
    const sprung = skitag([
      { art: "lift", dauerS: 600, hm: 300 },
      { art: "abfahrt", dauerS: 300, hm: 300, ms: 12 },
    ]);
    const i = sprung.distanzM!.length - 20;
    for (let j = i; j < sprung.distanzM!.length; j++) sprung.distanzM![j] = sprung.distanzM![j]! + 2000; // 400 m/s
    const r = analysiereSkitag(sprung, { typ: "resort_skiing" })!;
    expect(r.kmhMax).not.toBeNull();
    expect(r.kmhMax!).toBeLessThanOrEqual(MAX_PLAUSIBEL_KMH);
  });

  it("ohne Distanz: Abfahrten aus der Höhe, Länge und Tempo nicht verfügbar (null, nie 0)", () => {
    const r = analysiereSkitag(skitag([{ art: "lift", dauerS: 600, hm: 300 }, { art: "abfahrt", dauerS: 300, hm: 300, ms: 12 }], { ohneDistanz: true }), {
      typ: "resort_skiing",
    })!;
    expect(r.abfahrten).toHaveLength(1);
    expect(r.abfahrten[0]).toMatchObject({ laengeM: null, kmhSchnitt: null, kmhMax: null });
    expect(r.pistenKm).toBeNull();
    expect(r.kmhSchnitt).toBeNull();
  });

  it("Skitour: Aufstiege statt Lift", () => {
    expect(analysiereSkitag(tag, { typ: "backcountry_skiing" })!.aufstiegArt).toBe("aufstieg");
  });

  it("ohne oder mit zu wenigen Zeitreihen → null", () => {
    expect(analysiereSkitag(null, { typ: "resort_skiing" })).toBeNull();
    expect(analysiereSkitag({ zeitS: [0, 5], ele: [1, 2], distanzM: null, hr: null }, { typ: "resort_skiing" })).toBeNull();
  });
});
