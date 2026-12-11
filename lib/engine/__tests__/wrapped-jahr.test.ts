import { describe, expect, it } from "vitest";
import { berechneWrapped } from "@/lib/engine/wrapped";
import { aktivitaetenImJahr, bereinige, istVorlaeufig, tagZurich, wochentag, wrappedSaison, wrappedSport } from "@/lib/engine/wrapped/jahr";
import { berechneJahreszahlen, berechneKonstanz, berechneSportarten } from "@/lib/engine/wrapped/kennzahlen";
import { akt, eingabe, serie } from "./wrapped-hilfen";

describe("Wrapped: Saison und Kalenderjahr", () => {
  it("Dezember zeigt das laufende Jahr (vorläufig), Januar bis November das Vorjahr (abgeschlossen)", () => {
    expect(wrappedSaison("2026-12-11")).toEqual({ jahr: 2026, vorlaeufig: true });
    expect(wrappedSaison("2026-12-01")).toEqual({ jahr: 2026, vorlaeufig: true });
    expect(wrappedSaison("2027-01-01")).toEqual({ jahr: 2026, vorlaeufig: false });
    expect(wrappedSaison("2027-11-30")).toEqual({ jahr: 2026, vorlaeufig: false });
    expect(istVorlaeufig(2026, "2026-12-31")).toBe(true);
    expect(istVorlaeufig(2026, "2027-01-01")).toBe(false);
  });

  it("Kalendertag in Europe/Zurich: Winterzeit (UTC+1) und Sommerzeit (UTC+2)", () => {
    expect(tagZurich("2025-12-31T23:30:00Z")).toBe("2026-01-01"); // 00:30 in Zürich
    expect(tagZurich("2026-12-31T22:30:00Z")).toBe("2026-12-31"); // 23:30 in Zürich
    expect(tagZurich("2026-12-31T23:30:00Z")).toBe("2027-01-01");
    expect(tagZurich("2026-07-01T22:30:00Z")).toBe("2026-07-02"); // Sommerzeit
    expect(tagZurich("2026-07-01T21:30:00Z")).toBe("2026-07-01");
  });

  it("grenzt das Jahr nach Zürcher Starttag ab und schliesst andere Jahre aus", () => {
    const { aktivitaeten } = bereinige([
      akt({ id: 1, start: "2025-12-31T22:59:00Z", dauerS: 60 }), // 23:59 am 31.12.2025 → 2025
      akt({ id: 2, start: "2025-12-31T23:01:00Z", dauerS: 60 }), // 00:01 am 1.1.2026 → 2026
      akt({ id: 3, start: "2026-06-15T08:00:00Z" }),
      akt({ id: 4, start: "2026-12-31T22:59:00Z", dauerS: 60 }), // 23:59 am 31.12.2026 → 2026
      akt({ id: 5, start: "2026-12-31T23:01:00Z", dauerS: 60 }), // 00:01 am 1.1.2027 → 2027
      akt({ id: 6, start: "2024-06-15T08:00:00Z" }),
    ]);
    expect(aktivitaetenImJahr(aktivitaeten, 2026).map((a) => a.id)).toEqual([2, 3, 4]);
  });

  it("eine Aktivität über Mitternacht zählt nur zum Starttag", () => {
    const { aktivitaeten } = bereinige([akt({ id: 1, start: "2026-03-14T22:45:00Z", dauerS: 2 * 3600 })]);
    expect(aktivitaeten[0].datum).toBe("2026-03-14");
    const z = berechneJahreszahlen(aktivitaeten, 2026, "2026-12-11");
    expect(z.aktiveTage).toBe(1);
    expect(z.monate[2].aktivitaeten).toBe(1);
  });

  it("Wochentag unabhängig von der Server-Zeitzone (0 = Montag)", () => {
    expect(wochentag("2026-12-07")).toBe(0);
    expect(wochentag("2026-12-13")).toBe(6);
  });
});

describe("Wrapped: Duplikate und Datenqualität", () => {
  it("gleiche Aktivitäts-ID zählt nur einmal (letzte Fassung gilt)", () => {
    const r = bereinige([akt({ id: 7, start: "2026-05-01T07:00:00Z", distanzM: 5000 }), akt({ id: 7, start: "2026-05-01T07:00:00Z", distanzM: 5200 })]);
    expect(r.aktivitaeten).toHaveLength(1);
    expect(r.aktivitaeten[0].distanzM).toBe(5200);
    expect(r.duplikate).toBe(1);
  });

  it("Doppelaufzeichnung derselben Sportart (zweites Gerät) wird zusammengeführt, die vollständigere bleibt", () => {
    const r = bereinige([
      akt({ id: 1, typ: "cycling", start: "2026-05-02T07:00:00Z", dauerS: 7200, distanzM: null }),
      akt({ id: 2, typ: "road_biking", start: "2026-05-02T07:01:30Z", dauerS: 7100, distanzM: 60_000 }),
    ]);
    expect(r.aktivitaeten.map((a) => a.id)).toEqual([2]);
    expect(r.duplikate).toBe(1);
  });

  it("verschiedene Sportarten zur gleichen Zeit bleiben getrennt; ähnliche Zeit allein genügt nie", () => {
    const r = bereinige([
      akt({ id: 1, typ: "running", start: "2026-05-02T07:00:00Z", dauerS: 3600 }),
      akt({ id: 2, typ: "strength_training", start: "2026-05-02T07:00:00Z", dauerS: 3600 }),
      // gleiche Sportart, aber 30 Min. später gestartet: keine Doppelaufzeichnung
      akt({ id: 3, typ: "running", start: "2026-05-02T07:30:00Z", dauerS: 3600 }),
    ]);
    expect(r.aktivitaeten).toHaveLength(3);
    expect(r.duplikate).toBe(0);
  });

  it("fehlende Distanz erzeugt keine Distanzwerte; ohne jede Distanz bleibt die Summe null", () => {
    const { aktivitaeten } = bereinige([
      akt({ start: "2026-02-01T07:00:00Z", distanzM: null, hmAuf: null }),
      akt({ typ: "strength_training", start: "2026-02-02T07:00:00Z", distanzM: null, hmAuf: null }),
    ]);
    const z = berechneJahreszahlen(aktivitaeten, 2026, "2026-12-11");
    expect(z.distanzM).toBeNull();
    expect(z.hoehenmeter).toBeNull();
    expect(z.aktivitaeten).toBe(2);
  });

  it("Krafttraining trägt nie zur Distanz bei, auch wenn Garmin eine Distanz meldet", () => {
    const { aktivitaeten } = bereinige([
      akt({ typ: "strength_training", start: "2026-02-02T07:00:00Z", distanzM: 1200, hmAuf: 30 }),
      akt({ typ: "running", start: "2026-02-03T07:00:00Z", distanzM: 8000 }),
    ]);
    expect(aktivitaeten.find((a) => a.sport === "kraft")?.distanzM).toBeNull();
    expect(berechneJahreszahlen(aktivitaeten, 2026, "2026-12-11").distanzM).toBe(8000);
  });

  it("verwirft unbrauchbare Aufzeichnungen (Dauer 0, über 48 h, ungültiger Start)", () => {
    const r = bereinige([
      akt({ start: "2026-02-01T07:00:00Z", dauerS: 0 }),
      akt({ start: "2026-02-01T07:00:00Z", dauerS: 50 * 3600 }),
      akt({ start: "kein-datum" }),
    ]);
    expect(r.aktivitaeten).toHaveLength(0);
  });

  it("Sportarten aus dem bestehenden Mapping, ergänzt um Ski, Mobility und virtuelle Fahrten", () => {
    expect(wrappedSport("running")).toBe("lauf");
    expect(wrappedSport("trail_running")).toBe("trail");
    expect(wrappedSport("strength_training")).toBe("kraft");
    expect(wrappedSport("indoor_cycling")).toBe("velo");
    expect(wrappedSport("virtual_ride")).toBe("velo");
    expect(wrappedSport("hiking")).toBe("wandern");
    expect(wrappedSport("mountaineering")).toBe("wandern");
    expect(wrappedSport("resort_skiing_snowboarding_ws")).toBe("ski");
    expect(wrappedSport("yoga")).toBe("mobility");
    expect(wrappedSport("lap_swimming")).toBe("schwimmen");
    expect(wrappedSport("other")).toBe("sonstiges");
  });
});

describe("Wrapped: Jahr in Zahlen, Sportarten, Konstanz", () => {
  const roh = [
    ...serie("2026-01-05", 3, { typ: "running", dauerS: 3600, distanzM: 10_000, hmAuf: 100 }),
    ...serie("2026-03-02", 1, { typ: "cycling", dauerS: 7200, distanzM: 60_000, hmAuf: 800 }),
    ...serie("2026-03-03", 1, { typ: "strength_training", dauerS: 5400, distanzM: null, hmAuf: null }),
  ];
  const { aktivitaeten } = bereinige(roh);

  it("Summen, aktivster Monat und Wochentag", () => {
    const z = berechneJahreszahlen(aktivitaeten, 2026, "2026-12-11");
    expect(z.aktivitaeten).toBe(5);
    expect(z.dauerS).toBe(3 * 3600 + 7200 + 5400);
    expect(z.distanzM).toBe(90_000);
    expect(z.hoehenmeter).toBe(1100);
    expect(z.aktiveTage).toBe(5);
    expect(z.aktiveWochen).toBe(2);
    expect(z.aktivsterMonat).toBe(3); // März: 3.5 h gegen Januar 3 h
    expect(z.monate[11].zukunft).toBe(false); // Dezember läuft
    expect(z.tageImZeitraum).toBe(345);
    expect(berechneJahreszahlen(aktivitaeten, 2026, "2026-06-30").monate[11].zukunft).toBe(true);
  });

  it("Sportarten nach Zeit, Anteile summieren sich zu 1", () => {
    const s = berechneSportarten(aktivitaeten);
    expect(s.map((x) => x.sport)).toEqual(["lauf", "velo", "kraft"]);
    expect(s.reduce((t, x) => t + x.anteilDauer, 0)).toBeCloseTo(1);
    expect(s.find((x) => x.sport === "kraft")?.distanzM).toBeNull();
  });

  it("Wochenserie: Ruhetage in der Woche brechen nichts, eine Woche ohne Training schon", () => {
    const { aktivitaeten: a } = bereinige([
      // drei Wochen mit je einer Einheit (Mo), dann eine Woche Pause, dann zwei Wochen
      ...serie("2026-02-02", 15, {}, 7),
      ...serie("2026-03-02", 8, {}, 7),
    ]);
    const k = berechneKonstanz(a, 2026, "2026-12-11");
    expect(k.serieWochen).toEqual({ wochen: 3, von: "2026-02-02", bis: "2026-02-22" });
    expect(k.serieTage?.tage).toBe(1);
    expect(k.regelmaessigkeit).toBeCloseTo(5 / 50);
  });

  it("Serie über den Jahresbeginn und bis heute wird auf das Jahr begrenzt", () => {
    const { aktivitaeten: a } = bereinige(serie("2026-01-01", 344, {}, 7)); // jeden Donnerstag bis 10.12.
    const k = berechneKonstanz(a, 2026, "2026-12-11");
    expect(k.serieWochen).toEqual({ wochen: 50, von: "2026-01-01", bis: "2026-12-11" });
  });

  it("Tagesserie zählt aufeinanderfolgende Tage", () => {
    const { aktivitaeten: a } = bereinige([...serie("2026-04-01", 6), ...serie("2026-04-10", 2)]);
    expect(berechneKonstanz(a, 2026, "2026-12-11").serieTage).toEqual({ tage: 6, von: "2026-04-01", bis: "2026-04-06" });
  });
});

describe("Wrapped: Gesamtberechnung", () => {
  const vorjahr = serie("2025-03-01", 20, { distanzM: 5000 }, 3);
  const jahr = serie("2026-01-10", 60, { distanzM: 8000 }, 2);

  it("zu wenige Aktivitäten im Jahr → kein Wrapped", () => {
    expect(berechneWrapped(eingabe({ aktivitaeten: serie("2026-02-01", 4) }))).toBeNull();
  });

  it("ist deterministisch (gleiche Eingabe → gleiches Ergebnis)", () => {
    const a = berechneWrapped(eingabe({ aktivitaeten: [...vorjahr, ...jahr] }));
    const b = berechneWrapped(eingabe({ aktivitaeten: [...jahr, ...vorjahr].reverse() }));
    expect(a).toEqual(b);
  });

  it("Lifetime bleibt getrennt: Vorjahre zählen dort, nie in den Jahreszahlen", () => {
    const r = berechneWrapped(eingabe({ aktivitaeten: [...vorjahr, ...jahr] }))!;
    expect(r.daten.zahlen.aktivitaeten).toBe(30);
    expect(r.daten.zahlen.distanzM).toBe(30 * 8000);
    expect(r.daten.lifetime?.aktivitaeten).toBe(37);
    expect(r.daten.lifetime?.distanzM).toBe(30 * 8000 + 7 * 5000);
    expect(r.daten.lifetime?.jahre.map((j) => j.jahr)).toEqual([2025, 2026]);
  });

  it("korrigierte Aktivität ändert die Statistik, gelöschte fällt heraus", () => {
    const basis = berechneWrapped(eingabe({ aktivitaeten: jahr }))!;
    const korrigiert = jahr.map((a, i) => (i === 0 ? { ...a, distanzM: 20_000 } : a));
    const nachKorrektur = berechneWrapped(eingabe({ aktivitaeten: korrigiert }))!;
    expect(nachKorrektur.daten.zahlen.distanzM).toBe(basis.daten.zahlen.distanzM! + 12_000);
    const nachLoeschen = berechneWrapped(eingabe({ aktivitaeten: jahr.slice(1) }))!;
    expect(nachLoeschen.daten.zahlen.aktivitaeten).toBe(basis.daten.zahlen.aktivitaeten - 1);
  });

  it("neue Aktivitäten fliessen ein; Zeitstempel nach heute zählen nicht", () => {
    const mehr = [...jahr, akt({ start: "2026-12-10T07:00:00Z" })];
    expect(berechneWrapped(eingabe({ aktivitaeten: mehr }))!.daten.zahlen.aktivitaeten).toBe(31);
    const zukunft = [...jahr, akt({ start: "2026-12-20T07:00:00Z" })];
    expect(berechneWrapped(eingabe({ aktivitaeten: zukunft }))!.daten.zahlen.aktivitaeten).toBe(30);
  });

  it("ein abgeschlossenes Jahr ist nicht vorläufig und rechnet bis 31.12.", () => {
    const r = berechneWrapped(eingabe({ aktivitaeten: jahr, heute: "2027-02-01" }))!;
    expect(r.daten.vorlaeufig).toBe(false);
    expect(r.daten.bis).toBe("2026-12-31");
    expect(r.daten.zahlen.tageImZeitraum).toBe(365);
  });
});
