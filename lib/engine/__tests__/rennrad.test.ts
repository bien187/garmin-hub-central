import { describe, expect, it } from "vitest";
import { erkenneRennradMuster, istRennrad, musterText, rennradDauerAm, type RennradFahrt } from "../rennrad";
import { generiereWochenplan, type PlanEinheit, type PlanInput } from "../plan";
import { baueGarminWorkoutJson } from "@/lib/garmin/workout-json";
import { aktuellePhase, restwochen } from "@/lib/ep/phasen";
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

describe("Rennrad im Wochenplan", () => {
  const muster = erkenneRennradMuster(fahrten, HEUTE)!;
  const basis = (over: Partial<PlanInput> = {}): PlanInput => ({
    wochenstart: HEUTE,
    phaseNr: aktuellePhase(HEUTE).nr,
    restwochen: restwochen(HEUTE),
    wochenIndex: 2,
    vorwocheLaufMin: 120,
    tsb: 0,
    acwr: 1,
    muscleState: {},
    benchmarks: { liegestuetze: 30, rumpfSeitlichS: 90, rumpfDorsalS: 110, alterTage: { liegestuetze: 2, rumpf_seitlich: 2, rumpf_dorsal: 2 } },
    readiness: 70,
    paces: null,
    zonen: { z2: { von: 137, bis: 152 }, z4: { von: 168, bis: 183 }, z5: { von: 183, bis: 197 } },
    letztesLastKg: 0,
    rennrad: { muster, z2: { von: 125, bis: 140 } },
    ...over,
  });
  const training = (es: PlanEinheit[]) => es.filter((e) => !["ruhe", "gtg", "ep"].includes(e.typ));

  it("plant Rennrad am Di (65 Min) und Sa (120 Min), allein an diesem Tag", () => {
    const p = generiereWochenplan(basis());
    const rad = p.einheiten.filter((e) => e.typ === "rennrad");
    expect(rad.map((e) => [e.datum, e.titel])).toEqual([
      ["2026-11-24", "Rennrad 65 Min"],
      ["2026-11-28", "Rennrad 120 Min"],
    ]);
    for (const r of rad) {
      expect(p.einheiten.filter((e) => e.datum === r.datum && e.typ !== "gtg")).toHaveLength(1);
      expect(r.struktur!.sport).toBe("rad");
      expect(r.struktur!.dauerMin).toBe(Number(r.titel.match(/(\d+) Min/)![1]));
    }
    expect(p.hinweise.some((h) => h.startsWith("Rennrad an Di (65 Min), Sa (120 Min)"))).toBe(true);
  });

  it("ersetzt lockere Läufe statt obendrauf zu kommen — nie mehr Einheiten als ohne Rad", () => {
    const ohne = training(generiereWochenplan(basis({ rennrad: null })).einheiten);
    const mitPlan = generiereWochenplan(basis());
    const mit = training(mitPlan.einheiten);
    expect(mit.length).toBeLessThanOrEqual(ohne.length);
    // max. 3 Trainingstage am Stück gilt weiter (Rad-Tage zählen mit)
    const tage = new Set(mit.map((e) => e.datum));
    for (const d of tage) {
      let n = 1;
      for (let x = addTage(d, 1); tage.has(x); x = addTage(x, 1)) n++;
      expect(n, d).toBeLessThanOrEqual(3);
    }
    expect(mit.filter((e) => e.typ === "lauf_z2" || e.typ === "langer_lauf").length).toBeLessThan(
      ohne.filter((e) => e.typ === "lauf_z2" || e.typ === "langer_lauf").length
    );
  });

  it("Zeitfenster: '–' heisst keine Fahrt, 60′ kürzt die Fahrt", () => {
    const p = generiereWochenplan(basis({ verfuegbarMin: { "2026-11-24": 0, "2026-11-28": 60 } }));
    expect(p.einheiten.some((e) => e.typ === "rennrad" && e.datum === "2026-11-24")).toBe(false);
    expect(p.einheiten.find((e) => e.typ === "rennrad")!.titel).toBe("Rennrad 60 Min");
  });

  it("Schalter aus bzw. kein Muster → kein Rennrad; im Taper nie", () => {
    expect(generiereWochenplan(basis({ rennrad: null })).einheiten.some((e) => e.typ === "rennrad")).toBe(false);
    const taper = generiereWochenplan(basis({ wochenstart: "2027-01-04", phaseNr: 4, restwochen: 2 }));
    expect(taper.einheiten.some((e) => e.typ === "rennrad")).toBe(false);
  });

  it("Ampel rot heute: keine Fahrt heute", () => {
    const p = generiereWochenplan(basis({ heute: "2026-11-24", readinessAmpel: "rot" }));
    expect(p.einheiten.some((e) => e.typ === "rennrad" && e.datum === "2026-11-24")).toBe(false);
    expect(p.einheiten.some((e) => e.typ === "rennrad" && e.datum === "2026-11-28")).toBe(true);
  });

  it("schon gefahrene Tour diese Woche ersetzt ebenfalls einen lockeren Lauf", () => {
    const mitte = generiereWochenplan(
      basis({ heute: "2026-11-25", bisher: [{ datum: "2026-11-24", typ: "rennrad", titel: "Rennrad 65 Min", status: "absolviert" }] })
    );
    const ohneTour = generiereWochenplan(basis({ heute: "2026-11-25", rennrad: null }));
    expect(training(mitte.einheiten).length).toBeLessThanOrEqual(training(ohneTour.einheiten).length);
  });

  it("geht als Garmin-Radworkout auf die Uhr", () => {
    const rad = generiereWochenplan(basis()).einheiten.find((e) => e.typ === "rennrad")!;
    const json = baueGarminWorkoutJson(rad.struktur!) as { sportType: { sportTypeKey: string } };
    expect(json.sportType.sportTypeKey).toBe("cycling");
  });
});
