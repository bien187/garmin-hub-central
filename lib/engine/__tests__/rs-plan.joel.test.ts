// Joëls Original-Tests (garmin-hub-joel 2b0cf79, lib/engine/__tests__/plan.test.ts) gegen den übernommenen Generator rs-gym
import { describe, expect, it } from "vitest";
import { alternativeFuer, generiereWochenplan, paceOrientierung, PlanInput, verteileTage } from "../generatoren/rs-gym";
import { Vertraeglichkeit } from "../rs/vertraeglichkeit";
import { BESTEHEND_DONNERSTAG, BESTEHEND_MONTAG, uebung } from "../rs/uebungen";

const GRUEN: Vertraeglichkeit = {
  stufe: "gruen",
  steigernErlaubt: true,
  laufenErlaubt: true,
  medizinischAbklaeren: false,
  hinweise: [],
  maxIntensitaet7: 0,
};
const GELB: Vertraeglichkeit = { ...GRUEN, stufe: "gelb", steigernErlaubt: false, hinweise: ["Umfang halten"] };
const ROT: Vertraeglichkeit = {
  ...GRUEN,
  stufe: "rot",
  steigernErlaubt: false,
  laufenErlaubt: false,
  medizinischAbklaeren: true,
  hinweise: ["Warnsignal"],
};

const basis: PlanInput = {
  wochenstart: "2026-11-16", // Montag, Phase 1
  vorwocheLaufMin: 0,
  vorwocheGehMin: 0,
  vorwocheRucksackKg: 0,
  laufVertragenWochen: 0,
  tsb: 0,
  acwr: 1.0,
  muscleState: {},
  readiness: 70,
  zonen: {
    z1: { von: 126, bis: 139 },
    z2: { von: 139, bis: 153 },
    z3: { von: 153, bis: 167 },
  },
  paceRefSKm: null,
  vertraeglichkeit: GRUEN,
  gymTage: [0, 3],
  wochenBudgetMin: 420,
};

/** Wochentag-Index (0 = Mo) eines ISO-Datums relativ zum Wochenstart */
const tagIndex = (datum: string, wochenstart = basis.wochenstart) =>
  Math.round(
    (new Date(datum + "T12:00:00").getTime() - new Date(wochenstart + "T12:00:00").getTime()) / 86_400_000
  );

describe("verteileTage", () => {
  it("legt die Standardwoche Mo–So wie vorgegeben", () => {
    const v = verteileTage([0, 3]);
    expect(v.gymA).toBe(0);
    expect(v.gymB).toBe(3);
    expect(v.mobilityA).toBe(1);
    expect(v.gaTag).toBe(2);
    expect(v.mobilityB).toBe(4);
    expect(v.laufTag).toBe(5);
    expect(v.gehTag).toBe(6);
    expect(v.ruheTage).toEqual([]);
  });

  it("weicht aus, wenn die Gym-Tage anders liegen — jeder Tag nur einmal", () => {
    const v = verteileTage([1, 4]);
    const tage = [v.gymA, v.gymB, v.mobilityA, v.gaTag, v.mobilityB, v.laufTag, v.gehTag];
    expect(new Set(tage).size).toBe(7);
    expect(v.gymA).toBe(1);
    expect(v.gymB).toBe(4);
  });
});

describe("generiereWochenplan — bestehende Oberkörpereinheiten", () => {
  const plan = generiereWochenplan(basis);
  const fest = plan.einheiten.filter((e) => e.fest);

  it("legt genau zwei feste Einheiten an: Montag und Donnerstag", () => {
    expect(fest).toHaveLength(2);
    expect(fest.map((e) => tagIndex(e.datum))).toEqual([0, 3]);
    expect(fest.every((e) => e.typ === "kraft_gym")).toBe(true);
  });

  it("übernimmt Übungen und Reihenfolge exakt und gibt keine Dosis vor", () => {
    const [mo, don] = fest;
    expect(mo.struktur?.uebungen?.map((u) => u.uebungId)).toEqual(BESTEHEND_MONTAG);
    expect(don.struktur?.uebungen?.map((u) => u.uebungId)).toEqual(BESTEHEND_DONNERSTAG);
    for (const u of [...(mo.struktur?.uebungen ?? []), ...(don.struktur?.uebungen ?? [])]) {
      expect(u.bestehend).toBe(true);
      expect(u.saetze).toBe(0);
      expect(u.wdh).toBeUndefined();
      expect(u.wdhVon).toBeUndefined();
      expect(u.gewichtKg).toBeUndefined();
    }
  });

  it("nennt die Übungen beim Namen aus der Vorgabe", () => {
    const namen = fest.flatMap((e) => e.struktur?.uebungen?.map((u) => u.name) ?? []);
    expect(namen).toContain("Preacher Curls");
    expect(namen).toContain("Latzug am Kabelturm"); // statt Klimmzüge (Fragebogen 14.12.2026)
    expect(namen).not.toContain("Unterstützte Klimmzüge mit Gummiband");
    expect(namen).toContain("Trizeps Pushdown am Kabelturm");
  });

  it("bleibt in jeder Phase und bei Beschwerden unverändert", () => {
    for (const wochenstart of ["2026-11-16", "2026-12-07", "2027-01-04", "2027-02-01", "2027-02-08"]) {
      for (const v of [GRUEN, GELB, ROT]) {
        const p = generiereWochenplan({ ...basis, wochenstart, vertraeglichkeit: v });
        const f = p.einheiten.filter((e) => e.fest);
        expect(f).toHaveLength(2);
        expect(f[0].struktur?.uebungen?.map((u) => u.uebungId)).toEqual(BESTEHEND_MONTAG);
        expect(f[1].struktur?.uebungen?.map((u) => u.uebungId)).toEqual(BESTEHEND_DONNERSTAG);
      }
    }
  });
});

describe("generiereWochenplan — Wochenstruktur", () => {
  const plan = generiereWochenplan(basis);
  const amTag = (i: number) => plan.einheiten.filter((e) => tagIndex(e.datum) === i);

  it("ergänzt montags das Beinmodul als eigene Einheit", () => {
    const beine = amTag(0).find((e) => e.typ === "beine");
    expect(beine).toBeDefined();
    expect(beine?.fest).toBeFalsy();
    expect(beine?.struktur?.uebungen?.map((u) => u.uebungId)).toEqual([
      "beinpresse",
      "leg_curl",
      "leg_extension",
      "wadenheben",
    ]);
  });

  it("hält die Wiederholungsbereiche des Beinmoduls ein", () => {
    const u = amTag(0).find((e) => e.typ === "beine")!.struktur!.uebungen!;
    expect([u[0].wdhVon, u[0].wdhBis]).toEqual([8, 12]);
    expect([u[1].wdhVon, u[1].wdhBis]).toEqual([10, 12]);
    expect([u[2].wdhVon, u[2].wdhBis]).toEqual([10, 15]);
    expect([u[3].wdhVon, u[3].wdhBis]).toEqual([12, 15]);
    // Ab Phase 2 volle Satzzahl 3/3/2/2
    const p2 = generiereWochenplan({ ...basis, wochenstart: "2026-12-07" });
    const u2 = p2.einheiten.find((e) => e.typ === "beine")!.struktur!.uebungen!;
    expect(u2.map((x) => x.saetze)).toEqual([3, 3, 2, 2]);
  });

  it("plant Di/Fr Mobility 10–15 Min, Mi Ausdauer 35–45 Min, Sa Lauf 30–40 Min, So Wandern ab 60 Min", () => {
    expect(amTag(1)[0].typ).toBe("mobility");
    expect(amTag(4)[0].typ).toBe("mobility");
    for (const e of [amTag(1)[0], amTag(4)[0]]) {
      expect(e.dauerMin).toBeGreaterThanOrEqual(10);
      expect(e.dauerMin).toBeLessThanOrEqual(15);
    }
    expect(amTag(2)[0].typ).toBe("ausdauer_ga");
    expect(amTag(2)[0].dauerMin).toBeGreaterThanOrEqual(35);
    expect(amTag(2)[0].dauerMin).toBeLessThanOrEqual(45);
    expect(["run_walk", "lauf_z2"]).toContain(amTag(5)[0].typ);
    expect(amTag(5)[0].dauerMin).toBeGreaterThanOrEqual(30);
    expect(amTag(5)[0].dauerMin).toBeLessThanOrEqual(40);
    expect(amTag(6)[0].typ).toBe("wandern");
    expect(amTag(6)[0].dauerMin).toBeGreaterThanOrEqual(60);
    expect(amTag(6)[0].rucksackKg).toBe(0);
  });

  it("enthält die Rumpfübungen Dead Bug, Bird Dog, Pallof Press und Seitstütz", () => {
    const ids = plan.einheiten
      .filter((e) => e.typ === "mobility")
      .flatMap((e) => e.struktur?.uebungen?.map((u) => u.uebungId) ?? []);
    for (const id of ["dead_bug", "bird_dog", "pallof_press", "seitstuetz"]) expect(ids).toContain(id);
  });

  it("behält alle vier Rumpfübungen auch bei der kürzesten Mobility-Dauer (ohne Steigerung, jede Phase)", () => {
    // Die Startwoche (ab Mi, 11.11.) hat noch keinen Dienstag und fehlt deshalb hier.
    for (const wochenstart of ["2026-11-16", "2026-12-07", "2027-01-04", "2027-02-01", "2027-02-08"]) {
      const p = generiereWochenplan({ ...basis, wochenstart, vertraeglichkeit: GELB });
      const ids = p.einheiten
        .filter((e) => e.typ === "mobility")
        .flatMap((e) => e.struktur?.uebungen?.map((u) => u.uebungId) ?? []);
      for (const id of ["dead_bug", "bird_dog", "pallof_press", "seitstuetz"]) {
        expect(ids, `${id} fehlt in Woche ${wochenstart}`).toContain(id);
      }
    }
  });

  it("verweist in Mobility-Einheiten nur auf Übungen mit Animation", () => {
    for (const e of plan.einheiten.filter((x) => x.typ === "mobility")) {
      for (const u of e.struktur!.uebungen!) {
        expect(uebung(u.uebungId!)?.animation).toBeDefined();
      }
    }
  });

  it("steuert den Lauf über Herzfrequenz und erfindet keine Pace", () => {
    const lauf = amTag(5)[0];
    const ziele = lauf.struktur!.ziele!;
    expect(ziele[0].wert).toContain("139–153");
    expect(ziele.some((z) => z.label === "Pace (Orientierung)")).toBe(false);
    expect(JSON.stringify(lauf.struktur)).not.toContain('"typ":"pace"');
  });

  it("zeigt eine Pace-Orientierung nur aus gemessenen Daten", () => {
    const p = generiereWochenplan({ ...basis, paceRefSKm: 510 });
    const ziele = p.einheiten.find((e) => e.typ === "run_walk")!.struktur!.ziele!;
    const pace = ziele.find((z) => z.label === "Pace (Orientierung)");
    expect(pace?.wert).toContain("9:11");
    expect(pace?.wert).toContain("7:49");
  });
});

describe("paceOrientierung", () => {
  it("liefert null ohne oder mit unplausiblen Daten", () => {
    expect(paceOrientierung(null)).toBeNull();
    expect(paceOrientierung(60)).toBeNull();
    expect(paceOrientierung(5000)).toBeNull();
  });
  it("gibt ±8 % um die gemessene Pace", () => {
    expect(paceOrientierung(500)).toEqual({ von: 540, bis: 460 });
  });
});

describe("generiereWochenplan — Phasen und Progression", () => {
  it("ordnet die Wochen den fünf Phasen zu", () => {
    const nr = (w: string) => generiereWochenplan({ ...basis, wochenstart: w }).phase.nr;
    expect(nr("2026-11-16")).toBe(1);
    expect(nr("2026-11-30")).toBe(2);
    expect(nr("2026-12-21")).toBe(3);
    expect(nr("2027-01-25")).toBe(4);
    expect(nr("2027-02-08")).toBe(5);
  });

  it("steigert nicht allein wegen des Datums: bei Gelb bleibt der Umfang am unteren Rand", () => {
    const spaet = "2026-12-14"; // Ende Phase 2
    const gruen = generiereWochenplan({ ...basis, wochenstart: spaet });
    const gelb = generiereWochenplan({ ...basis, wochenstart: spaet, vertraeglichkeit: GELB });
    const geh = (p: typeof gruen) => p.einheiten.find((e) => e.typ === "wandern")!.dauerMin;
    expect(geh(gelb)).toBe(75);
    expect(geh(gruen)).toBeGreaterThan(geh(gelb));
  });

  it("deckelt den Lauf auf +10 % und das Gehen auf +15 % der Vorwoche", () => {
    const p = generiereWochenplan({
      ...basis,
      wochenstart: "2027-01-18",
      vorwocheLaufMin: 35,
      vorwocheGehMin: 90,
    });
    expect(p.einheiten.find((e) => e.typ === "lauf_z2")!.dauerMin).toBeLessThanOrEqual(40);
    expect(p.einheiten.find((e) => e.typ === "wandern")!.dauerMin).toBeLessThanOrEqual(105);
  });

  it("trägt in Phase 1 nie einen Rucksack und später höchstens 5 kg", () => {
    const p1 = generiereWochenplan({ ...basis, vorwocheGehMin: 60 });
    expect(p1.einheiten.find((e) => e.typ === "wandern")!.rucksackKg).toBe(0);
    for (const w of ["2026-12-07", "2027-01-04", "2027-02-01"]) {
      const p = generiereWochenplan({ ...basis, wochenstart: w, vorwocheGehMin: 120, vorwocheRucksackKg: 5 });
      expect(p.einheiten.find((e) => e.typ === "wandern")!.rucksackKg).toBeLessThanOrEqual(5);
    }
  });

  it("erhöht nie Dauer und Rucksack in derselben Woche", () => {
    for (const w of ["2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21", "2027-01-04", "2027-01-18"]) {
      for (const vorGeh of [60, 75, 90, 105, 120]) {
        for (const vorKg of [0, 2, 3, 4]) {
          const p = generiereWochenplan({ ...basis, wochenstart: w, vorwocheGehMin: vorGeh, vorwocheRucksackKg: vorKg });
          const wandern = p.einheiten.find((e) => e.typ === "wandern")!;
          const dauerHoch = wandern.dauerMin > vorGeh;
          const kgHoch = (wandern.rucksackKg ?? 0) > vorKg;
          expect(dauerHoch && kgHoch).toBe(false);
        }
      }
    }
  });

  it("beginnt die Rucksacklast mit 2 kg", () => {
    const p = generiereWochenplan({ ...basis, wochenstart: "2026-11-30", vorwocheGehMin: 75, vorwocheRucksackKg: 0 });
    const w = p.einheiten.find((e) => e.typ === "wandern")!;
    expect(w.dauerMin).toBe(75);
    expect(w.rucksackKg).toBe(2);
  });

  it("plant eine zweite Laufeinheit erst ab Phase 3 und nur bei drei vertragenen Wochen", () => {
    const laeufe = (p: ReturnType<typeof generiereWochenplan>) =>
      p.einheiten.filter((e) => e.typ === "lauf_z2" || e.typ === "run_walk").length;
    expect(laeufe(generiereWochenplan({ ...basis, wochenstart: "2026-12-07", laufVertragenWochen: 4 }))).toBe(1);
    expect(laeufe(generiereWochenplan({ ...basis, wochenstart: "2027-01-04", laufVertragenWochen: 2 }))).toBe(1);
    expect(laeufe(generiereWochenplan({ ...basis, wochenstart: "2027-01-04", laufVertragenWochen: 3 }))).toBe(2);
    expect(
      laeufe(generiereWochenplan({ ...basis, wochenstart: "2027-01-04", laufVertragenWochen: 3, vertraeglichkeit: GELB }))
    ).toBe(1);
  });

  it("entlastet in Phase 5: kürzer, ohne Rucksack, ohne Beinmodul", () => {
    const p = generiereWochenplan({ ...basis, wochenstart: "2027-02-08", vorwocheRucksackKg: 5, vorwocheGehMin: 120 });
    expect(p.einheiten.some((e) => e.typ === "beine")).toBe(false);
    const w = p.einheiten.find((e) => e.typ === "wandern")!;
    expect(w.rucksackKg).toBe(0);
    expect(w.dauerMin).toBeLessThanOrEqual(60);
  });
});

describe("generiereWochenplan — Beschwerden und Belastung", () => {
  it("ersetzt den Lauf bei Rot durch eine gelenkschonende Einheit und weist auf Abklärung hin", () => {
    const p = generiereWochenplan({ ...basis, vertraeglichkeit: ROT });
    expect(p.einheiten.some((e) => e.typ === "run_walk" || e.typ === "lauf_z2")).toBe(false);
    expect(p.einheiten.some((e) => e.typ === "alternativ")).toBe(true);
    expect(p.hinweise.join(" ")).toContain("abklären");
    expect(p.einheiten.find((e) => e.typ === "wandern")!.rucksackKg).toBe(0);
  });

  it("stellt bei stark belasteten Beinen auf gelenkschonend um", () => {
    const p = generiereWochenplan({ ...basis, muscleState: { waden: 70 } });
    expect(p.einheiten.some((e) => e.typ === "alternativ")).toBe(true);
  });

  it("steigert bei ACWR über 1.3 nicht", () => {
    const p = generiereWochenplan({ ...basis, wochenstart: "2026-12-14", acwr: 1.45 });
    expect(p.einheiten.find((e) => e.typ === "wandern")!.dauerMin).toBe(75);
    expect(p.hinweise.join(" ")).toContain("ACWR");
  });

  it("kürzt die Ausdauereinheit bei tiefem TSB", () => {
    const p = generiereWochenplan({ ...basis, tsb: -25 });
    expect(p.einheiten.find((e) => e.typ === "ausdauer_ga")!.dauerMin).toBeLessThan(35);
  });
});

describe("alternativeFuer", () => {
  const zonen = basis.zonen;
  const plan = generiereWochenplan(basis);

  it("baut feste Einheiten nie um — gleiche Übungen, nur leichter", () => {
    const fest = plan.einheiten.find((e) => e.fest)!;
    const alt = alternativeFuer(fest, "reduziert", zonen)!;
    expect(alt.fest).toBe(true);
    expect(alt.typ).toBe("kraft_gym");
    expect(alt.struktur?.uebungen?.map((u) => u.uebungId)).toEqual(BESTEHEND_MONTAG);
  });

  it("macht aus einem Lauf eine gelenkschonende Einheit gleicher Dauer", () => {
    const lauf = plan.einheiten.find((e) => e.typ === "run_walk")!;
    const alt = alternativeFuer(lauf, "alternativ", zonen)!;
    expect(alt.typ).toBe("alternativ");
    expect(alt.dauerMin).toBe(lauf.dauerMin);
    expect(alt.struktur?.sport).toBe("ausdauer");
  });

  it("kürzt bei «reduziert» und nimmt beim Wandern den Rucksack weg", () => {
    const alt = alternativeFuer(
      { datum: "2027-01-10", typ: "wandern", titel: "Wandern 100 Min · Rucksack 4 kg", dauerMin: 100 },
      "reduziert",
      zonen
    )!;
    expect(alt.dauerMin).toBe(70);
    expect(alt.rucksackKg).toBe(0);
  });

  it("liefert für Ruhetage keine Alternative und kann einen Ruhetag einschieben", () => {
    expect(alternativeFuer({ datum: "2026-11-20", typ: "ruhe", titel: "Ruhetag", dauerMin: 0 }, "ruhe", zonen)).toBeNull();
    const lauf = plan.einheiten.find((e) => e.typ === "run_walk")!;
    expect(alternativeFuer(lauf, "ruhe", zonen)?.typ).toBe("ruhe");
  });
});

describe("Trainingszeitraum", () => {
  it("plant in der Startwoche nichts vor dem 11.11.2026", () => {
    const p = generiereWochenplan({ ...basis, wochenstart: "2026-11-09" });
    expect(p.einheiten.length).toBeGreaterThan(0);
    expect(p.einheiten.every((e) => e.datum >= "2026-11-11")).toBe(true);
    // Donnerstag bleibt die bestehende Rücken-/Trizeps-Einheit
    expect(p.einheiten.find((e) => e.datum === "2026-11-12")?.fest).toBe(true);
    expect(p.hinweise.some((h) => h.includes("Startwoche"))).toBe(true);
    expect(p.geplanteMin).toBe(p.einheiten.reduce((s, e) => s + e.dauerMin, 0));
  });

  it("plant ab dem RS-Eintritt (15.02.2027) nichts mehr", () => {
    const p = generiereWochenplan({ ...basis, wochenstart: "2027-02-15" });
    expect(p.einheiten).toHaveLength(0);
  });
});
