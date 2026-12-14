import { describe, expect, it } from "vitest";
import { erschoepfungsStufe, kraftSatzAusZeile, lastenKrafteinheit, mappeGarminUebung } from "../muscle";
import { muskelLastenAktivitaet } from "../muskel-aktivitaet";
import { MUSKEL_KALIBRIERUNG, MUSKELN_AUS_PLAN } from "../muskel-athlet";

/**
 * Joël: Die Muskelkarte richtet sich allein nach dem, was Garmin aufzeichnet —
 * den Übungen, wie er sie in Garmin Connect einträgt, bzw. der Sportart.
 * Planvorgaben zählen nie (auch nicht als Ersatz).
 */
const satz = (kat: string, name: string, wdh: number, kg: number | null, dauerS?: number) =>
  kraftSatzAusZeile({ uebungName: kat, garminName: name, saetze: 1, wdh, gewichtKg: kg, dauerS });
const mal = <T,>(n: number, x: T) => Array.from({ length: n }, () => x);
const opts = { koerpergewichtKg: 70, kal: MUSKEL_KALIBRIERUNG };
const aktivitaet = (typ: string, saetze: ReturnType<typeof satz>[] = []) => ({
  typ,
  name: null,
  distanzM: typ === "strength_training" ? 0 : 8000,
  hmAuf: 20,
  hmAb: 20,
  manualMuscleTemplate: null,
  trimp: 60,
  saetze,
  plan: null,
});

describe("Joël: Muskelkarte nur aus Garmin", () => {
  it("die geplante Einheit springt nie ein", () => {
    expect(MUSKELN_AUS_PLAN).toBe(false);
  });

  it("in Connect eingetragener Latzug zählt als Latzug — mit jedem Griff", () => {
    for (const name of ["LAT_PULLDOWN", "CLOSE_GRIP_LAT_PULLDOWN", "WIDE_GRIP_LAT_PULLDOWN", "KNEELING_LAT_PULLDOWN", "REVERSE_GRIP_PULLDOWN"]) {
      const m = mappeGarminUebung(name, "PULL_UP");
      expect(m.haupt, name).toEqual(["oberer_ruecken_lat"]);
      expect(m.neben, name).toContain("ruecken_mitte");
    }
  });

  it("Donnerstag wie aufgezeichnet: Lat, Mitte oberer Rücken und Trizeps erschöpft", () => {
    const saetze = [
      ...mal(2, satz("PULL_UP", "LAT_PULLDOWN", 7, 52)),
      ...mal(2, satz("ROW", "V_GRIP_CABLE_ROW", 7, 45)),
      ...mal(2, satz("ROW", "WIDE_GRIP_SEATED_CABLE_ROW", 7, 39)),
      ...mal(2, satz("TRICEPS_EXTENSION", "CABLE_OVERHEAD_TRICEPS_EXTENSION", 7, 16)),
      ...mal(3, satz("TRICEPS_EXTENSION", "TRICEPS_PRESSDOWN", 7, 19)),
      ...mal(2, satz("HYPEREXTENSION", "BACK_EXTENSION", 20, null)),
    ];
    const r = muskelLastenAktivitaet(aktivitaet("strength_training", saetze), opts);
    expect(r.quelle).toBe("saetze");
    for (const m of ["oberer_ruecken_lat", "ruecken_mitte", "trizeps"] as const) {
      expect(erschoepfungsStufe(r.lasten[m]!).id, m).toBe("erschoepft");
    }
    expect(r.lasten.unterer_ruecken!).toBeCloseTo(40, 5); // 2 Sätze Rückenstrecker bei Referenz 5
    expect(r.lasten.brust ?? 0).toBe(0);
  });

  it("Montag mit Beinmodul in derselben Aktivität, Maschinen-Sätze ohne gezählte Wiederholungen", () => {
    const saetze = [
      ...mal(2, satz("BENCH_PRESS", "CHEST_PRESS", 0, 45, 40)),
      ...mal(2, satz("BENCH_PRESS", "SMITH_MACHINE_INCLINE_BENCH_PRESS", 7, 35)),
      ...mal(3, satz("SHOULDER_PRESS", "MACHINE_SHOULDER_PRESS", 0, 12.5, 35)),
      ...mal(2, satz("CURL", "EZ_BAR_PREACHER_CURL", 7, 14)),
      ...mal(2, satz("CURL", "DUMBBELL_HAMMER_CURL", 7, 10)),
      ...mal(3, satz("SQUAT", "LEG_PRESS", 5, 260)),
      ...mal(3, satz("LEG_CURL", "LEG_CURL", 7, 37)),
      ...mal(3, satz("SQUAT", "LEG_EXTENSIONS", 5, 50)),
      ...mal(3, satz("CALF_RAISE", "SEATED_CALF_RAISE", 6, 80)),
    ];
    const l = lastenKrafteinheit({ saetze, template: null, trimp: 60, koerpergewichtKg: 70, referenzSaetze: MUSKEL_KALIBRIERUNG.referenzSaetze });
    for (const m of ["brust", "schultern", "bizeps", "quadrizeps", "hamstrings", "waden"] as const) {
      expect(l[m], m).toBeGreaterThan(50);
    }
    expect(l.unterarme!).toBeGreaterThan(0); // Hammer-Curls
    expect(l.oberer_ruecken_lat ?? 0).toBe(0);
  });

  it("Lauf und Cardio nach der Sportart aus Garmin", () => {
    const lauf = muskelLastenAktivitaet(aktivitaet("running"), opts);
    expect(lauf.quelle).toBe("ausdauer");
    expect(lauf.lasten.waden!).toBeGreaterThan(lauf.lasten.oberer_ruecken_lat ?? 0);
    const velo = muskelLastenAktivitaet(aktivitaet("indoor_cycling"), opts);
    expect(velo.quelle).toBe("ausdauer");
    expect(velo.lasten.quadrizeps!).toBeGreaterThan(velo.lasten.waden ?? 0);
    // „andere Aktivität" ohne Übungen in Garmin: keine erfundene Last
    expect(muskelLastenAktivitaet(aktivitaet("other"), opts)).toEqual({ lasten: {}, quelle: "keine" });
  });
});
