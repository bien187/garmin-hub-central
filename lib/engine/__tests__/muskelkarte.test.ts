import { describe, expect, it } from "vitest";
import {
  ausdauerArt,
  belastbarInStunden,
  hatErkannteSaetze,
  kalibrierungAus,
  kraftSatzAusZeile,
  lastenAusAusdauer,
  lastenAusKraft,
  lastenAusLauf,
  lastenAusPlan,
  lastenKrafteinheit,
  mappeGarminUebung,
  MUSKELGRUPPEN,
  quelleKrafteinheit,
  restErschoepfung,
  STANDARD_KALIBRIERUNG,
  tauAusErholungstagen,
  type PlanUebung,
} from "../muscle";
import { istMitZusatzlast, muskelLastenAktivitaet, type AktivitaetFuerMuskeln } from "../muskel-aktivitaet";
import { MUSKEL_IDS } from "@/config/athletes/schema";

/**
 * Muskelkarte (Überarbeitung 12/2026): getrennte Rückenregionen, Sätze ohne
 * gezählte Wiederholungen, Plan als Ersatz, Ausdauer je Sportart,
 * Kalibrierung je Athlet und „belastbar in" mit derselben Formel wie die Karte.
 */

const H = 3_600_000;
const zeile = (uebungName: string, garminName: string | null, wdh: number | null, gewichtKg: number | null, dauerS?: number) =>
  kraftSatzAusZeile({ uebungName, garminName, saetze: 1, wdh, gewichtKg, dauerS });
const mal = <T,>(n: number, x: T) => Array.from({ length: n }, () => x);

describe("Konfiguration", () => {
  it("MUSKEL_IDS im Schema entsprechen den Muskelgruppen der Engine", () => {
    expect([...MUSKEL_IDS].sort()).toEqual(MUSKELGRUPPEN.map((m) => m.id).sort());
  });

  it("Erholungstage → τ: eine harte Einheit (100 %) ist nach X Tagen bei 20 %", () => {
    const tau = tauAusErholungstagen(2);
    expect(100 * Math.exp(-48 / (1.3 * tau))).toBeCloseTo(20, 5);
  });

  it("kalibrierungAus: fehlende Werte = Standard", () => {
    expect(kalibrierungAus({ referenzSaetze: null, erholungTage: {} })).toEqual(STANDARD_KALIBRIERUNG);
    expect(kalibrierungAus(undefined)).toEqual(STANDARD_KALIBRIERUNG);
    const k = kalibrierungAus({ referenzSaetze: 6, erholungTage: { brust: 2 } });
    expect(k.referenzSaetze).toBe(6);
    expect(k.tauH.brust).toBeCloseTo(tauAusErholungstagen(2), 5);
    expect(k.tauH.waden).toBe(STANDARD_KALIBRIERUNG.tauH.waden);
  });

  it("schnellere Erholung (kleineres τ) wirkt in Karte und „belastbar in“", () => {
    const k = kalibrierungAus({ referenzSaetze: null, erholungTage: { oberer_ruecken_lat: 2 } });
    const jetzt = Date.UTC(2026, 11, 14, 20);
    const e = [{ zeitpunktMs: jetzt, lasten: { oberer_ruecken_lat: 99 } }];
    expect(belastbarInStunden(e, jetzt, k).oberer_ruecken_lat).toBe(48);
    expect(restErschoepfung(e, jetzt + 48 * H, k).oberer_ruecken_lat).toBeLessThanOrEqual(20);
    expect(belastbarInStunden(e, jetzt).oberer_ruecken_lat).toBeGreaterThan(48);
  });
});

describe("Rücken: getrennte Regionen", () => {
  it("Rudern trifft Lat UND Mitte oberer Rücken, breiter Griff vor allem die Mitte", () => {
    expect(mappeGarminUebung("SEATED_CABLE_ROW", "ROW").haupt).toEqual(["oberer_ruecken_lat", "ruecken_mitte"]);
    const breit = mappeGarminUebung("WIDE_GRIP_SEATED_CABLE_ROW", "ROW");
    expect(breit.haupt).toEqual(["ruecken_mitte", "hintere_schulter"]);
    expect(breit.neben).toContain("oberer_ruecken_lat");
    expect(mappeGarminUebung("BENT_OVER_ROW", "ROW").neben).toContain("unterer_ruecken");
  });

  it("Reverse Fly, vorgebeugtes Seitheben und Face Pulls → hintere Schulter, nicht Brust", () => {
    for (const [name, kat] of [
      ["REVERSE_FLYE", "FLYE"],
      ["REAR_DELT_FLY", "FLYE"],
      ["BENT_OVER_LATERAL_RAISE", "LATERAL_RAISE"],
      ["FACE_PULL", "ROW"],
    ]) {
      const m = mappeGarminUebung(name, kat);
      expect(m.haupt, name).toContain("hintere_schulter");
      expect(m.haupt, name).not.toContain("brust");
    }
    expect(mappeGarminUebung("DUMBBELL_FLYE", "FLYE").haupt).toEqual(["brust"]);
  });

  it("Garmin-Varianten mit eigenem Namen in einer breiteren Kategorie", () => {
    expect(mappeGarminUebung("CLOSE_GRIP_LAT_PULLDOWN", "PULL_UP")).toEqual(mappeGarminUebung("LAT_PULLDOWN", "PULL_UP"));
    expect(mappeGarminUebung("WEIGHTED_PULL_UP", "PULL_UP").haupt).toContain("bizeps");
    expect(mappeGarminUebung("SMITH_MACHINE_INCLINE_BENCH_PRESS", "BENCH_PRESS").haupt).toEqual(["brust", "schultern"]);
    expect(mappeGarminUebung("DUMBBELL_HAMMER_CURL", "CURL").haupt).toEqual(["bizeps", "unterarme"]);
    expect(mappeGarminUebung("LEG_EXTENSIONS", "SQUAT")).toEqual({ haupt: ["quadrizeps"], neben: [] });
    expect(mappeGarminUebung("SINGLE_LEG_PRESS", "SQUAT").haupt).toEqual(["quadrizeps", "gesaess"]);
  });

  it("Latzug belastet die Mitte oberer Rücken und die hintere Schulter mit", () => {
    const m = mappeGarminUebung("LAT_PULLDOWN", "PULL_UP");
    expect(m.haupt).toEqual(["oberer_ruecken_lat"]);
    expect(m.neben).toEqual(expect.arrayContaining(["ruecken_mitte", "hintere_schulter"]));
  });
});

describe("Sätze", () => {
  it("22 Wiederholungen bis zum Versagen sind ein voller harter Satz", () => {
    const l = (wdh: number) => lastenAusKraft([zeile("PULL_UP", "LAT_PULLDOWN", wdh, 80)], 80).oberer_ruecken_lat;
    expect(l(22)).toBe(l(8));
    expect(l(30)! / l(8)!).toBeCloseTo(0.85, 5);
  });

  it("Satz ohne gezählte Wiederholungen zählt mit Dauer (Maschine), ohne Dauer nicht", () => {
    expect(lastenAusKraft([zeile("CHEST_PRESS", "CHEST_PRESS", 0, 45, 35)], 80).brust).toBeGreaterThan(0);
    expect(lastenAusKraft([zeile("CHEST_PRESS", "CHEST_PRESS", 0, 45, 5)], 80)).toEqual({});
    expect(lastenAusKraft([zeile("CHEST_PRESS", "CHEST_PRESS", 0, 45)], 80)).toEqual({});
    expect(hatErkannteSaetze([zeile("ROW", "SEATED_CABLE_ROW", 0, 70, 40)])).toBe(true);
  });

  it("unbekannte Sätze verteilen sich wie die erkannten statt auf Bauch und unteren Rücken", () => {
    const l = lastenAusKraft(
      [...mal(2, zeile("CURL", "DUMBBELL_BICEPS_CURL", 8, 14)), ...mal(2, zeile("UNKNOWN", "UNKNOWN", 8, 20))],
      80
    );
    expect(l.bizeps).toBeCloseTo(40, 5); // 4 Sätze à 10 (Referenz 10)
    expect(l.bauch ?? 0).toBe(0);
    expect(l.unterer_ruecken ?? 0).toBe(0);
  });

  it("unbekannte Sätze folgen dem Profil der geplanten Einheit, wenn es eines gibt", () => {
    const plan: PlanUebung[] = [{ saetze: 2, haupt: ["trizeps"], neben: [] }];
    const l = lastenKrafteinheit({
      saetze: [zeile("CURL", "DUMBBELL_BICEPS_CURL", 8, 14), zeile("UNKNOWN", "UNKNOWN", 8, 20)],
      template: null,
      trimp: 50,
      koerpergewichtKg: 80,
      plan,
    });
    expect(l.trizeps).toBeCloseTo(10, 5);
    expect(l.bizeps).toBeCloseTo(10, 5);
  });
});

describe("Reihenfolge der Quellen", () => {
  const plan: PlanUebung[] = [{ saetze: 3, haupt: ["quadrizeps"], neben: ["gesaess"] }];
  const basis = { template: null, trimp: 50, koerpergewichtKg: 80 };

  it("Sätze > Vorlage > Plan > Ersatz > Ganzkörper", () => {
    const satz = [zeile("CURL", "DUMBBELL_BICEPS_CURL", 8, 14)];
    expect(quelleKrafteinheit({ ...basis, saetze: satz, plan })).toBe("saetze");
    expect(quelleKrafteinheit({ ...basis, saetze: [], template: "beine", plan })).toBe("vorlage");
    expect(quelleKrafteinheit({ ...basis, saetze: [], plan })).toBe("plan");
    expect(quelleKrafteinheit({ ...basis, saetze: [], ersatz: () => ({}) })).toBe("ersatz");
    expect(quelleKrafteinheit({ ...basis, saetze: [] })).toBe("ganzkoerper");
    expect(quelleKrafteinheit({ ...basis, saetze: [], ganzkoerperErsatz: false })).toBe("keine");
  });

  it("Plan als Ersatz: harte Sätze je Muskel, normiert auf die Referenz", () => {
    expect(lastenKrafteinheit({ ...basis, saetze: [], plan, referenzSaetze: 6 })).toEqual(lastenAusPlan(plan, 6));
    expect(lastenAusPlan(plan, 6).quadrizeps).toBeCloseTo(50, 5);
    expect(lastenAusPlan(plan, 6).gesaess).toBeCloseTo(20, 5);
    expect(lastenAusPlan([{ saetze: 2, haupt: ["bauch"], neben: [], faktor: 0.5 }], 10).bauch).toBeCloseTo(10, 5);
  });
});

describe("Aktivitäten", () => {
  const kal = STANDARD_KALIBRIERUNG;
  const akt = (p: Partial<AktivitaetFuerMuskeln>): AktivitaetFuerMuskeln => ({
    typ: "running",
    name: null,
    distanzM: 10000,
    hmAuf: 50,
    hmAb: 50,
    manualMuscleTemplate: null,
    trimp: 80,
    saetze: [],
    plan: null,
    ...p,
  });
  const lasten = (p: Partial<AktivitaetFuerMuskeln>) => muskelLastenAktivitaet(akt(p), { koerpergewichtKg: 80, kal });

  it("Sportart bestimmt das Profil — nicht mehr jede Aktivität über 500 m als Lauf", () => {
    expect(ausdauerArt("running")).toBe("lauf");
    expect(ausdauerArt("indoor_cycling")).toBe("velo");
    expect(ausdauerArt("resort_skiing_snowboarding_ws")).toBe("ski_alpin");
    expect(ausdauerArt("lap_swimming")).toBe("schwimmen");
    expect(ausdauerArt("hiking")).toBe("gehen");
    expect(ausdauerArt("other")).toBeNull();
    expect(lasten({ typ: "other" })).toEqual({ lasten: {}, quelle: "keine" });
  });

  it("Lauf bleibt wie bisher", () => {
    const r = lasten({});
    expect(r.quelle).toBe("ausdauer");
    expect(r.lasten).toEqual(lastenAusLauf({ trimp: 80, hmAuf: 50, hmAb: 50, distanzM: 10000, mitZusatzlast: false }));
  });

  it("Velo: Oberschenkel vorne vor Waden; Ski alpin: Oberschenkel vorne; Schwimmen: Oberkörper", () => {
    const velo = lasten({ typ: "indoor_cycling", distanzM: 0, hmAuf: 0, hmAb: 0 }).lasten;
    expect(velo.quadrizeps!).toBeGreaterThan(velo.waden ?? 0);
    const ski = lasten({ typ: "resort_skiing_snowboarding_ws", hmAb: 3000 }).lasten;
    expect(ski.quadrizeps!).toBeGreaterThan(ski.waden ?? 0);
    const schwimmen = lasten({ typ: "lap_swimming", distanzM: 2000, hmAuf: 0, hmAb: 0 }).lasten;
    expect(schwimmen.oberer_ruecken_lat!).toBeGreaterThan(schwimmen.quadrizeps ?? 0);
  });

  it("Wanderung mit vielen Höhenmetern belastet mehr als eine flache", () => {
    const flach = lastenAusAusdauer("gehen", { trimp: 60, hmAuf: 50, hmAb: 50, distanzM: 10000, mitZusatzlast: false });
    const berg = lastenAusAusdauer("gehen", { trimp: 60, hmAuf: 1000, hmAb: 1000, distanzM: 10000, mitZusatzlast: false });
    expect(berg.quadrizeps!).toBeGreaterThan(flach.quadrizeps!);
  });

  it("Cardio-Gerät ohne Sätze: keine Ganzkörper-Schätzung; echtes Krafttraining schon", () => {
    expect(lasten({ typ: "indoor_cardio", distanzM: 0 }).quelle).not.toBe("ganzkoerper");
    expect(lasten({ typ: "strength_training", distanzM: 0 }).quelle).toBe("ganzkoerper");
  });

  it("andere Aktivität mit zugeordneter geplanter Einheit (Rumpf-Tag) → Plan", () => {
    const plan: PlanUebung[] = [{ saetze: 2, haupt: ["bauch"], neben: ["seitlicher_rumpf"], faktor: 0.5 }];
    const r = lasten({ typ: "other", distanzM: 0, plan });
    expect(r.quelle).toBe("plan");
    expect(r.lasten.bauch).toBeGreaterThan(0);
  });

  it("Zusatzlast nur bei passenden Namen", () => {
    expect(istMitZusatzlast("Lastlauf 8 kg")).toBe(true);
    expect(istMitZusatzlast("Ruck 12 kg")).toBe(true);
    expect(istMitZusatzlast("Abendlauf")).toBe(false);
    expect(istMitZusatzlast(null)).toBe(false);
  });
});
