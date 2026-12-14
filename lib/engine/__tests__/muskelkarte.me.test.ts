import { describe, expect, it } from "vitest";
import { belastbarInStunden, erschoepfungsStufe, kraftSatzAusZeile, lastenKrafteinheit, restErschoepfung } from "../muscle";
import { MUSKEL_KALIBRIERUNG, MUSKELN_AUS_PLAN } from "../muskel-athlet";

/**
 * Ben: Rückentag (Garmin-Namen wie aufgezeichnet, Aufwärmsätze in Connect
 * gelöscht, alle Sätze bis zum Versagen). Vorher: Lat orange, Mitte oberer
 * Rücken grün und nach 3–4 Tagen noch nicht erholt — Selbstauskunft:
 * beide stark belastet, nach 2 Tagen wieder voll belastbar.
 */
const H = 3_600_000;
const satz = (kat: string, name: string, wdh: number, kg: number | null) =>
  kraftSatzAusZeile({ uebungName: kat, garminName: name, saetze: 1, wdh, gewichtKg: kg });
const mal = <T,>(n: number, x: T) => Array.from({ length: n }, () => x);

const RUECKENTAG = [
  ...mal(3, satz("PULL_UP", "LAT_PULLDOWN", 22, 80)),
  ...mal(2, satz("ROW", "SEATED_CABLE_ROW", 14, 73)),
  ...mal(2, satz("ROW", "WIDE_GRIP_SEATED_CABLE_ROW", 14, 66)),
  ...mal(2, satz("TRICEPS_EXTENSION", "CABLE_OVERHEAD_TRICEPS_EXTENSION", 17, 27)),
  ...mal(2, satz("TRICEPS_EXTENSION", "TRICEPS_PRESSDOWN", 20, 32)),
  ...mal(2, satz("TRICEPS_EXTENSION", "BENCH_DIP", 17, null)),
];

describe("Ben: Rückentag auf der Körperkarte", () => {
  it("nur Garmin zählt, kein Plan-Ersatz", () => {
    expect(MUSKELN_AUS_PLAN).toBe(false);
  });

  const lasten = lastenKrafteinheit({
    saetze: RUECKENTAG,
    template: null,
    trimp: 60,
    koerpergewichtKg: 80,
    referenzSaetze: MUSKEL_KALIBRIERUNG.referenzSaetze,
  });

  it("Lat und Mitte oberer Rücken erschöpft, hintere Schulter und Trapez sichtbar belastet", () => {
    expect(erschoepfungsStufe(lasten.oberer_ruecken_lat!).id).toBe("erschoepft");
    expect(erschoepfungsStufe(lasten.ruecken_mitte!).id).toBe("erschoepft");
    expect(erschoepfungsStufe(lasten.trizeps!).id).toBe("erschoepft");
    expect(lasten.hintere_schulter!).toBeGreaterThan(50);
    expect(lasten.nacken_trapez!).toBeGreaterThan(0);
    expect(lasten.brust ?? 0).toBeLessThan(lasten.trizeps!);
  });

  it("nach rund 2 Tagen wieder voll belastbar", () => {
    const ende = Date.UTC(2026, 11, 14, 18);
    const ereignisse = [{ zeitpunktMs: ende, lasten }];
    const h = belastbarInStunden(ereignisse, ende, MUSKEL_KALIBRIERUNG);
    expect(h.oberer_ruecken_lat).toBeGreaterThan(36);
    expect(h.oberer_ruecken_lat).toBeLessThanOrEqual(48);
    expect(h.ruecken_mitte).toBeLessThanOrEqual(48);
    // Am Tag danach noch klar belastet
    expect(restErschoepfung(ereignisse, ende + 16 * H, MUSKEL_KALIBRIERUNG).oberer_ruecken_lat).toBeGreaterThan(50);
  });
});
