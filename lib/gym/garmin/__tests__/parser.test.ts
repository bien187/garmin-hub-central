import { describe, expect, it } from "vitest";
import { garminSchluessel, parseExerciseSets, parseGarminZeit } from "../parser";
import { antwort, pause, satz } from "../../__tests__/hilfen";

describe("parseExerciseSets — Garmin-Antwort → Rohsätze", () => {
  it("liest aktive Sätze, rechnet Gramm in kg und sortiert die Kandidaten", () => {
    const r = parseExerciseSets(
      antwort(
        satz({ kat: "BENCH_PRESS", name: "BARBELL_BENCH_PRESS", p: 60, alt: [{ kat: "PUSH_UP", p: 85 }], wdh: 8, kg: 62.5 }),
        pause(90),
        satz({ kat: "BENCH_PRESS", wdh: 7, kg: 62.5 })
      )
    );
    expect(r.warnungen).toEqual([]);
    expect(r.saetze).toHaveLength(2);
    const [a, b] = r.saetze;
    expect(a.aktivIndex).toBe(0);
    expect(a.wdh).toBe(8);
    expect(a.gewichtKg).toBe(62.5);
    expect(a.kandidaten.map((k) => k.kategorie)).toEqual(["PUSH_UP", "BENCH_PRESS"]);
    expect(a.pauseDavorS).toBeNull();
    expect(b.aktivIndex).toBe(1);
    expect(b.pauseDavorS).toBe(90);
  });

  it("fehlende Werte werden null — nie 0", () => {
    const r = parseExerciseSets(antwort(satz({ wdh: 0, kg: 0 }), satz({ wdh: null, kg: null })));
    for (const s of r.saetze) {
      expect(s.wdh).toBeNull();
      expect(s.gewichtKg).toBeNull();
    }
  });

  it("UNKNOWN-Kategorie und leere Erkennungen zählen nicht als Kandidat", () => {
    const r = parseExerciseSets(antwort(satz({ kat: "UNKNOWN", name: null }), satz({ kat: null, name: null })));
    expect(r.saetze[0].kandidaten).toEqual([]);
    expect(r.saetze[1].kandidaten).toEqual([]);
  });

  it("Pausen mehrerer REST-Sätze summieren sich", () => {
    const r = parseExerciseSets(antwort(satz(), pause(60), pause(45.5), satz()));
    expect(r.saetze[1].pauseDavorS).toBe(105.5);
  });

  it("leere oder unbekannte Antworten: keine Sätze, Hinweis statt Absturz", () => {
    expect(parseExerciseSets(null)).toEqual({ saetze: [], warnungen: [] });
    expect(parseExerciseSets({}).warnungen).toEqual(["exerciseSets fehlt"]);
    expect(parseExerciseSets({ exerciseSets: "x" }).warnungen).toEqual(["exerciseSets ist keine Liste"]);
    expect(parseExerciseSets([satz()]).saetze).toHaveLength(1); // Liste direkt
    expect(parseExerciseSets({ exerciseSets: [] }).saetze).toEqual([]);
  });
});

describe("parseGarminZeit", () => {
  it("ohne Zonenangabe = UTC (wie die Schlafdaten), mit Zone und als Epoch-ms", () => {
    expect(parseGarminZeit("2026-11-30T17:02:11.0")).toBe("2026-11-30T17:02:11.000Z");
    expect(parseGarminZeit("2026-11-30 17:02:11")).toBe("2026-11-30T17:02:11.000Z");
    expect(parseGarminZeit("2026-11-30T18:02:11+01:00")).toBe("2026-11-30T17:02:11.000Z");
    expect(parseGarminZeit(Date.UTC(2026, 10, 30, 17, 2, 11))).toBe("2026-11-30T17:02:11.000Z");
  });
  it("Unbrauchbares wird null", () => {
    for (const v of [null, undefined, "", "gestern", 42, {}]) expect(parseGarminZeit(v)).toBeNull();
  });
});

describe("garminSchluessel", () => {
  it("normalisiert Kategorie/Name für die Alias-Tabelle", () => {
    expect(garminSchluessel({ kategorie: "BENCH_PRESS", name: "BARBELL_BENCH_PRESS" })).toBe("BENCH_PRESS/BARBELL_BENCH_PRESS");
    expect(garminSchluessel({ kategorie: "CURL", name: null })).toBe("CURL/");
    expect(garminSchluessel({ kategorie: null, name: null })).toBeNull();
    expect(garminSchluessel(null)).toBeNull();
  });
});
