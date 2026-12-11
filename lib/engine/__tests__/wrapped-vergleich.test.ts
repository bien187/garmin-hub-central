import { describe, expect, it } from "vitest";
import { berechneWrapped } from "@/lib/engine/wrapped";
import {
  berechneRanglisten,
  berechneScore,
  pruefeExport,
  raenge,
  VERGLEICH_FELDER,
  vergleichExportAus,
  type VergleichExport,
} from "@/lib/engine/wrapped/vergleich";
import { baueStory, DAUER, type VergleichStand } from "@/lib/engine/wrapped/story";
import { eingabe, gesundheitsTage, serie } from "./wrapped-hilfen";

/** Begriffe, die in einem Export nie vorkommen dürfen */
const VERBOTEN = /schlaf|sleep|hrv|ruhepuls|resting|stress|battery|readiness|gewicht|weight|koerper|body|gps|lat|lng|polyline|token|passwort|password|garmin_tokens|schritte|steps/i;

function wrapped(gesund = true) {
  return berechneWrapped(
    eingabe({
      aktivitaeten: [
        ...serie("2026-01-05", 330, { typ: "running", distanzM: 9000, hmAuf: 80, vo2max: 50 }, 4),
        ...serie("2026-01-07", 330, { typ: "road_biking", distanzM: 45_000, hmAuf: 500, dauerS: 6000 }, 9),
        ...serie("2026-01-06", 330, { typ: "strength_training", distanzM: null, hmAuf: null, dauerS: 2700 }, 6),
      ],
      gesundheitTage: gesund
        ? gesundheitsTage("2026-01-01", 300, () => ({ ruhepuls: 48, hrv: 72, stress: 25, bodyBatteryMax: 90, readiness: 80, schritte: 12_000, schlafDauerS: 27_000, schlafScore: 82 }))
        : [],
    })
  )!;
}

function exp(p: Partial<VergleichExport> & { athletId: string }): VergleichExport {
  return {
    schema: 1,
    anzeigename: p.athletId.toUpperCase(),
    jahr: 2026,
    vorlaeufig: true,
    stand: "2026-12-11T06:00:00.000Z",
    aktivitaeten: 100,
    dauerS: 360_000,
    hoehenmeter: 5000,
    aktiveTage: 90,
    aktiveWochen: 40,
    wochenImZeitraum: 50,
    sportarten: [{ sport: "lauf", aktivitaeten: 100, dauerS: 360_000, distanzM: 1_000_000 }],
    topSport: "lauf",
    vielfalt: 1,
    serieWochen: 10,
    rekorde: [],
    neueBestwerte: 0,
    entwicklung: { vo2maxDelta: 1, aerobProzent: null },
    persona: null,
    ...p,
  };
}

describe("Wrapped-Vergleich: Export enthält nur freigegebene Aggregate", () => {
  const r = wrapped();
  const e = vergleichExportAus(r.daten, { id: "x", anzeigename: "Testperson" }, "2026-12-11T06:00:00.000Z");

  it("genau die Felder der Whitelist", () => {
    expect(Object.keys(e).sort()).toEqual([...VERGLEICH_FELDER].sort());
  });

  it("keine Gesundheits-, Körper-, GPS- oder Zugangsdaten — auch nicht in verschachtelten Werten", () => {
    expect(r.gesundheit.schlaf).not.toBeNull(); // die privaten Daten existieren …
    const text = JSON.stringify(e);
    expect(text).not.toMatch(VERBOTEN); // … landen aber nicht im Export
  });

  it("auch untergeschobene Felder in den Sportdaten gelangen nicht in den Export", () => {
    const verseucht = { ...r.daten, schlaf: { score: 99 }, gesundheit: r.gesundheit, zahlen: { ...r.daten.zahlen, hrv: 70 } };
    const e2 = vergleichExportAus(verseucht as typeof r.daten, { id: "x", anzeigename: "Testperson" }, "s");
    expect(JSON.stringify(e2)).not.toMatch(VERBOTEN);
  });

  it("eingehende Exporte: unbekannte Felder werden verworfen, Ungültiges abgelehnt", () => {
    const roh = { ...e, schlaf: { mittel: 7 }, token: "geheim", sportarten: e.sportarten.map((s) => ({ ...s, polyline: "abc" })) };
    const g = pruefeExport(roh)!;
    expect(g).not.toBeNull();
    expect(JSON.stringify(g)).not.toMatch(VERBOTEN);
    expect(pruefeExport({ ...e, aktivitaeten: -1 })).toBeNull();
    expect(pruefeExport({ ...e, schema: 2 })).toBeNull();
    expect(pruefeExport("kein objekt")).toBeNull();
  });

  it("der Export ist für dieselben Daten stabil (gleicher Inhalt → gleicher Hash möglich)", () => {
    const e2 = vergleichExportAus(wrapped().daten, { id: "x", anzeigename: "Testperson" }, "2026-12-11T06:00:00.000Z");
    expect(e2).toEqual(e);
  });
});

describe("Wrapped-Vergleich: Rankings", () => {
  it("Gleichstand teilt den Rang (1, 1, 3)", () => {
    const r = raenge([{ n: "a", w: 10 }, { n: "b", w: 5 }, { n: "c", w: 10 }], (x) => x.w);
    expect(r.map((x) => [x.n, x.rang])).toEqual([
      ["a", 1],
      ["c", 1],
      ["b", 3],
    ]);
    expect(raenge([{ w: 1300 }, { w: 1250 }], (x) => x.w, true).map((x) => [x.w, x.rang])).toEqual([
      [1250, 1],
      [1300, 2],
    ]);
  });

  it("Sportarten getrennt: Laufdistanz nur gegen Laufdistanz, Velo nur gegen Velo; Kraft nie in Distanzen", () => {
    const a = exp({ athletId: "a", sportarten: [{ sport: "lauf", aktivitaeten: 50, dauerS: 100_000, distanzM: 500_000 }, { sport: "kraft", aktivitaeten: 80, dauerS: 200_000, distanzM: null }] });
    const b = exp({ athletId: "b", sportarten: [{ sport: "velo", aktivitaeten: 50, dauerS: 300_000, distanzM: 5_000_000 }, { sport: "lauf", aktivitaeten: 10, dauerS: 20_000, distanzM: 100_000 }] });
    const c = exp({ athletId: "c", sportarten: [{ sport: "kraft", aktivitaeten: 90, dauerS: 250_000, distanzM: null }] });
    const ranglisten = berechneRanglisten([a, b, c], "a");
    const lauf = ranglisten.find((r) => r.id === "laufDistanz")!;
    expect(lauf.eintraege.map((e) => [e.athletId, e.wert, e.rang])).toEqual([
      ["a", 500_000, 1],
      ["b", 100_000, 2],
    ]);
    expect(ranglisten.find((r) => r.id === "veloDistanz")).toBeUndefined(); // nur einer fährt Velo
    expect(ranglisten.find((r) => r.id === "krafteinheiten")!.eintraege.map((e) => e.athletId)).toEqual(["c", "a"]);
    for (const r of ranglisten.filter((x) => x.format === "km")) {
      expect(r.eintraege.map((e) => e.athletId)).not.toContain("c");
    }
  });

  it("Zeiten: kleiner ist besser", () => {
    const a = exp({ athletId: "a", rekorde: [{ id: "schnellste5km", wert: 1400 }] });
    const b = exp({ athletId: "b", rekorde: [{ id: "schnellste5km", wert: 1300 }] });
    const r = berechneRanglisten([a, b], "a").find((x) => x.id === "schnellste5km")!;
    expect(r.eintraege[0]).toMatchObject({ athletId: "b", rang: 1 });
    expect(r.eintraege[1]).toMatchObject({ athletId: "a", eigen: true, rang: 2 });
  });
});

describe("Wrapped-Vergleich: Gesamtscore", () => {
  it("normiert innerhalb der Teilnehmenden, Gewichte 25/25/25/15/10", () => {
    const a = exp({ athletId: "a", aktiveWochen: 50, dauerS: 400_000, vielfalt: 3, neueBestwerte: 2, entwicklung: { vo2maxDelta: 3, aerobProzent: null } });
    const b = exp({ athletId: "b", aktiveWochen: 25, dauerS: 200_000, vielfalt: 3, neueBestwerte: 1, entwicklung: { vo2maxDelta: 1, aerobProzent: null } });
    const s = berechneScore([a, b], "a")!;
    expect(s.grund).toBeNull();
    expect(s.eintraege[0]).toMatchObject({ athletId: "a", score: 100, rang: 1, eigen: true });
    // b: Konstanz 0.5·25 + Umfang 0.5·25 + Entwicklung 0·25 + Vielfalt 1·15 + Rekorde 0.5·10 = 45
    expect(s.eintraege[1]).toMatchObject({ athletId: "b", score: 45, rang: 2 });
    expect(s.sieger).toEqual([{ athletId: "a", name: "A" }]);
  });

  it("fehlende Entwicklung bei jemandem: Kategorie fällt für alle weg, Gewichte werden umgelegt", () => {
    const a = exp({ athletId: "a", entwicklung: { vo2maxDelta: null, aerobProzent: null } });
    const b = exp({ athletId: "b" });
    const s = berechneScore([a, b], "a")!;
    expect(s.kategorien.find((k) => k.id === "entwicklung")?.beruecksichtigt).toBe(false);
    expect(s.eintraege.map((e) => e.score)).toEqual([100, 100]);
    expect(s.sieger).toHaveLength(2); // geteilter erster Rang
  });

  it("zu wenig Daten → kein Gesamtsieger", () => {
    expect(berechneScore([exp({ athletId: "a" })], "a")).toBeNull();
    const s = berechneScore([exp({ athletId: "a" }), exp({ athletId: "b", aktivitaeten: 4 })], "a")!;
    expect(s.sieger).toBeNull();
    expect(s.grund).toMatch(/Zu wenige Aktivitäten/);
  });
});

describe("Wrapped-Story", () => {
  const r = wrapped();
  const stand = (p: Partial<VergleichStand> = {}): VergleichStand => ({ konfiguriert: true, freigegeben: false, partner: [], ranglisten: [], score: null, ...p });

  it("beginnt mit dem Intro, endet mit der Schlusskarte, jede Karte mit sinnvoller Dauer", () => {
    const k = baueStory(r.daten, r.gesundheit, null, "Testperson");
    expect(k[0].typ).toBe("intro");
    expect(k.at(-1)?.typ).toBe("schluss");
    expect(new Set(k.map((x) => x.id)).size).toBe(k.length);
    for (const x of k) {
      expect(x.dauerMs).toBeGreaterThanOrEqual(4000);
      expect(x.dauerMs).toBeLessThanOrEqual(15_000);
    }
    expect(k.find((x) => x.typ === "zahl")!.dauerMs).toBe(DAUER.zahl);
    expect(k.find((x) => x.typ === "rekorde")!.dauerMs).toBeGreaterThanOrEqual(8000);
  });

  it("Gesundheitskarten sind privat und nie teilbar", () => {
    const k = baueStory(r.daten, r.gesundheit, null, "Testperson");
    const privat = k.filter((x) => x.kapitel === "gesundheit");
    expect(privat.length).toBeGreaterThan(0);
    for (const x of privat) {
      expect(x.privat).toBe(true);
      expect(x.teilen).toBeNull();
    }
    for (const x of k.filter((y) => y.teilen)) expect(JSON.stringify(x.teilen)).not.toMatch(/schlaf|hrv|ruhepuls|stress|battery|readiness/i);
  });

  it("ohne Gesundheitsdaten entfällt das Kapitel, ohne Distanz die Distanzkarte (keine Nullwerte)", () => {
    const ohne = wrapped(false);
    const k = baueStory(ohne.daten, ohne.gesundheit, null, "T");
    expect(k.some((x) => x.kapitel === "gesundheit")).toBe(false);
    const nurKraft = berechneWrapped(eingabe({ aktivitaeten: serie("2026-01-05", 100, { typ: "strength_training", distanzM: null, hmAuf: null }, 5) }))!;
    const k2 = baueStory(nurKraft.daten, nurKraft.gesundheit, null, "T");
    expect(k2.some((x) => x.typ === "zahl" && (x.format === "km" || x.format === "hm"))).toBe(false);
    expect(k2.some((x) => x.typ === "rekorde" && x.rekorde.some((y) => y.einheit === "m"))).toBe(false);
  });

  it("Vergleich: ohne Partner kein Kapitel, ohne Freigabe nur die Freigabekarte", () => {
    expect(baueStory(r.daten, null, null, "T").some((x) => x.kapitel === "vergleich")).toBe(false);
    const ohneFreigabe = baueStory(r.daten, null, stand(), "T").filter((x) => x.kapitel === "vergleich");
    expect(ohneFreigabe.map((x) => x.typ)).toEqual(["vergleich-freigabe"]);
    const a = exp({ athletId: "a" });
    const b = exp({ athletId: "b", dauerS: 100_000 });
    const mit = baueStory(r.daten, null, stand({ freigegeben: true, ranglisten: berechneRanglisten([a, b], "a"), score: berechneScore([a, b], "a") }), "T");
    const typen = mit.filter((x) => x.kapitel === "vergleich").map((x) => x.typ);
    expect(typen[0]).toBe("vergleich-freigabe");
    expect(typen).toContain("vergleich-rangliste");
    expect(typen.at(-1)).toBe("vergleich-score");
    const schluss = mit.at(-1)!;
    expect(schluss.typ === "schluss" && schluss.vergleichsRang).toEqual({ rang: 1, von: 2 });
  });

  it("Musik folgt dem Spannungsbogen", () => {
    const k = baueStory(r.daten, r.gesundheit, stand({ freigegeben: true }), "T");
    expect(k[0].musik).toBe("intro");
    expect(k.find((x) => x.kapitel === "rekorde")?.musik).toBe("hoehepunkt");
    expect(k.find((x) => x.kapitel === "vergleich")?.musik).toBe("vergleich");
    expect(k.at(-1)?.musik).toBe("finale");
    expect(k.at(-1)?.effekt).toBe("finale");
  });
});
