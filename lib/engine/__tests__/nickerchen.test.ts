/**
 * Nickerchen (Issue #3): dailySleepDTO.napTimeSeconds aus den echten
 * Garmin-Fixtures, Tagesschlaf, Regel „drei Nächte unter 7 h", Fazit.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { normalisiereSchlafNacht } from "../schlaf-parser";
import {
  analysiereZusammenfassung,
  empfehlungen,
  formatKurzDauer,
  kernwerte,
  nachtAusRaw,
  nickerchenAusRaw,
  tagesschlafS,
  type SchlafKernwerte,
} from "../schlaf";

type Obj = Record<string, unknown>;
const lade = (datum: string, name: string): Obj =>
  JSON.parse(readFileSync(path.join(process.cwd(), "tests/fixtures/garmin", datum, `${name}.json`), "utf8"));

function nachtMitNickerchen(datum: string, napS: number | undefined) {
  const raw = lade(datum, "get_sleep_data");
  const dto = { ...(raw.dailySleepDTO as Obj) };
  if (napS === undefined) delete dto.napTimeSeconds;
  else dto.napTimeSeconds = napS;
  const mit = { ...raw, dailySleepDTO: dto };
  const norm = normalisiereSchlafNacht(mit, (lade(datum, "get_hrv_data") as Obj).hrvSummary)!;
  return nachtAusRaw(datum, mit, norm).nacht;
}

const kern = (datum: string, dauerS: number, nickerchenS?: number | null): SchlafKernwerte => ({
  datum,
  dauerS,
  effizienzProz: null,
  hrvMittel: null,
  ruhepuls: null,
  atemMittel: null,
  spo2Min: null,
  tiefAnteilProz: null,
  tiefS: null,
  garminScore: null,
  nickerchenS,
});

describe("nickerchenAusRaw — Feld aus den echten Fixtures", () => {
  it("Fixtures ohne Nickerchen liefern 0 (gemessen: keins), nicht null", () => {
    for (const d of ["2026-10-28", "2026-11-04"]) expect(nickerchenAusRaw(lade(d, "get_sleep_data"))).toBe(0);
  });
  it("Wert, fehlendes Feld und Unplausibles", () => {
    expect(nickerchenAusRaw({ dailySleepDTO: { napTimeSeconds: 1500 } })).toBe(1500);
    expect(nickerchenAusRaw({ dailySleepDTO: { napTimeSeconds: "1500" } })).toBe(1500);
    expect(nickerchenAusRaw({ dailySleepDTO: {} })).toBeNull();
    expect(nickerchenAusRaw({ dailySleepDTO: { napTimeSeconds: -5 } })).toBeNull();
    expect(nickerchenAusRaw(null)).toBeNull();
  });
});

describe("Tagesschlaf = Nacht + Nickerchen", () => {
  it("Zusammenfassung und Kernwerte enthalten das Nickerchen", () => {
    const n = nachtMitNickerchen("2026-11-04", 1500);
    const z = analysiereZusammenfassung(n);
    expect(z.nickerchenS).toBe(1500);
    expect(z.tagesschlafS).toBe(z.dauerS! + 1500);
    expect(kernwerte(n).nickerchenS).toBe(1500);
  });
  it("ohne Feld: Nickerchen unbekannt, Tagesschlaf = Nacht", () => {
    const z = analysiereZusammenfassung(nachtMitNickerchen("2026-11-04", undefined));
    expect(z.nickerchenS).toBeNull();
    expect(z.tagesschlafS).toBe(z.dauerS);
    expect(tagesschlafS(null, 600)).toBeNull();
  });
  it("kurze Anzeige für Nickerchen", () => {
    expect(formatKurzDauer(1500)).toBe("25 min");
    expect(formatKurzDauer(4500)).toBe("1 h 15 min");
  });
});

describe("Regel „drei Nächte unter 7 h“ mit Nickerchen", () => {
  const kontext = { hrv: null, zusammenfassung: {} as never };
  it("kurze Nächte, aber Nickerchen gleichen aus → keine Warnung", () => {
    const heute = kern("2026-12-10", 6.5 * 3600, 40 * 60);
    const hist = [kern("2026-12-09", 6.6 * 3600, 30 * 60), kern("2026-12-08", 6.7 * 3600, 25 * 60)];
    expect(empfehlungen(kontext, heute, hist, {}).join(" ")).not.toMatch(/Drei Nächte/);
  });
  it("Nickerchen reichen nicht → Warnung bleibt", () => {
    const heute = kern("2026-12-10", 5.5 * 3600, 20 * 60);
    const hist = [kern("2026-12-09", 6 * 3600, 0), kern("2026-12-08", 6 * 3600, null)];
    expect(empfehlungen(kontext, heute, hist, {})[0]).toMatch(/Drei Nächte in Folge unter 7 h/);
  });
});
