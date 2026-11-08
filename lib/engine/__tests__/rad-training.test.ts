import { describe, expect, it } from "vitest";
import { radEinheit, RAD_HART, RAD_MIN_DAUER, type RadEinheitTyp, type RadKontext } from "../rad-training";
import { laufDauerS } from "../dauer";
import { baueGarminWorkoutJson } from "@/lib/garmin/workout-json";
import type { WorkoutSchritt } from "@/lib/garmin/workout-types";

const zonen = {
  z1: { von: 95, bis: 118 },
  z2: { von: 118, bis: 140 },
  z3: { von: 140, bis: 155 },
  z4: { von: 155, bis: 168 },
  z5: { von: 168, bis: 190 },
};
const ohneFtp: RadKontext = { zonen, ftpW: null };
const mitFtp: RadKontext = { zonen, ftpW: 260 };
const TYPEN: RadEinheitTyp[] = ["grundlage", "lang", "erholung", "sweetspot", "schwelle", "vo2max", "sprints"];

const alleZiele = (s: WorkoutSchritt[]): NonNullable<WorkoutSchritt["ziel"]>[] =>
  s.flatMap((x) => [...(x.ziel ? [x.ziel] : []), ...alleZiele(x.schritte ?? [])]);

describe("Rad-Einheiten", () => {
  it("passen in jedes Zeitfenster von 20 bis 240 Min — oder entfallen", () => {
    for (const typ of TYPEN) {
      for (let fenster = 20; fenster <= 240; fenster += 5) {
        for (const entlastung of [false, true]) {
          const e = radEinheit(typ, fenster, ohneFtp, { entlastung });
          if (fenster < RAD_MIN_DAUER[typ]) {
            expect(e, `${typ} ${fenster}`).toBeNull();
            continue;
          }
          if (!e) continue; // z. B. Schwelle in der Entlastung bei knapper Zeit
          const echt = Math.ceil(laufDauerS(e.struktur.schritte ?? []) / 60);
          expect(echt, `${typ} ${fenster} ${entlastung}`).toBeLessThanOrEqual(fenster);
          expect(e.dauerMin).toBe(echt);
          expect(e.struktur.dauerMin).toBe(echt);
          expect(e.struktur.sport).toBe("rad");
        }
      }
    }
  });

  it("Intervalle füllen ein grosses Zeitfenster mit Grundlage auf und haben Ein-/Ausfahren", () => {
    const e = radEinheit("vo2max", 90, ohneFtp)!;
    expect(e.titel).toBe("Rad: VO2max 6×4 Min");
    expect(e.dauerMin).toBeGreaterThan(80);
    const arten = e.struktur.schritte!.map((s) => s.art);
    expect(arten[0]).toBe("aufwaermen");
    expect(arten.at(-1)).toBe("auslaufen");
    expect(e.struktur.schritte!.some((s) => s.notiz?.includes("Danach Grundlage"))).toBe(true);
  });

  it("Watt-Ziele nur mit eingetragener FTP, sonst Puls aus den Rad-Zonen", () => {
    const puls = alleZiele(radEinheit("schwelle", 70, ohneFtp)!.struktur.schritte!);
    expect(puls.every((z) => z.typ === "hr")).toBe(true);
    const watt = alleZiele(radEinheit("schwelle", 70, mitFtp)!.struktur.schritte!).filter((z) => z.typ === "watt");
    expect(watt.length).toBeGreaterThan(0);
    expect(watt[0]).toEqual({ typ: "watt", vonW: 247, bisW: 273 }); // 95–105 % von 260 W
  });

  it("Entlastung: weniger Wiederholungen", () => {
    const normal = radEinheit("vo2max", 75, ohneFtp)!;
    const leicht = radEinheit("vo2max", 75, ohneFtp, { entlastung: true })!;
    expect(leicht.titel).toBe("Rad: VO2max 3×4 Min");
    expect(normal.titel).not.toBe(leicht.titel);
  });

  it("Sprints: 15 s maximal mit voller Erholung; zwei Sätze nur mit genug Zeit", () => {
    expect(radEinheit("sprints", 45, ohneFtp)!.titel).toBe("Rad: Sprints 6×15 s");
    expect(radEinheit("sprints", 90, ohneFtp)!.titel).toBe("Rad: Sprints 2×6×15 s");
  });

  it("harte Einheiten sind markiert", () => {
    for (const t of TYPEN) expect(radEinheit(t, 120, ohneFtp)!.hart).toBe(RAD_HART.includes(t));
  });

  it("geht als Garmin-Radworkout mit Leistungszielen auf die Uhr", () => {
    const json = baueGarminWorkoutJson(radEinheit("sweetspot", 80, mitFtp)!.struktur) as {
      sportType: { sportTypeKey: string };
      workoutSegments: { workoutSteps: { workoutSteps?: { targetType?: { workoutTargetTypeKey: string } }[] }[] }[];
    };
    expect(json.sportType.sportTypeKey).toBe("cycling");
    const wdh = json.workoutSegments[0].workoutSteps.find((s) => s.workoutSteps);
    expect(wdh!.workoutSteps![0].targetType!.workoutTargetTypeKey).toBe("power.zone");
  });
});
