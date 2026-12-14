import { describe, expect, it } from "vitest";
import {
  erschoepfungFarbe,
  erschoepfungsStufe,
  lastenAusKraft,
  lastenAusLauf,
  lastenAusTemplate,
  mappeUebung,
  MUSKEL_TEMPLATES,
  restErschoepfung,
  belastbarInStunden,
} from "../muscle";

const H = 3_600_000;

describe("mappeUebung", () => {
  it("kennt Standard-Keys", () => {
    expect(mappeUebung("BENCH_PRESS").haupt).toContain("brust");
    expect(mappeUebung("PULL_UP").haupt).toContain("oberer_ruecken_lat");
    expect(mappeUebung("CALF_RAISE").haupt).toContain("waden");
  });

  it("fällt auf Substring-Heuristik zurück", () => {
    expect(mappeUebung("BARBELL_BACK_SQUAT").haupt).toContain("quadrizeps");
    expect(mappeUebung("SEATED_CABLE_ROW").haupt).toContain("oberer_ruecken_lat");
  });

  it("unbekannt → keine erfundene Last (früher Bauch/unterer Rücken)", () => {
    expect(mappeUebung("VOELLIG_UNBEKANNT_XYZ")).toEqual({ haupt: [], neben: [] });
  });
});

describe("lastenAusKraft", () => {
  it("Hauptmuskel 1.0, Nebenmuskel 0.4", () => {
    const lasten = lastenAusKraft(
      [{ uebungKey: "BENCH_PRESS", saetze: 5, wdh: 8, gewichtKg: 80 }],
      88
    );
    expect(lasten.brust).toBeGreaterThan(0);
    expect(lasten.trizeps).toBeCloseTo((lasten.brust as number) * 0.4, 5);
  });

  it("Körpergewichtsübungen bekommen effektive Last", () => {
    const lasten = lastenAusKraft(
      [{ uebungKey: "PULL_UP", saetze: 5, wdh: 6, gewichtKg: null }],
      88
    );
    expect(lasten.oberer_ruecken_lat).toBeGreaterThan(10);
  });

  it("Aufwärmsatz zählt deutlich weniger als der Arbeitssatz", () => {
    const nurArbeit = lastenAusKraft(
      [{ uebungKey: "BENCH_PRESS", saetze: 1, wdh: 6, gewichtKg: 75 }],
      88
    );
    const mitAufwaermen = lastenAusKraft(
      [
        { uebungKey: "BENCH_PRESS", saetze: 1, wdh: 6, gewichtKg: 75 },
        { uebungKey: "BENCH_PRESS", saetze: 1, wdh: 11, gewichtKg: 10 },
      ],
      88
    );
    const zuwachs =
      (mitAufwaermen.brust as number) - (nurArbeit.brust as number);
    expect(zuwachs).toBeGreaterThan(0);
    expect(zuwachs).toBeLessThan((nurArbeit.brust as number) * 0.3);
  });

  it("von Garmin nicht erkannte Sätze (0 Wdh) zählen nicht", () => {
    expect(
      lastenAusKraft([{ uebungKey: "UNKNOWN", saetze: 1, wdh: 0, gewichtKg: null }], 88)
    ).toEqual({});
  });

  /* Regression: Das frühere Tonnage-Modell liess Arme und Brust neben
     schweren Kniebeugen praktisch verschwinden (Brust 18, Bizeps 10 gegen
     Quadrizeps 67) — auf der Body-Map blieben sie dadurch grün. */
  it("Arme und Brust verschwinden nicht neben schweren Kniebeugen", () => {
    const einheit = [
      ["BENCH_PRESS", 6, 75],
      ["BENCH_PRESS", 5, 75],
      ["BENCH_PRESS", 11, 10],
      ["BENCH_PRESS", 8, 12.5],
      ["FLYE", 6, 30],
      ["FLYE", 4, 30],
      ["CURL", 9, 18],
      ["CURL", 8, 18],
      ["CURL", 12, 10],
      ["CURL", 7, 12.5],
      ["CURL", 11, 14],
      ["CURL", 8, 14],
      ["SQUAT", 9, 200],
      ["SQUAT", 9, 200],
      ["SQUAT", 7, 200],
    ] as [string, number, number | null][];
    const l = lastenAusKraft(
      einheit.map(([uebungKey, wdh, gewichtKg]) => ({
        uebungKey,
        saetze: 1,
        wdh,
        gewichtKg,
      })),
      88
    );
    // Sechs harte Brust- bzw. Bizepssätze wiegen mehr als drei Beugesätze
    expect(l.brust as number).toBeGreaterThan(l.quadrizeps as number);
    expect(l.bizeps as number).toBeGreaterThan(l.quadrizeps as number);
    // und liegen klar im sichtbaren Bereich der Body-Map
    expect(l.brust as number).toBeGreaterThan(35);
    expect(l.bizeps as number).toBeGreaterThan(35);
  });
});

describe("lastenAusLauf", () => {
  it("flacher Lauf: Waden am stärksten", () => {
    const l = lastenAusLauf({ trimp: 80, hmAuf: 10, hmAb: 10, distanzM: 10000, mitZusatzlast: false });
    expect(l.waden).toBeGreaterThan(l.quadrizeps as number);
  });

  it("bergab verschiebt Richtung Quadrizeps (exzentrisch)", () => {
    const flach = lastenAusLauf({ trimp: 80, hmAuf: 0, hmAb: 0, distanzM: 10000, mitZusatzlast: false });
    const bergab = lastenAusLauf({ trimp: 80, hmAuf: 0, hmAb: 500, distanzM: 10000, mitZusatzlast: false });
    expect(bergab.quadrizeps as number).toBeGreaterThan(flach.quadrizeps as number);
  });

  it("Lauf mit Zusatzlast belastet zusätzlich Trapez/Rumpf", () => {
    const normal = lastenAusLauf({ trimp: 80, hmAuf: 0, hmAb: 0, distanzM: 5000, mitZusatzlast: false });
    const last = lastenAusLauf({ trimp: 80, hmAuf: 0, hmAb: 0, distanzM: 5000, mitZusatzlast: true });
    expect(normal.nacken_trapez ?? 0).toBe(0);
    expect(last.nacken_trapez as number).toBeGreaterThan(0);
    expect(last.seitlicher_rumpf as number).toBeGreaterThan(0);
  });
});

describe("restErschoepfung", () => {
  it("baut exponentiell mit τ ab", () => {
    const jetzt = Date.now();
    const ereignisse = [{ zeitpunktMs: jetzt - 30 * H, lasten: { waden: 60 } }];
    const rest = restErschoepfung(ereignisse, jetzt);
    // Waden τ=30h → nach 30h genau 60/e
    expect(rest.waden).toBeCloseTo(60 / Math.E, 1);
  });

  it("sehr hohe Einzellast verlängert τ (×1.3)", () => {
    const jetzt = Date.now();
    const normal = restErschoepfung(
      [{ zeitpunktMs: jetzt - 48 * H, lasten: { quadrizeps: 60 } }],
      jetzt
    );
    const hoch = restErschoepfung(
      [{ zeitpunktMs: jetzt - 48 * H, lasten: { quadrizeps: 90 } }],
      jetzt
    );
    // 90er-Last hat τ 62.4h statt 48h → relativ weniger abgebaut
    expect(hoch.quadrizeps / 90).toBeGreaterThan(normal.quadrizeps / 60);
  });

  it("summiert mehrere Einheiten und klemmt auf 100", () => {
    const jetzt = Date.now();
    const rest = restErschoepfung(
      [
        { zeitpunktMs: jetzt - 1 * H, lasten: { waden: 80 } },
        { zeitpunktMs: jetzt - 2 * H, lasten: { waden: 80 } },
      ],
      jetzt
    );
    expect(rest.waden).toBe(100);
  });

  it("ignoriert zukünftige Ereignisse", () => {
    const jetzt = Date.now();
    const rest = restErschoepfung([{ zeitpunktMs: jetzt + 10 * H, lasten: { waden: 80 } }], jetzt);
    expect(rest.waden).toBe(0);
  });
});

describe("belastbarInStunden", () => {
  const jetzt = Date.UTC(2026, 11, 14, 18);
  it("0 wenn bereits unter Ziel", () => {
    expect(belastbarInStunden([{ zeitpunktMs: jetzt - H, lasten: { waden: 15 } }], jetzt).waden).toBe(0);
    expect(belastbarInStunden([], jetzt).brust).toBe(0);
  });

  it("τ·ln(aktuell/ziel) auf die Stunde genau, mit denselben Ereignissen wie die Karte", () => {
    // Waden τ 30 h, Last 40 < 70 → 30·ln 2 ≈ 20.8 h
    expect(belastbarInStunden([{ zeitpunktMs: jetzt, lasten: { waden: 40 } }], jetzt).waden).toBe(21);
  });

  it("sehr hohe Last erholt sich langsamer (τ × 1.3), und die Karte zeigt danach ≤ 20 %", () => {
    const ereignisse = [{ zeitpunktMs: jetzt, lasten: { waden: 90 } }];
    const h = belastbarInStunden(ereignisse, jetzt).waden;
    expect(h).toBe(Math.ceil(30 * 1.3 * Math.log(90 / 20)));
    expect(restErschoepfung(ereignisse, jetzt + h * H).waden).toBeLessThanOrEqual(20);
    expect(restErschoepfung(ereignisse, jetzt + (h - 1) * H).waden).toBeGreaterThan(20);
  });
});

describe("lastenAusTemplate", () => {
  it("Push-Template belastet Brust am stärksten", () => {
    const l = lastenAusTemplate("oberkoerper_push", 60);
    expect(l.brust).toBeGreaterThan(l.trizeps ?? 0);
    expect(l.brust).toBeGreaterThan(0);
    expect(l.oberer_ruecken_lat ?? 0).toBe(0);
  });

  it("Beine-Template trifft Quadrizeps/Gesäss, nicht die Brust", () => {
    const l = lastenAusTemplate("beine", 60);
    expect(l.quadrizeps).toBeGreaterThan(0);
    expect(l.gesaess).toBeGreaterThan(0);
    expect(l.brust ?? 0).toBe(0);
  });

  it("skaliert mit Intensität (geklemmt) und deckelt bei 110", () => {
    const leicht = lastenAusTemplate("core", 20);
    const hart = lastenAusTemplate("core", 200);
    expect((hart.bauch ?? 0)).toBeGreaterThan(leicht.bauch ?? 0);
    for (const v of Object.values(hart)) expect(v).toBeLessThanOrEqual(110);
  });

  it("unbekanntes Template → leer", () => {
    expect(lastenAusTemplate("gibtsnicht", 60)).toEqual({});
  });

  it("alle Templates liefern mindestens eine Muskelgruppe", () => {
    for (const t of MUSKEL_TEMPLATES) {
      expect(Object.keys(lastenAusTemplate(t.id, 60)).length).toBeGreaterThan(0);
    }
  });
});

describe("erschoepfungFarbe", () => {
  it("ordnet vier klar getrennten Stufen zu: grün · gelb · orange · rot", () => {
    expect([0, 20, 21, 50, 51, 80, 81, 100].map((p) => erschoepfungsStufe(p).id)).toEqual([
      "frisch",
      "frisch",
      "leicht",
      "leicht",
      "belastet",
      "belastet",
      "erschoepft",
      "erschoepft",
    ]);
    const farben = new Set([5, 35, 65, 90].map(erschoepfungFarbe));
    expect(farben.size).toBe(4); // jede Stufe hat ihre eigene Farbe
  });
  it("klemmt ungültige Werte", () => {
    expect(erschoepfungFarbe(-10)).toBe(erschoepfungFarbe(0));
    expect(erschoepfungFarbe(150)).toBe(erschoepfungFarbe(100));
    expect(erschoepfungsStufe(Number.NaN).id).toBe("frisch");
  });
});

/* ---- Issue #4: genaue Garmin-Namen statt nur Kategorien ---- */
import { kraftSatzAusZeile, mappeGarminUebung, uebungAnzeigeName } from "../muscle";

describe("Garmin-Übungen mit genauem Namen (Issue #4)", () => {
  /** Beispiel: drei Trizeps-Übungen, die Garmin alle als TRICEPS_EXTENSION kategorisiert */
  const zeilen = [
    ...Array(3).fill({ uebungName: "TRICEPS_EXTENSION", garminName: "TRICEPS_PRESSDOWN", saetze: 1, wdh: 10, gewichtKg: 40 }),
    ...Array(3).fill({ uebungName: "TRICEPS_EXTENSION", garminName: "BENCH_DIP", saetze: 1, wdh: 10, gewichtKg: null }),
    ...Array(3).fill({ uebungName: "TRICEPS_EXTENSION", garminName: "OVERHEAD_TRICEPS_EXTENSION", saetze: 1, wdh: 10, gewichtKg: 20 }),
  ];

  it("Muskel-Zuordnung: bekannter genauer Name vor Kategorie, sonst Kategorie", () => {
    expect(mappeGarminUebung("OVERHEAD_TRICEPS_EXTENSION", "TRICEPS_EXTENSION").haupt).toContain("trizeps");
    expect(mappeGarminUebung("BENCH_DIP", "TRICEPS_EXTENSION").haupt).toContain("trizeps");
    expect(mappeGarminUebung("DIP", "PUSH_UP").haupt).toEqual(["trizeps", "brust"]); // DIP genau bekannt
    expect(mappeGarminUebung(null, "LAT_PULLDOWN").haupt).toEqual(["oberer_ruecken_lat"]);
    expect(mappeGarminUebung("CABLE_THING", "UNKNOWN")).toEqual(mappeUebung("CABLE_THING"));
  });

  it("jede Übung misst sich an ihrem eigenen Topgewicht — leichte Übungen zählen nicht als Aufwärmen", () => {
    const neu = lastenAusKraft(zeilen.map(kraftSatzAusZeile), 88);
    // bisher: alles unter der Kategorie → Trizeps über Kopf (20 kg) galt neben Dips (≈53 kg Ersatz) als Aufwärmen
    const alt = lastenAusKraft(zeilen.map((z) => ({ uebungKey: z.uebungName, saetze: 1, wdh: z.wdh, gewichtKg: z.gewichtKg })), 88);
    expect(neu.trizeps!).toBeGreaterThan(alt.trizeps! * 1.2);
    expect(neu.trizeps!).toBeGreaterThanOrEqual(80);
    const staerkster = Object.entries(neu).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0][0];
    expect(staerkster).toBe("trizeps");
  });

  it("ältere Zeilen ohne genauen Namen funktionieren wie bisher", () => {
    expect(kraftSatzAusZeile({ uebungName: "CURL", saetze: 2, wdh: 8, gewichtKg: 14 })).toEqual({
      uebungKey: "CURL",
      kategorie: "CURL",
      saetze: 2,
      wdh: 8,
      gewichtKg: 14,
    });
  });

  it("Anzeigename wie in Garmin", () => {
    expect(uebungAnzeigeName("OVERHEAD_TRICEPS_EXTENSION", "TRICEPS_EXTENSION")).toBe("Overhead Triceps Extension");
    expect(uebungAnzeigeName(null, "LAT_PULLDOWN")).toBe("Lat Pulldown");
    expect(uebungAnzeigeName(null, "UNKNOWN")).toBe("Unbekannte Übung");
  });
});

/* ---- Vorlage vs. erkannte Sätze: alle benutzten Muskelgruppen ---- */
import { hatErkannteSaetze, lastenKrafteinheit } from "../muscle";

describe("Kraft-Einheit: erkannte Sätze vor manueller Vorlage", () => {
  const zeile = (uebungName: string, garminName: string, wdh: number, gewichtKg: number | null) =>
    kraftSatzAusZeile({ uebungName, garminName, saetze: 1, wdh, gewichtKg });
  /** Pull-Tag mit Trizeps und Dips am Schluss, früher von Hand als „Oberkörper Pull“ markiert */
  const pullMitTrizeps = [
    ...[60, 60, 60].map((kg) => zeile("PULL_UP", "LAT_PULLDOWN", 8, kg)),
    ...[73, 73, 73].map((kg) => zeile("ROW", "SEATED_CABLE_ROW", 8, kg)),
    ...[53, 53, 53].map((kg) => zeile("ROW", "WIDE_GRIP_SEATED_CABLE_ROW", 12, kg)),
    zeile("TRICEPS_EXTENSION", "CABLE_OVERHEAD_TRICEPS_EXTENSION", 7, 25),
    zeile("TRICEPS_EXTENSION", "CABLE_OVERHEAD_TRICEPS_EXTENSION", 7, 25),
    zeile("TRICEPS_EXTENSION", "TRICEPS_PRESSDOWN", 8, 27),
    zeile("TRICEPS_EXTENSION", "TRICEPS_PRESSDOWN", 11, 27),
    zeile("TRICEPS_EXTENSION", "BODY_WEIGHT_DIP", 8, null),
    zeile("TRICEPS_EXTENSION", "BODY_WEIGHT_DIP", 9, null),
  ];

  it("gespeicherte Vorlage verschweigt keine trainierten Muskeln mehr", () => {
    const l = lastenKrafteinheit({ saetze: pullMitTrizeps, template: "oberkoerper_pull", trimp: 60, koerpergewichtKg: 88 });
    expect(l).not.toEqual(lastenAusTemplate("oberkoerper_pull", 60));
    // Rücken getrennt: Latzug + Rudern → Lat, Rudern (v. a. breit) → Mitte oberer Rücken
    expect(l.oberer_ruecken_lat!).toBeGreaterThanOrEqual(70);
    expect(l.ruecken_mitte!).toBeGreaterThanOrEqual(70);
    expect(l.hintere_schulter!).toBeGreaterThan(0);
    expect(l.trizeps!).toBeGreaterThanOrEqual(50); // 4 Trizeps-Sätze + 2 Dips
    expect(l.brust!).toBeGreaterThan(0); // Dips
    expect(l.bizeps!).toBeGreaterThan(0);
  });

  it("Garmin-Dips (Kategorie TRICEPS_EXTENSION): Barren-Dips auch Brust, Bank-Dips vor allem Trizeps", () => {
    expect(mappeGarminUebung("BODY_WEIGHT_DIP", "TRICEPS_EXTENSION").haupt).toEqual(["trizeps", "brust"]);
    expect(mappeGarminUebung("WEIGHTED_DIP", "TRICEPS_EXTENSION").haupt).toEqual(["trizeps", "brust"]);
    expect(mappeGarminUebung("BENCH_DIP", "TRICEPS_EXTENSION")).toEqual({ haupt: ["trizeps"], neben: ["brust", "schultern"] });
    // kein Treffer mitten im Wort
    expect(mappeGarminUebung("DIPPER_ROW", "ROW")).toEqual(mappeUebung("ROW"));
  });

  it("Vorlage gilt weiter ohne Sätze oder wenn Garmin keine Übung erkannt hat", () => {
    const tpl = lastenAusTemplate("oberkoerper_push", 60);
    expect(lastenKrafteinheit({ saetze: [], template: "oberkoerper_push", trimp: 60, koerpergewichtKg: 88 })).toEqual(tpl);
    const unbekannt = [zeile("UNKNOWN", "UNKNOWN", 10, 20), zeile("UNKNOWN", "UNKNOWN", 10, 20)];
    expect(hatErkannteSaetze(unbekannt)).toBe(false);
    expect(lastenKrafteinheit({ saetze: unbekannt, template: "oberkoerper_push", trimp: 60, koerpergewichtKg: 88 })).toEqual(tpl);
    // erkannte Übung, aber 0 Wiederholungen (nicht gezählter Satz) → nicht brauchbar
    expect(hatErkannteSaetze([zeile("ROW", "SEATED_CABLE_ROW", 0, 70)])).toBe(false);
  });

  it("ohne Sätze und ohne Vorlage: Ersatz bzw. Ganzkörper", () => {
    expect(lastenKrafteinheit({ saetze: [], template: null, trimp: 50, koerpergewichtKg: 88 })).toEqual(
      lastenAusTemplate("ganzkoerper", 50)
    );
    expect(lastenKrafteinheit({ saetze: [], template: null, trimp: 50, koerpergewichtKg: 88, ersatz: () => ({ bauch: 7 }) })).toEqual({
      bauch: 7,
    });
  });
});
