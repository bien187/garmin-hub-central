import { describe, expect, it } from "vitest";
import { generiereRadWoche, radBlock, standardZeit } from "../generatoren/rad-plan";
import { erkenneRennradMuster } from "../rennrad";
import { istMachbar } from "../bodyweight";
import type { PlanEinheit, PlanInput } from "../generatoren/zielplan";
import { addTage, tageDiff } from "@/lib/format";
import { AUSRUESTUNG_KEINE } from "@/lib/profil-typen";
import { EP_DATUM, EP_TAG_2, PLAN_START } from "@/lib/ep/konstanten";

const radZonen = {
  z1: { von: 100, bis: 120 },
  z2: { von: 120, bis: 140 },
  z3: { von: 140, bis: 155 },
  z4: { von: 155, bis: 168 },
  z5: { von: 168, bis: 190 },
};
const fahrten = Array.from({ length: 8 }, (_, w) => addTage("2026-11-16", -7 * (w + 1))).flatMap((m) => [
  { datum: addTage(m, 1), dauerS: 65 * 60 },
  { datum: addTage(m, 5), dauerS: 130 * 60 },
]);
const muster = erkenneRennradMuster(fahrten, "2026-11-16")!;

function woche(montag: string, over: Partial<PlanInput> = {}): PlanInput {
  return {
    wochenstart: montag,
    phaseNr: 1,
    restwochen: 5,
    wochenIndex: 0,
    vorwocheLaufMin: 60,
    tsb: 0,
    acwr: 1,
    muscleState: {},
    benchmarks: {},
    readiness: 70,
    paces: null,
    zonen: { z2: { von: 137, bis: 152 }, z4: { von: 168, bis: 183 }, z5: { von: 183, bis: 197 } },
    letztesLastKg: 0,
    radZonen,
    ftpW: null,
    rennrad: { muster, z2: radZonen.z2 },
    ...over,
  };
}
const WOCHEN = Array.from({ length: 13 }, (_, i) => addTage(PLAN_START, i * 7)); // bis Anfang Februar
const training = (es: PlanEinheit[]) => es.filter((e) => !["ruhe", "gtg", "ep"].includes(e.typ));
const hart = (e: PlanEinheit) => e.typ === "rad_intervalle";

describe("Rennrad-Plan: Blöcke und Aufbau", () => {
  it("4-Wochen-Blöcke: 3 Aufbau, 1 Entlastung", () => {
    expect([0, 1, 2, 3, 4].map((i) => radBlock(addTage(PLAN_START, i * 7)).woche)).toEqual([1, 2, 3, 4, 1]);
    expect(radBlock(addTage(PLAN_START, 21)).entlastung).toBe(true);
  });

  it("Aufbauwoche: 2 Rad-Qualitätseinheiten, lange Ausfahrt, Grundlage, Ergänzung", () => {
    const t = training(generiereRadWoche(woche(PLAN_START)).einheiten);
    expect(t.filter(hart)).toHaveLength(2);
    expect(t.some((e) => /Lange Ausfahrt/.test(e.titel))).toBe(true);
    expect(t.some((e) => /Grundlage/.test(e.titel))).toBe(true);
    expect(t.some((e) => e.typ === "kraft" || e.typ === "rumpf" || e.typ === "lauf_z2")).toBe(true);
    expect(t.length).toBeGreaterThanOrEqual(5);
  });

  it("Entlastungswoche: 4 Einheiten, nur eine Qualitätseinheit, verkürzt", () => {
    const p = generiereRadWoche(woche(addTage(PLAN_START, 21)));
    const t = training(p.einheiten);
    expect(t).toHaveLength(4);
    expect(t.filter(hart)).toHaveLength(1);
  });

  it("Intervall-Arten wechseln wöchentlich (VO2max/Sprints ↔ Schwelle/Sweet Spot)", () => {
    const titel = (m: string) => training(generiereRadWoche(woche(m, { rennrad: null })).einheiten).filter(hart).map((e) => e.titel.split(" ")[1]).sort();
    expect(titel(PLAN_START)).toEqual(["Sprints", "VO2max"]);
    expect(titel(addTage(PLAN_START, 7))).toEqual(["Schwelle", "Sweet"]);
  });
});

describe("Rennrad-Plan: Schutzregeln", () => {
  it("max. eine Einheit pro Tag, harte Einheiten ≥ 48 h, max. 3 Tage am Stück — alle Wochen", () => {
    for (const m of WOCHEN) {
      for (const over of [{}, { rennrad: null }, { verfuegbarMin: { [m]: 0, [addTage(m, 2)]: 0 } }, { tsb: -25 }]) {
        const t = training(generiereRadWoche(woche(m, over)).einheiten);
        const tage = t.map((e) => e.datum);
        expect(new Set(tage).size, m).toBe(tage.length);
        const h = t.filter(hart).map((e) => e.datum).sort();
        for (let i = 1; i < h.length; i++) expect(tageDiff(h[i - 1], h[i]), m).toBeGreaterThanOrEqual(2);
        const set = new Set(tage);
        for (const d of tage) {
          let n = 1;
          for (let x = addTage(d, 1); set.has(x); x = addTage(x, 1)) n++;
          expect(n, `${m} ${d}`).toBeLessThanOrEqual(3);
        }
      }
    }
  });

  it("Gegenprobe: nur zwei freie Folgetage → höchstens eine harte Einheit", () => {
    const m = addTage(PLAN_START, 7);
    const fenster = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [addTage(m, i), i < 2 ? 90 : 0]));
    const t = training(generiereRadWoche(woche(m, { verfuegbarMin: fenster })).einheiten);
    expect(t.filter(hart).length).toBeLessThanOrEqual(1);
  });

  it("keine feste Dauergrenze: Dauer folgt dem Zeitfenster", () => {
    const m = PLAN_START;
    const p = generiereRadWoche(woche(m, { verfuegbarMin: Object.fromEntries(Array.from({ length: 7 }, (_, i) => [addTage(m, i), 180])) }));
    const lang = p.einheiten.find((e) => /Lange Ausfahrt/.test(e.titel))!;
    expect(lang.struktur!.dauerMin).toBeGreaterThan(150);
    for (const e of training(p.einheiten)) expect(e.struktur?.dauerMin ?? 0, e.titel).toBeLessThanOrEqual(180);
    // knappes Fenster: Einheit passt hinein
    const knapp = generiereRadWoche(woche(m, { verfuegbarMin: Object.fromEntries(Array.from({ length: 7 }, (_, i) => [addTage(m, i), 50])) }));
    for (const e of training(knapp.einheiten)) expect(e.struktur?.dauerMin ?? 0, e.titel).toBeLessThanOrEqual(50);
  });

  it("Standard-Zeitfenster: Mo–Fr 60, Sa/So 120 Min", () => {
    expect(standardZeit("2026-11-16")).toBe(60);
    expect(standardZeit("2026-11-21")).toBe(120);
  });

  it("Ampel rot heute: nichts; gelb: nichts Hartes heute", () => {
    const m = addTage(PLAN_START, 7);
    const rot = generiereRadWoche(woche(m, { heute: m, readinessAmpel: "rot" }));
    expect(training(rot.einheiten).some((e) => e.datum === m)).toBe(false);
    const gelb = generiereRadWoche(woche(m, { heute: m, readinessAmpel: "gelb" }));
    expect(training(gelb.einheiten).filter((e) => e.datum === m).every((e) => !hart(e))).toBe(true);
  });

  it("verpasste Einheit wird nicht nachgeholt", () => {
    const m = addTage(PLAN_START, 7);
    const voll = generiereRadWoche(woche(m));
    const q = training(voll.einheiten).find(hart)!;
    const morgen = addTage(q.datum, 1);
    const ohne = training(voll.einheiten).filter((e) => e.datum >= morgen).length;
    // wie im Dienst: alle Einträge vor „heute" sind Bestand — erledigt, nur q verpasst
    const bisher = voll.einheiten
      .filter((e) => e.datum < morgen && e.typ !== "ruhe")
      .map((e) => ({ datum: e.datum, typ: e.typ, titel: e.titel, status: e === q ? "verpasst" : "absolviert" }));
    const nach = generiereRadWoche(woche(m, { heute: morgen, bisher }));
    expect(training(nach.einheiten).length).toBeLessThanOrEqual(ohne);
    expect(nach.hinweise.some((h) => h.includes("verpasst"))).toBe(true);
  });

  it("keine Geräte: Kraft-Ergänzungen nur mit Körpergewicht", () => {
    for (const m of WOCHEN) {
      for (const e of generiereRadWoche(woche(m)).einheiten) {
        for (const u of e.struktur?.uebungen ?? []) expect(istMachbar(u.uebungId!, AUSRUESTUNG_KEINE), u.name).toBe(true);
      }
    }
  });
});

describe("Rennrad-Plan: Gewohnheit, EP im Hintergrund", () => {
  it("lange Ausfahrt auf Jeres langen Tag (Sa), Rad bevorzugt an Rad-Tagen", () => {
    const p = generiereRadWoche(woche(PLAN_START));
    const lang = p.einheiten.find((e) => /Lange Ausfahrt/.test(e.titel))!;
    expect(lang.datum).toBe("2026-11-14");
    const di = p.einheiten.find((e) => e.datum === "2026-11-10")!;
    expect(di.struktur?.sport).toBe("rad");
  });

  it("EP-Tage fix; zwei Tage davor und der Tag danach nichts Hartes; kein Taper", () => {
    const p = generiereRadWoche(woche("2027-01-11"));
    expect(p.einheiten.filter((e) => e.typ === "ep").map((e) => e.datum)).toEqual([EP_DATUM, EP_TAG_2]);
    for (const d of [addTage(EP_DATUM, -2), addTage(EP_DATUM, -1), addTage(EP_TAG_2, 1)]) {
      expect(p.einheiten.filter((e) => e.datum === d).some(hart), d).toBe(false);
    }
    // nach der EP geht der Plan weiter (keine EP-Ausrichtung mehr)
    expect(training(generiereRadWoche(woche("2027-01-25")).einheiten).length).toBeGreaterThan(3);
  });

  it("FTP: Watt-Ziele nur mit Eintrag", () => {
    const ohne = generiereRadWoche(woche(PLAN_START));
    expect(ohne.hinweise.some((h) => h.includes("Keine FTP"))).toBe(true);
    const mit = generiereRadWoche(woche(PLAN_START, { ftpW: 250 }));
    expect(mit.hinweise.some((h) => h.includes("Keine FTP"))).toBe(false);
    expect(JSON.stringify(training(mit.einheiten).filter(hart).map((e) => e.struktur))).toContain('"watt"');
  });
});
