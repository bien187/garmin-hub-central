import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { ATHLETEN, ATHLETEN_IDS } from "@/config/athletes";
import { athletenSchema, definiereAthlet, type AthletenKonfiguration } from "@/config/athletes/schema";
import { athlet } from "@/config/athlet";

const wurzel = path.resolve(__dirname, "../../..");
const kopie = (): AthletenKonfiguration => structuredClone(ATHLETEN.me) as AthletenKonfiguration;

describe("Athletenkonfigurationen", () => {
  it("alle drei sind gültig, ID = Dateiname, Branch = athlete/<id>", () => {
    for (const id of ATHLETEN_IDS) {
      const a = ATHLETEN[id];
      expect(athletenSchema.safeParse(a).success, id).toBe(true);
      expect(a.id).toBe(id);
      expect(a.deployment.branch).toBe(`athlete/${id}`);
    }
  });

  it("aktive Konfiguration = ATHLETE_ID dieses Testlaufs (Build-Alias)", () => {
    expect(athlet.id).toBe(process.env.ATHLETE_ID);
    expect(athlet).toBe(ATHLETEN[athlet.id]);
  });

  it("nichts wird geteilt: Domains, Vercel-Projekte, DB- und Garmin-Fingerprints sind eindeutig", () => {
    const alle = ATHLETEN_IDS.map((id) => ATHLETEN[id]);
    const eindeutig = (werte: (string | null)[]) => {
      const gesetzt = werte.filter((w): w is string => w != null);
      expect(new Set(gesetzt).size).toBe(gesetzt.length);
    };
    eindeutig(alle.flatMap((a) => a.deployment.domains));
    eindeutig(alle.map((a) => a.deployment.vercelProjektId));
    eindeutig(alle.map((a) => a.deployment.vercelProjekt));
    eindeutig(alle.map((a) => a.deployment.datenbank.fingerprint));
    eindeutig(alle.map((a) => a.garmin.kontoFingerprint));
  });

  it("Trainingsprofile bleiben getrennt: Generator, Ziel und Ausrüstung je Athlet", () => {
    expect(ATHLETEN.me.training.generator).toBe("fitness-block");
    expect(ATHLETEN.jere.training.generator).toBe("ep-bodyweight");
    expect(ATHLETEN.joel.training.generator).toBe("rs-gym");
    // Jere: Bodyweight ohne Geräte, ≤ 45 Min, flexible Tage
    expect(ATHLETEN.jere.training.ausruestung.gym).toBe(false);
    expect(ATHLETEN.jere.training.maxEinheitMin).toBe(45);
    expect(ATHLETEN.jere.training.trainingstage).toEqual({ feste: [], rumpfTag: null, flexibel: true });
    expect(ATHLETEN.me.training.trainingstage.feste).toEqual([0, 3]);
    expect(ATHLETEN.joel.training.trainingstage).toEqual({ feste: [0, 3], rumpfTag: 2, flexibel: false });
    expect(ATHLETEN.me.ziel).toMatchObject({ art: "fitness", datum: null, vorbereitungAb: "2026-11-23" });
    // Waage nur bei Ben
    expect([ATHLETEN.me, ATHLETEN.joel, ATHLETEN.jere].map((a) => a.features.gewicht)).toEqual([true, false, false]);
    expect(ATHLETEN.jere.ziel.datum).toBe("2027-01-14");
    expect(ATHLETEN.joel.ziel.datum).toBe("2027-02-15");
  });

  it("Konfigurationen sind eingefroren (keine Laufzeit-Vermischung)", () => {
    expect(Object.isFrozen(ATHLETEN.me.training.ausruestung)).toBe(true);
    expect(() => {
      (ATHLETEN.me.ziel as { datum: string }).datum = "2030-01-01";
    }).toThrow();
  });
});

describe("Validierung lehnt Ungültiges ab", () => {
  const faelle: [string, (a: AthletenKonfiguration) => void, RegExp][] = [
    ["falsches Datumsformat", (a) => (a.ziel.datum = "18.11.2026"), /ziel\.datum/],
    ["Branch passt nicht zur ID", (a) => (a.deployment.branch = "athlete/jere"), /deployment\.branch/],
    ["Rennrad ohne Bodyweight-Generator", (a) => (a.features.rennrad = true), /features\.rennrad/],
    ["RS-Ziel mit EP-Modul", (a) => (a.ziel = { ...a.ziel, art: "rs", datumTag2: null }), /epModul|generator/],
    [
      "Phasen mit Lücke",
      (a) => {
        Object.assign(a, structuredClone(ATHLETEN.jere));
        const ph = (nr: 1 | 2 | 3 | 4, von: string, bis: string) => ({ nr, name: `P${nr}`, von, bis, fokus: ["x"] });
        a.training.phasenModell = "fest";
        a.training.phasen = [
          ph(1, "2026-11-09", "2026-11-30"),
          ph(2, "2026-12-02", "2026-12-20"), // Lücke am 01.12.
          ph(3, "2026-12-21", "2026-12-31"),
          ph(4, "2027-01-01", "2027-01-15"),
        ];
      },
      /lückenlos/,
    ],
    ["Ruhepuls über HFmax", (a) => (a.profil.ruhepuls = 200), /ruhepuls/],
    ["unbekanntes Feld", (a) => Object.assign(a, { geheim: 1 }), /geheim|Unrecognized/i],
    ["Fingerprint ungültig", (a) => (a.garmin.kontoFingerprint = "abc"), /kontoFingerprint/],
    ["Bodyweight mit Gym", (a) => {
      a.training.generator = "ep-bodyweight";
      a.training.maxEinheitMin = 45;
      a.training.trainingstage.flexibel = true;
    }, /ausruestung\.gym/],
  ];
  for (const [name, aendere, fehler] of faelle) {
    it(name, () => {
      const a = kopie();
      aendere(a);
      expect(() => definiereAthlet(a)).toThrow(fehler);
    });
  }
});

describe("Gemeinsamer Code enthält keine persönlichen Daten und lädt nur die eigene Konfiguration", () => {
  const dateien = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = path.join(dir, f);
      if (statSync(p).isDirectory()) return f === "__tests__" || f === "node_modules" ? [] : dateien(p);
      return /\.(tsx?|mjs|py)$/.test(f) ? [p] : [];
    });
  const code = ["app", "components", "lib", "middleware.ts", "api"].flatMap((d) => {
    const p = path.join(wurzel, d);
    return statSync(p).isDirectory() ? dateien(p) : [p];
  });

  it("App-Code importiert nie die Registry aller Athleten, nur @/config/athlet", () => {
    const verstoesse = code.filter((f) => /config\/athletes(\/index|\/me|\/joel|\/jere|["'])/.test(readFileSync(f, "utf8")));
    expect(verstoesse.map((f) => path.relative(wurzel, f))).toEqual([]);
  });

  it("keine Zieltermine, Domains, Easter Eggs oder Fingerprints eines Athleten im gemeinsamen Code", () => {
    const marker = ATHLETEN_IDS.flatMap((id) => {
      const a = ATHLETEN[id];
      return [a.ziel.datum, a.ziel.datumTag2, a.design.easterEgg, ...a.deployment.domains,
        a.deployment.vercelProjektId, a.deployment.datenbank.fingerprint, a.garmin.kontoFingerprint]
        .filter((m): m is string => !!m)
        .map((m) => ({ id, m }));
    });
    const funde: string[] = [];
    for (const f of code) {
      const text = readFileSync(f, "utf8");
      for (const { id, m } of marker) if (text.includes(m)) funde.push(`${path.relative(wurzel, f)}: ${m} (${id})`);
    }
    expect(funde).toEqual([]);
  });
});
