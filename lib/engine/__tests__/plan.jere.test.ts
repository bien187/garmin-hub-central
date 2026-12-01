import { describe, expect, it } from "vitest";
import { erzwingeTaperGrenzen, generiereWochenplan, PlanEinheit, PlanInput } from "../generatoren/zielplan";
import { minutenAusTitel, passtZurRegel } from "../taper";
import { planeVerfuegbarkeit } from "../generatoren/zielplan-verfuegbarkeit";

/**
 * Regeln des Original-Generators, übertragen auf die Jere-Edition
 * (Bodyweight, flexible Tage, EP 14./15.01.2027). Die Jere-spezifischen
 * Regeln (≤ 45 Min, keine Geräte, Zeitfenster, Verpasstes) stehen in
 * jere-plan.test.ts.
 */
const basis: PlanInput = {
  wochenstart: "2026-11-09",
  phaseNr: 1,
  restwochen: 10,
  wochenIndex: 0,
  vorwocheLaufMin: 120,
  tsb: 0,
  acwr: 1.0,
  muscleState: {},
  benchmarks: {
    liegestuetze: 28,
    rumpfSeitlichS: 70,
    rumpfDorsalS: 90,
    alterTage: { liegestuetze: 5, rumpf_seitlich: 5, rumpf_dorsal: 5 },
  },
  readiness: 70,
  paces: null,
  zonen: {
    z2: { von: 137, bis: 152 },
    z4: { von: 168, bis: 183 },
    z5: { von: 183, bis: 197 },
  },
  letztesLastKg: 0,
};

const training = (p: { einheiten: PlanEinheit[] }) => p.einheiten.filter((e) => !["ruhe", "gtg", "ep"].includes(e.typ));

describe("generiereWochenplan (Jere)", () => {
  it("Phase 1: Intervalle, Dauerlauf, Rumpf, Liegestütze — keine Klimmzüge ohne Stange", () => {
    const plan = generiereWochenplan(basis);
    const typen = plan.einheiten.map((e) => e.typ);
    expect(typen).toContain("intervalle");
    expect(typen).toContain("langer_lauf");
    expect(typen).toContain("rumpf");
    expect(typen).toContain("liegestuetze");
    expect(typen).not.toContain("klimmzuege");
    expect(training(plan)).toHaveLength(6);
  });

  it("Phase 2 mit bestätigtem Marschgewicht: Lastmarsch mit +2 kg Progression", () => {
    const plan = generiereWochenplan({
      ...basis,
      wochenstart: "2026-11-23",
      phaseNr: 2,
      letztesLastKg: 8,
      ausruestung: { klimmzugstange: false, erhoehung: false, marschgewichtKg: 20 },
    });
    const last = plan.einheiten.find((e) => e.typ === "lastlauf");
    expect(last).toBeDefined();
    expect(last!.titel).toContain("10 kg");
  });

  it("Marschgewicht ist bei 20 kg bzw. dem verfügbaren Gewicht gedeckelt", () => {
    const voll = generiereWochenplan({ ...basis, phaseNr: 2, letztesLastKg: 20, ausruestung: { klimmzugstange: false, erhoehung: false, marschgewichtKg: 25 } });
    expect(voll.einheiten.find((e) => e.typ === "lastlauf")!.titel).toContain("20 kg");
    const wenig = generiereWochenplan({ ...basis, phaseNr: 2, letztesLastKg: 14, ausruestung: { klimmzugstange: false, erhoehung: false, marschgewichtKg: 12 } });
    expect(wenig.einheiten.find((e) => e.typ === "lastlauf")!.titel).toContain("12 kg");
  });

  it("ohne Marschgewicht: kein Lastmarsch, Lücke wird benannt", () => {
    const plan = generiereWochenplan({ ...basis, phaseNr: 2, letztesLastKg: 8 });
    expect(plan.einheiten.some((e) => e.typ === "lastlauf")).toBe(false);
    expect(plan.hinweise.some((h) => h.includes("kein Marschgewicht"))).toBe(true);
  });

  it("TSB < −20 → eine Einheit weniger, kein harter Lauf", () => {
    const normal = generiereWochenplan(basis);
    const plan = generiereWochenplan({ ...basis, tsb: -25 });
    expect(plan.einheiten.some((e) => e.typ === "intervalle")).toBe(false);
    expect(training(plan).length).toBe(training(normal).length - 1);
    expect(plan.hinweise.some((h) => h.includes("TSB"))).toBe(true);
  });

  it("ACWR > 1.3 → Hinweis und gedeckelter Umfang", () => {
    const plan = generiereWochenplan({ ...basis, acwr: 1.45 });
    expect(plan.hinweise.some((h) => h.includes("ACWR"))).toBe(true);
    expect(training(plan).length).toBeLessThan(training(generiereWochenplan(basis)).length);
  });

  it("Entlastungswoche: 4 Einheiten", () => {
    const plan = generiereWochenplan({ ...basis, entlastung: true });
    expect(plan.hinweise.some((h) => h.includes("Entlastungswoche"))).toBe(true);
    expect(training(plan)).toHaveLength(4);
  });

  it("erschöpfte Beine: kein harter Lauf heute oder morgen", () => {
    const plan = generiereWochenplan({ ...basis, muscleState: { quadrizeps: 75, waden: 40 } });
    const hart = plan.einheiten.find((e) => e.typ === "intervalle");
    expect(hart).toBeDefined();
    expect(hart!.datum >= "2026-11-11").toBe(true);
  });

  it("GtG (Liegestütze) nur bei frischer Brust/Trizeps", () => {
    const frisch = generiereWochenplan(basis);
    expect(frisch.einheiten.some((e) => e.typ === "gtg")).toBe(true);
    const muede = generiereWochenplan({ ...basis, muscleState: { brust: 55 } });
    expect(muede.einheiten.some((e) => e.typ === "gtg")).toBe(false);
  });

  it("Phase 3: Probe-EP nur in der Probe-EP-Woche, aufgeteilt auf zwei Tage", () => {
    const probeWoche = generiereWochenplan({ ...basis, wochenstart: "2026-12-21", phaseNr: 3, restwochen: 4 });
    const teil1 = probeWoche.einheiten.find((e) => e.typ === "probe_ep");
    const teil2 = probeWoche.einheiten.find((e) => e.titel.startsWith("Probe-EP Teil 2"));
    expect(teil1).toBeDefined();
    expect(teil2).toBeDefined();
    expect(teil1!.datum).not.toBe(teil2!.datum);
    const normaleWoche = generiereWochenplan({ ...basis, wochenstart: "2026-12-14", phaseNr: 3, restwochen: 5 });
    expect(normaleWoche.einheiten.some((e) => e.typ === "probe_ep")).toBe(false);
  });

  it("Klimmzug-Trainingslücke wird transparent gemacht", () => {
    const plan = generiereWochenplan(basis);
    const h = plan.hinweise.find((x) => x.startsWith("Klimmzüge:"));
    expect(h).toBeDefined();
    expect(h).toContain("Trainingslücke");
    expect(h).toContain("nicht gemessen");
  });

  it("Rumpf-Zielzeiten steigen Richtung EP-Ziel", () => {
    const frueh = generiereWochenplan(basis); // 10 Restwochen
    const spaet = generiereWochenplan({ ...basis, restwochen: 2 });
    const zielVon = (p: typeof frueh) => {
      const r = p.einheiten.find((e) => e.typ === "rumpf")!;
      return parseInt(r.titel.match(/\((\d+)s/)![1], 10);
    };
    expect(zielVon(spaet)).toBeGreaterThan(zielVon(frueh));
    expect(zielVon(spaet)).toBeLessThanOrEqual(120);
  });
});

describe("Taper ab 01.01.2027 und EP-Einträge", () => {
  const woche = (wochenstart: string, phaseNr: 3 | 4, restwochen: number) =>
    generiereWochenplan({ ...basis, wochenstart, phaseNr, restwochen, wochenIndex: 7 });
  const w1 = woche("2026-12-28", 3, 3);
  const w2 = woche("2027-01-04", 4, 2);
  const w3 = woche("2027-01-11", 4, 1);
  const w4 = woche("2027-01-18", 4, 0);
  const abTaper = [...w1.einheiten, ...w2.einheiten, ...w3.einheiten].filter((e) => e.datum >= "2027-01-01");

  it("am 03.01. steht die letzte Intensität", () => {
    expect(w1.einheiten.find((e) => e.datum === "2027-01-03" && e.typ === "intervalle")?.titel).toContain(
      "Letzte Intensität"
    );
  });

  it("keine Probe-EP, kein Lastmarsch, kein Dauerlauf, kein Benchmark-Test ab 01.01.", () => {
    expect(abTaper.some((e) => ["probe_ep", "lastlauf", "langer_lauf"].includes(e.typ))).toBe(false);
    expect(abTaper.some((e) => /benchmark/i.test(e.titel))).toBe(false);
  });

  it("Tage vor dem Taper bleiben normal geplant", () => {
    const vorher = w1.einheiten.filter((e) => e.datum < "2027-01-01" && e.typ !== "ruhe");
    expect(vorher.length).toBeGreaterThan(0);
    expect(vorher.some((e) => /Taper/.test(e.beschreibung))).toBe(false);
  });

  it("jede Einheit ab 01.01. passt zur Tagesregel", () => {
    for (const e of abTaper) expect(passtZurRegel(e).ok, `${e.datum} ${e.titel}`).toBe(true);
  });

  it("01.–04.01.: Läufe höchstens 45 Min, nur eine Intensität (So 03.01.)", () => {
    const tage = [...w1.einheiten, ...w2.einheiten].filter((e) => e.datum >= "2027-01-01" && e.datum <= "2027-01-04");
    const laeufe = tage.filter((e) => e.struktur?.sport === "laufen");
    expect(laeufe.every((e) => (minutenAusTitel(e.titel) ?? 0) <= 45)).toBe(true);
    const hart = tage.filter((e) => e.typ === "intervalle");
    expect(hart.map((e) => e.datum)).toEqual(["2027-01-03"]);
  });

  it("05.01.: Beine (Körpergewicht), kein Lastmarsch; 06.01.: max. 20 Min Z4", () => {
    const di = w2.einheiten.filter((e) => e.datum === "2027-01-05");
    expect(di.map((e) => e.typ)).toEqual(["kraft"]);
    expect(di[0].titel).toContain("Beine");
    const mi = w2.einheiten.filter((e) => e.datum === "2027-01-06");
    expect(mi).toHaveLength(1);
    const z4S = (mi[0].struktur!.schritte ?? [])
      .filter((s) => s.art === "wiederholung")
      .reduce((sum, s) => sum + (s.wiederholungen ?? 1) * (s.schritte?.find((x) => x.art === "intervall")?.dauerWert ?? 0), 0);
    expect(z4S).toBeLessThanOrEqual(20 * 60);
  });

  it("07.–11.01.: nur Z2 ≤ 30 Min, Rumpf nur am 08.01., keine Beinkraft", () => {
    const tage = w2.einheiten.filter((e) => e.datum >= "2027-01-07").concat(w3.einheiten.filter((e) => e.datum === "2027-01-11"));
    const laeufe = tage.filter((e) => e.struktur?.sport === "laufen");
    expect(laeufe.length).toBeGreaterThan(0);
    expect(laeufe.every((e) => e.typ === "lauf_z2" && (minutenAusTitel(e.titel) ?? 99) <= 30)).toBe(true);
    expect(tage.filter((e) => e.typ === "rumpf").map((e) => e.datum)).toEqual(["2027-01-08"]);
    expect(tage.some((e) => e.typ === "kraft")).toBe(false);
    expect(tage.some((e) => /schwer/i.test(e.titel))).toBe(false);
  });

  it("Woche 11.–17.01. enthält genau je einen EP-Eintrag am 14./15.01. und nichts sonst an diesen Tagen", () => {
    const ep = w3.einheiten.filter((e) => e.typ === "ep");
    expect(ep.map((e) => [e.datum, e.titel])).toEqual([
      ["2027-01-14", "EP – Tag 1"],
      ["2027-01-15", "EP – Tag 2"],
    ]);
    expect(w3.einheiten.filter((e) => e.datum === "2027-01-14" || e.datum === "2027-01-15")).toHaveLength(2);
    expect(ep.every((e) => e.struktur == null)).toBe(true);
  });

  it("12./13.01.: Spazieren bzw. max. 20 Min locker", () => {
    expect(w3.einheiten.filter((e) => e.datum === "2027-01-12").map((e) => e.typ)).toEqual(["ruhe"]);
    const mi = w3.einheiten.filter((e) => e.datum === "2027-01-13");
    expect(mi.every((e) => e.typ === "ruhe" || (minutenAusTitel(e.titel) ?? 99) <= 20)).toBe(true);
  });

  it("nach der EP: Regeneration bis 17.01., danach kein Plan (RS)", () => {
    expect(w3.einheiten.filter((e) => e.datum > "2027-01-15").every((e) => e.typ === "ruhe")).toBe(true);
    expect(w4.einheiten).toHaveLength(0);
    expect(w4.hinweise.some((h) => h.includes("Nach der EP"))).toBe(true);
  });

  it("Taper-Wochen haben Taper-Hinweise statt Pool-Hinweisen", () => {
    expect(w2.hinweise.some((h) => h.startsWith("Taper ab"))).toBe(true);
    expect(w2.hinweise.some((h) => h.startsWith("Klimmzüge:"))).toBe(false);
    expect(w3.hinweise.some((h) => h.includes("EP am Do 14.1."))).toBe(true);
  });

  it("verschobene Einheiten werden nach dem Verteilen erneut gekappt, EP-Tage nicht gesperrt", () => {
    // 06.01. gesperrt → Zieltempo-Lauf rutscht in die Z2-Tage und muss Z2 werden
    const verteilt = planeVerfuegbarkeit(w2, ["2027-01-06"], "2027-01-04");
    const fix = erzwingeTaperGrenzen(verteilt.einheiten, basis.zonen);
    for (const e of fix) expect(passtZurRegel(e).ok, `${e.datum} ${e.titel}`).toBe(true);
    const eineProTag = (es: PlanEinheit[]) => {
      const laeufe = es.filter((e) => e.struktur?.sport === "laufen");
      return new Set(laeufe.map((e) => e.datum)).size === laeufe.length;
    };
    expect(eineProTag(fix)).toBe(true);

    const epGesperrt = planeVerfuegbarkeit(w3, ["2027-01-14"], "2027-01-11");
    expect(epGesperrt.einheiten.filter((e) => e.datum === "2027-01-14").map((e) => e.typ)).toEqual(["ep"]);
  });

  it("erzwingeTaperGrenzen ist idempotent und lässt Tage vor dem Taper in Ruhe", () => {
    const einmal = erzwingeTaperGrenzen(w1.einheiten, basis.zonen);
    expect(erzwingeTaperGrenzen(einmal, basis.zonen)).toEqual(einmal);
    expect(einmal.filter((e) => e.datum < "2027-01-01")).toEqual(w1.einheiten.filter((e) => e.datum < "2027-01-01"));
  });
});
