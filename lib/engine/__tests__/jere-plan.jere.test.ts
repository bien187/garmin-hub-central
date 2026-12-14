import { describe, expect, it } from "vitest";
import { generiereWochenplan, schluesselVon, type PlanEinheit, type PlanInput } from "../generatoren/zielplan";
import { einheitDauerMin, kraftDauerS, kuerzeKraft, laufDauerS, MAX_EINHEIT_MIN, uebungDauerS } from "../dauer";
import {
  benchmarkTestEinheit,
  beinEinheit,
  BW_UEBUNGEN,
  istMachbar,
  liegestuetzEinheit,
  muskelnDerEinheit,
  rueckenEinheit,
  rumpfEinheit,
} from "../bodyweight";
import { MUSKELGRUPPEN } from "../muscle";
import { bewerteReadiness } from "../readiness";
import { aktuellePhase, istEntlastungswoche, restwochen } from "@/lib/ep/phasen";
import { EP_DATUM, EP_TAG_2, PLAN_START, TAPER_START } from "@/lib/ep/konstanten";
import { addTage, tageDiff } from "@/lib/format";
import { AUSRUESTUNG_KEINE } from "@/lib/profil-typen";

const zonen = { z2: { von: 137, bis: 152 }, z4: { von: 168, bis: 183 }, z5: { von: 183, bis: 197 } };

/** Realistische Woche zwischen PLAN_START und EP, wie plan-service sie aufruft */
function woche(montag: string, over: Partial<PlanInput> = {}): PlanInput {
  return {
    wochenstart: montag,
    phaseNr: aktuellePhase(montag).nr as 1 | 2 | 3 | 4,
    restwochen: restwochen(montag),
    wochenIndex: Math.max(0, Math.floor(tageDiff(PLAN_START, montag) / 7)),
    vorwocheLaufMin: 120,
    tsb: 0,
    acwr: 1,
    muscleState: {},
    benchmarks: {},
    readiness: 70,
    paces: null,
    zonen,
    letztesLastKg: 0,
    entlastung: istEntlastungswoche(montag),
    ...over,
  };
}

const ALLE_WOCHEN = Array.from({ length: 10 }, (_, i) => addTage(PLAN_START, i * 7)); // 09.11.2026 – 11.01.2027
const training = (es: PlanEinheit[]) => es.filter((e) => !["ruhe", "gtg", "ep"].includes(e.typ));

/** Viele Szenarien: Benchmarks, Ermüdung, Readiness, Zeitfenster */
function szenarien(): PlanInput[] {
  const out: PlanInput[] = [];
  for (const m of ALLE_WOCHEN) {
    out.push(woche(m));
    out.push(woche(m, { benchmarks: { liegestuetze: 33, rumpfSeitlichS: 110, rumpfDorsalS: 140, alterTage: { liegestuetze: 2, rumpf_seitlich: 2, rumpf_dorsal: 2 } } }));
    out.push(woche(m, { tsb: -28, acwr: 1.5, muscleState: { brust: 70, quadrizeps: 70 } }));
    out.push(woche(m, { verfuegbarMin: { [m]: 0, [addTage(m, 1)]: 30, [addTage(m, 3)]: 60, [addTage(m, 5)]: 30 } }));
    out.push(woche(m, { readinessAmpel: "rot", heute: addTage(m, 2) }));
  }
  return out;
}

describe("Bodyweight-Bibliothek: keine Geräte", () => {
  it("alle Übungen ohne Gerät sind ohne Ausrüstung machbar; nur Klimmzug & Bulgarian brauchen etwas", () => {
    const mitGeraet = Object.values(BW_UEBUNGEN).filter((u) => u.braucht !== "keine").map((u) => u.id).sort();
    expect(mitGeraet).toEqual(["bulgarian_split_squat", "klimmzug", "negativ_klimmzug"]);
  });

  it("alle Muskel-IDs gehören zur Body-Map (18 Gruppen)", () => {
    const ids = new Set(MUSKELGRUPPEN.map((m) => m.id));
    expect(ids.size).toBe(18); // seit 12/2026 mit hinterer Schulter und Mitte oberer Rücken
    for (const u of Object.values(BW_UEBUNGEN)) for (const m of [...u.haupt, ...u.neben]) expect(ids.has(m), `${u.id}:${m}`).toBe(true);
  });

  it("kein generiertes Workout setzt Ausrüstung voraus (alle Wochen, alle Szenarien)", () => {
    for (const inp of szenarien()) {
      for (const e of generiereWochenplan(inp).einheiten) {
        for (const u of e.struktur?.uebungen ?? []) {
          expect(u.uebungId, `${e.datum} ${e.titel}: ${u.name}`).toBeDefined();
          expect(istMachbar(u.uebungId!, AUSRUESTUNG_KEINE), `${e.datum} ${e.titel}: ${u.name}`).toBe(true);
        }
        expect(e.typ).not.toBe("klimmzuege");
        expect(e.typ).not.toBe("lastlauf");
        expect(e.titel).not.toMatch(/gym|hantel|bank|rucksack|weste/i);
      }
    }
  });

  it("Klimmzüge und Bulgarian Split Squats erscheinen nur mit bestätigter Ausrüstung", () => {
    const ohne = rueckenEinheit(2, AUSRUESTUNG_KEINE, 15);
    expect(ohne.uebungen!.some((u) => u.uebungId === "klimmzug")).toBe(false);
    const mit = rueckenEinheit(2, { ...AUSRUESTUNG_KEINE, klimmzugstange: true }, 15);
    expect(mit.uebungen!.find((u) => u.uebungId === "klimmzug")?.wdh).toBe(8); // 50 % von 15
    expect(beinEinheit(2, AUSRUESTUNG_KEINE).uebungen!.some((u) => u.uebungId === "bulgarian_split_squat")).toBe(false);
    expect(beinEinheit(2, { ...AUSRUESTUNG_KEINE, erhoehung: true }).uebungen!.some((u) => u.uebungId === "bulgarian_split_squat")).toBe(true);
  });

  it("Body-Map: Rumpf-Einheit belastet seitlichen Rumpf und unteren Rücken", () => {
    const m = muskelnDerEinheit(rumpfEinheit({ seitZielS: 80, dorsalZielS: 100, phase: 1 }));
    expect(m.haupt).toContain("seitlicher_rumpf");
    expect(m.haupt).toContain("unterer_ruecken");
  });

  it("Benchmark-Test misst Rumpf seitlich wie die EP auf EINER Seite", () => {
    const t = benchmarkTestEinheit(AUSRUESTUNG_KEINE).uebungen!.find((u) => /TEST Rumpf seitlich/.test(u.name))!;
    expect(t.proSeite).toBeUndefined();
    expect(t.dauerS).toBe(120);
  });

  it("EP-Rumpfübungen laufen im Sekundentakt (Metronom)", () => {
    expect(rumpfEinheit({ seitZielS: 80, dorsalZielS: 100, phase: 2 }).metronom).toBe(true);
    expect(benchmarkTestEinheit(AUSRUESTUNG_KEINE).metronom).toBe(true);
  });
});

describe("Dauer: realistisch und max. 45 Min", () => {
  it("rechnet Arbeit, Pausen, Seitenwechsel und Übungswechsel", () => {
    expect(uebungDauerS({ name: "x", saetze: 3, wdh: 10, sekProWdh: 2, pauseS: 60 })).toBe(3 * 20 + 2 * 60);
    expect(uebungDauerS({ name: "x", saetze: 2, dauerS: 30, proSeite: true, pauseS: 30 })).toBe(2 * 60 + 30);
    expect(
      kraftDauerS([
        { name: "a", saetze: 1, dauerS: 300, pauseS: 0, teil: "warmup" },
        { name: "b", saetze: 2, wdh: 10, pauseS: 60 },
      ])
    ).toBe(300 + (2 * 25 + 60) + 30);
    expect(laufDauerS([{ art: "intervall", dauerTyp: "distanz", dauerWert: 5000 }], 300)).toBe(1500);
  });

  it("kuerzeKraft streicht zuerst den Finisher, dann Sätze — bis die Grenze hält", () => {
    const lang = liegestuetzEinheit({ epMax60s: 30, ausgangswertNormal: 35, phase: 2 }, 60);
    const kurz = kuerzeKraft(lang, 20);
    expect(einheitDauerMin(kurz)!).toBeLessThanOrEqual(20);
    expect(kurz.uebungen!.some((u) => u.teil === "finisher")).toBe(false);
    expect(kurz.uebungen!.some((u) => u.teil === "warmup")).toBe(true);
  });

  it("keine generierte Einheit ist länger als 45 Min, und die gespeicherte Dauer stimmt", () => {
    for (const inp of szenarien()) {
      for (const e of generiereWochenplan(inp).einheiten) {
        if (!e.struktur) continue;
        const min = einheitDauerMin(e.struktur, 360)!;
        expect(min, `${e.datum} ${e.titel}`).toBeLessThanOrEqual(MAX_EINHEIT_MIN);
        expect(e.struktur.dauerMin, `${e.datum} ${e.titel}`).toBe(min);
        const imTitel = e.titel.match(/\((\d{2}) Min\)/)?.[1];
        if (imTitel) expect(Number(imTitel), e.titel).toBeLessThanOrEqual(min + 1);
      }
    }
  });

  it("Einheiten haben Warm-up und Cool-down und liegen vor dem Taper im Bereich 25–45 Min", () => {
    for (const m of ALLE_WOCHEN.filter((w) => addTage(w, 6) < TAPER_START)) {
      for (const e of training(generiereWochenplan(woche(m)).einheiten)) {
        const min = e.struktur!.dauerMin!;
        expect(min, e.titel).toBeGreaterThanOrEqual(25);
        if (e.struktur!.sport === "kraft") {
          expect(e.struktur!.uebungen![0].teil, e.titel).toBe("warmup");
          expect(e.struktur!.uebungen!.at(-1)!.teil, e.titel).toBe("cooldown");
        } else {
          expect(e.struktur!.schritte!.some((s) => s.art === "aufwaermen" || s.notiz?.includes("Z2")), e.titel).toBe(true);
        }
      }
    }
  });

  it("ein 30-Min-Zeitfenster bekommt höchstens eine 30-Min-Einheit", () => {
    const m = "2026-11-23";
    const fenster = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [addTage(m, i), 30]));
    const p = generiereWochenplan(woche(m, { verfuegbarMin: fenster }));
    const t = training(p.einheiten);
    expect(t.length).toBeGreaterThan(0);
    for (const e of t) expect(e.struktur!.dauerMin!, e.titel).toBeLessThanOrEqual(30);
  });
});

describe("Flexible Trainingstage", () => {
  it("es gibt keine fixen Wochentage: andere Zeitfenster → andere Tage", () => {
    const m = "2026-11-23";
    const a = generiereWochenplan(woche(m)).einheiten;
    const b = generiereWochenplan(
      woche(m, { verfuegbarMin: { [m]: 0, [addTage(m, 1)]: 0, [addTage(m, 2)]: 0 } })
    ).einheiten;
    const tage = (es: PlanEinheit[]) => training(es).map((e) => e.datum).join();
    expect(tage(a)).not.toBe(tage(b));
    expect(training(b).every((e) => e.datum >= addTage(m, 3))).toBe(true);
  });

  it("Tage ohne Zeit bekommen nie eine Einheit, sondern «Keine Zeit»", () => {
    const m = "2026-11-30";
    const p = generiereWochenplan(woche(m, { verfuegbarMin: { [addTage(m, 4)]: 0 } }));
    const fr = p.einheiten.filter((e) => e.datum === addTage(m, 4));
    expect(fr.map((e) => [e.typ, e.titel])).toEqual([["ruhe", "Keine Zeit"]]);
  });

  it("harte Einheiten liegen ≥ 48 h auseinander, max. eine Einheit pro Tag, max. 3 Tage am Stück", () => {
    for (const inp of szenarien()) {
      const p = generiereWochenplan(inp);
      if (inp.wochenstart >= TAPER_START) continue;
      const t = training(p.einheiten).filter((e) => e.datum < TAPER_START);
      const tage = t.map((e) => e.datum);
      expect(new Set(tage).size, inp.wochenstart).toBe(tage.length);
      const hart = t.filter((e) => ["intervalle", "lastlauf", "probe_ep"].includes(e.typ) || /benchmark/i.test(e.titel)).map((e) => e.datum).sort();
      for (let i = 1; i < hart.length; i++) expect(tageDiff(hart[i - 1], hart[i]), inp.wochenstart).toBeGreaterThanOrEqual(2);
      const set = new Set(tage);
      for (const d of tage) {
        let n = 1;
        for (let x = addTage(d, 1); set.has(x); x = addTage(x, 1)) n++;
        expect(n, `${inp.wochenstart} ab ${d}`).toBeLessThanOrEqual(3);
      }
    }
  });

  it("auch bei nur zwei freien Folgetagen keine zwei harten Einheiten nacheinander", () => {
    const m = "2026-11-09"; // Benchmark-Test + Intervalle sind beide hart
    const fenster = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [addTage(m, i), i < 2 ? 45 : 0]));
    const p = generiereWochenplan(woche(m, { verfuegbarMin: fenster }));
    const hart = training(p.einheiten).filter((e) => e.typ === "intervalle" || /benchmark/i.test(e.titel));
    expect(hart.length).toBe(1);
    expect(p.hinweise.some((h) => /entf(ä|a)ll(t|en) diese Woche/.test(h))).toBe(true);
  });

  it("kein Ruhetag wird erzwungen weggeplant: jede volle Woche hat mind. einen freien Tag", () => {
    for (const m of ALLE_WOCHEN.filter((w) => addTage(w, 6) < TAPER_START)) {
      expect(training(generiereWochenplan(woche(m)).einheiten).length).toBeLessThanOrEqual(6);
    }
  });
});

describe("Readiness, Ermüdung und Neubewertung", () => {
  const m = "2026-11-23";

  it("Ampel rot: heute keine Einheit; gelb: heute nichts Hartes", () => {
    const rot = generiereWochenplan(woche(m, { readinessAmpel: "rot", heute: addTage(m, 2) }));
    expect(training(rot.einheiten).some((e) => e.datum === addTage(m, 2))).toBe(false);
    expect(rot.hinweise.some((h) => h.includes("rot"))).toBe(true);
    const gelb = generiereWochenplan(woche(m, { readinessAmpel: "gelb", heute: m }));
    const heute = training(gelb.einheiten).filter((e) => e.datum === m);
    expect(heute.every((e) => !["intervalle", "lastlauf"].includes(e.typ) && !/benchmark/i.test(e.titel))).toBe(true);
  });

  it("die Ampel nutzt dieselbe Logik wie das Dashboard", () => {
    expect(bewerteReadiness({ trainingReadiness: 20, bodyBatteryMax: 30, hrvStatus: "LOW", hrvLetzteNacht: 40, schlafScore: 40, ruhepuls: 60 }).gesamt).toBe("rot");
    expect(bewerteReadiness({ trainingReadiness: 80, bodyBatteryMax: 90, hrvStatus: "BALANCED", hrvLetzteNacht: 70, schlafScore: 85, ruhepuls: 50 }).gesamt).toBe("gruen");
    expect(bewerteReadiness({ trainingReadiness: null, bodyBatteryMax: null, hrvStatus: null, hrvLetzteNacht: null, schlafScore: null, ruhepuls: null }).gesamt).toBe("unbekannt");
  });

  it("müde Brust/Trizeps: keine Liegestütz-Einheit heute oder morgen", () => {
    const p = generiereWochenplan(woche(m, { muscleState: { brust: 80, trizeps: 70 } }));
    const ls = p.einheiten.filter((e) => e.typ === "liegestuetze");
    expect(ls.every((e) => e.datum >= addTage(m, 2))).toBe(true);
  });

  it("vergangene Tage werden bei der Neubewertung nicht neu beplant", () => {
    const p = generiereWochenplan(woche(m, { heute: addTage(m, 3) }));
    expect(p.einheiten.filter((e) => e.typ !== "ep").every((e) => e.datum >= addTage(m, 3))).toBe(true);
  });

  it("Erledigtes wird nicht wiederholt", () => {
    const voll = generiereWochenplan(woche(m));
    const intervall = voll.einheiten.find((e) => e.typ === "intervalle")!;
    const nachher = generiereWochenplan(
      woche(m, {
        heute: addTage(intervall.datum, 1),
        bisher: [{ datum: intervall.datum, typ: "intervalle", titel: intervall.titel, status: "absolviert" }],
      })
    );
    expect(nachher.einheiten.some((e) => e.typ === "intervalle")).toBe(false);
  });

  it("verpasste Einheit: kein Zusatztraining — der Rest der Woche hat höchstens so viele Einheiten wie ohne Verpassen", () => {
    const voll = generiereWochenplan(woche(m));
    const erste = training(voll.einheiten)[0];
    const morgen = addTage(erste.datum, 1);
    const ohneVerpassen = training(voll.einheiten).filter((e) => e.datum >= morgen).length;
    const nachher = generiereWochenplan(
      woche(m, { heute: morgen, bisher: [{ datum: erste.datum, typ: erste.typ, titel: erste.titel, status: "verpasst" }] })
    );
    const rest = training(nachher.einheiten);
    expect(rest.length).toBeLessThanOrEqual(ohneVerpassen);
    // nie zwei Einheiten am Folgetag
    expect(rest.filter((e) => e.datum === morgen).length).toBeLessThanOrEqual(1);
    expect(nachher.hinweise.some((h) => h.includes("verpasst"))).toBe(true);
  });

  it("eine wichtige verpasste Einheit darf eine lockere ersetzen — nie zusätzlich", () => {
    const voll = generiereWochenplan(woche(m, { benchmarks: { liegestuetze: 22, rumpfSeitlichS: 100, rumpfDorsalS: 130, alterTage: { liegestuetze: 1, rumpf_seitlich: 1, rumpf_dorsal: 1 } } }));
    const ls = voll.einheiten.find((e) => e.typ === "liegestuetze")!;
    const morgen = addTage(ls.datum, 1);
    const ohne = training(voll.einheiten).filter((e) => e.datum >= morgen).length;
    const nachher = generiereWochenplan(
      woche(m, {
        heute: morgen,
        benchmarks: { liegestuetze: 22, rumpfSeitlichS: 100, rumpfDorsalS: 130, alterTage: { liegestuetze: 1, rumpf_seitlich: 1, rumpf_dorsal: 1 } },
        bisher: [{ datum: ls.datum, typ: "liegestuetze", titel: ls.titel, status: "verpasst" }],
      })
    );
    expect(training(nachher.einheiten).length).toBeLessThanOrEqual(ohne);
  });

  it("ungeplante Läufe werden angerechnet", () => {
    const nachher = generiereWochenplan(
      woche(m, { heute: addTage(m, 2), ungeplant: [{ datum: m, istLauf: true, istKraft: false }] })
    );
    expect(nachher.hinweise.some((h) => h.includes("Ungeplante Laufeinheit"))).toBe(true);
  });

  it("schluesselVon ordnet bestehende Einträge dem Pool zu", () => {
    expect(schluesselVon({ typ: "liegestuetze", titel: "Benchmark-Test: Liegestütze 60 s + Rumpf" })).toBe("benchmark");
    expect(schluesselVon({ typ: "kraft", titel: "Beine & Hüfte (Körpergewicht)" })).toBe("beine");
    expect(schluesselVon({ typ: "kraft", titel: "Rücken & Schultern (ohne Stange)" })).toBe("ruecken");
    expect(schluesselVon({ typ: "intervalle", titel: "Probe-EP Teil 2: 5 km auf Zeit" })).toBe("probe_lauf");
  });
});

describe("Benchmarks und Prioritäten", () => {
  it("fehlende Benchmarks → genau ein Benchmark-Test pro Woche, kein Maximaltest sonst", () => {
    const p = generiereWochenplan(woche("2026-11-09"));
    expect(p.einheiten.filter((e) => /benchmark/i.test(e.titel))).toHaveLength(1);
    const andere = training(p.einheiten).filter((e) => !/benchmark/i.test(e.titel));
    for (const e of andere) for (const u of e.struktur?.uebungen ?? []) expect(u.name).not.toMatch(/^TEST/);
  });

  it("aktuelle Benchmarks → kein Test; veraltete (> 21 Tage) → Test", () => {
    const frisch = { liegestuetze: 30, rumpfSeitlichS: 90, rumpfDorsalS: 110, alterTage: { liegestuetze: 5, rumpf_seitlich: 5, rumpf_dorsal: 5 } };
    expect(generiereWochenplan(woche("2026-11-23", { benchmarks: frisch })).einheiten.some((e) => /benchmark/i.test(e.titel))).toBe(false);
    const alt = { ...frisch, alterTage: { liegestuetze: 25, rumpf_seitlich: 5, rumpf_dorsal: 5 } };
    expect(generiereWochenplan(woche("2026-11-23", { benchmarks: alt })).einheiten.some((e) => /benchmark/i.test(e.titel))).toBe(true);
  });

  it("Selbstangaben sind nur Startumfang: ohne Benchmark wird das in der Einheit benannt", () => {
    const p = generiereWochenplan(woche("2026-11-23", { benchmarks: { rumpfSeitlichS: 90, rumpfDorsalS: 110, alterTage: { rumpf_seitlich: 1, rumpf_dorsal: 1 } } }));
    const ls = p.einheiten.find((e) => e.typ === "liegestuetze" && !/benchmark/i.test(e.titel));
    if (ls) expect(ls.beschreibung).toContain("Selbstangabe");
  });

  it("schwache Disziplin wird priorisiert: tiefe Liegestütz-Note → Liegestütz-Einheit bleibt auch bei knapper Zeit", () => {
    const m = "2026-11-23";
    const knapp = { [m]: 0, [addTage(m, 1)]: 0, [addTage(m, 3)]: 0, [addTage(m, 5)]: 0 };
    const p = generiereWochenplan(
      woche(m, {
        verfuegbarMin: knapp,
        benchmarks: { liegestuetze: 21, rumpfSeitlichS: 120, rumpfDorsalS: 150, alterTage: { liegestuetze: 1, rumpf_seitlich: 1, rumpf_dorsal: 1 } },
      })
    );
    expect(p.einheiten.some((e) => e.typ === "liegestuetze")).toBe(true);
  });
});

describe("EP-Tage im Plan", () => {
  it("14./15.01. sind fixe EP-Einträge ohne Struktur, nie Training", () => {
    const p = generiereWochenplan(woche("2027-01-11"));
    const ep = p.einheiten.filter((e) => e.datum === EP_DATUM || e.datum === EP_TAG_2);
    expect(ep.map((e) => e.typ)).toEqual(["ep", "ep"]);
    expect(ep.every((e) => e.struktur == null)).toBe(true);
  });

  it("Zeitfenster am EP-Tag ändern nichts", () => {
    const p = generiereWochenplan(woche("2027-01-11", { verfuegbarMin: { [EP_DATUM]: 0 } }));
    expect(p.einheiten.filter((e) => e.datum === EP_DATUM).map((e) => e.typ)).toEqual(["ep"]);
  });
});

describe("Body-Map: Bodyweight-Einheiten im Muskelmodell", () => {
  it("Liegestütz-Einheit belastet Brust/Trizeps, nicht die Beine; Warm-up zählt nicht", async () => {
    const { lastenAusBodyweight } = await import("../bodyweight");
    const l = lastenAusBodyweight(liegestuetzEinheit({ epMax60s: 30, ausgangswertNormal: 35, phase: 1 }));
    expect(l.brust!).toBeGreaterThan(40);
    expect(l.trizeps!).toBeGreaterThan(40);
    expect(l.quadrizeps ?? 0).toBe(0);
    expect(Object.values(l).every((x) => x! <= 110)).toBe(true);
  });
});
