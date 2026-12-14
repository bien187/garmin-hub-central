// Joëls Original-Tests (garmin-hub-joel 2b0cf79) gegen das übernommene RS-Trainingssystem
import { describe, expect, it } from "vitest";
import { PHASEN, bereichWert, phaseFuer, phasenFortschritt } from "../rs/phasen";
import { pruefeVertraeglichkeit } from "../rs/vertraeglichkeit";
import {
  BEINMODUL,
  BESTEHEND_DONNERSTAG,
  BESTEHEND_MONTAG,
  MOBILITY_FUSS,
  MOBILITY_HUEFTE,
  UEBUNGEN,
  alsKraftUebung,
  dosisText,
  uebung,
} from "../rs/uebungen";
import { BODEN_Y, Gelenk, STAND, interpoliere, zyklusT } from "../rs/figur";
import {
  FRAGEN,
  TagebuchTyp,
  antwortenSchema,
  istVollstaendig,
  schmerzMaxAusAntworten,
  tagebuchTypFuerAktivitaet,
  tagebuchTypFuerPlan,
} from "../rs/tagebuch";
import { BeschwerdeSchema, LOKALISATIONEN, istLaufRelevant } from "../rs/beschwerden";

/* ------------------------------------------------------------------ */
describe("Phasen", () => {
  it("decken 11.11.2026 – 15.02.2027 lückenlos ab", () => {
    expect(PHASEN[0].von).toBe("2026-11-11");
    expect(PHASEN[PHASEN.length - 1].bis).toBe("2027-02-15");
    for (let i = 1; i < PHASEN.length; i++) {
      const vortag = new Date(PHASEN[i].von + "T12:00:00");
      vortag.setDate(vortag.getDate() - 1);
      expect(vortag.toISOString().slice(0, 10)).toBe(PHASEN[i - 1].bis);
    }
  });

  it("liefert die richtige Phase an den Grenzen", () => {
    expect(phaseFuer("2026-11-11").nr).toBe(1);
    expect(phaseFuer("2026-11-29").nr).toBe(1);
    expect(phaseFuer("2026-11-30").nr).toBe(2);
    expect(phaseFuer("2026-12-20").nr).toBe(2);
    expect(phaseFuer("2026-12-21").nr).toBe(3);
    expect(phaseFuer("2027-01-24").nr).toBe(3);
    expect(phaseFuer("2027-01-25").nr).toBe(4);
    expect(phaseFuer("2027-02-07").nr).toBe(4);
    expect(phaseFuer("2027-02-08").nr).toBe(5);
    expect(phaseFuer("2027-02-15").nr).toBe(5);
    expect(phaseFuer("2026-10-01").nr).toBe(1);
    expect(phaseFuer("2027-03-01").nr).toBe(5);
  });

  it("hält die Rucksacklast klein: nie über 5 kg, in Phase 1 und 5 ohne", () => {
    expect(Math.max(...PHASEN.map((p) => p.rucksackKgMax))).toBe(5);
    expect(PHASEN[0].rucksackKgMax).toBe(0);
    expect(PHASEN[1].rucksackKgMax).toBeLessThanOrEqual(3);
    expect(PHASEN[4].rucksackKgMax).toBe(0);
  });

  it("bereichWert steigt nur, wenn erlaubt", () => {
    const b = { von: 60, bis: 90 };
    expect(bereichWert(b, 1, false)).toBe(60);
    expect(bereichWert(b, 0, true)).toBe(60);
    expect(bereichWert(b, 1, true)).toBe(90);
    expect(bereichWert(b, 0.5, true)).toBe(75);
  });

  it("phasenFortschritt liegt zwischen 0 und 1", () => {
    expect(phasenFortschritt("2026-11-11", PHASEN[0])).toBe(0);
    expect(phasenFortschritt("2026-11-29", PHASEN[0])).toBe(1);
    expect(phasenFortschritt("2026-10-01", PHASEN[0])).toBe(0);
    expect(phasenFortschritt("2027-01-01", PHASEN[0])).toBe(1);
  });
});

/* ------------------------------------------------------------------ */
describe("Verträglichkeit", () => {
  const leer = { heute: "2026-11-20", beschwerden: [], tagebuch: [], vorwoche: { geplant: 2, absolviert: 2 } };
  const b = (patch: Partial<Parameters<typeof pruefeVertraeglichkeit>[0]["beschwerden"][number]>) => ({
    zeitpunkt: "2026-11-19T18:00:00+01:00",
    intensitaet: 2,
    lokalisation: "schienbein_aussen",
    warnsignale: [],
    trainingAuswirkung: "keine",
    ...patch,
  });

  it("ist grün ohne Beschwerden", () => {
    const v = pruefeVertraeglichkeit(leer);
    expect(v.stufe).toBe("gruen");
    expect(v.steigernErlaubt).toBe(true);
    expect(v.laufenErlaubt).toBe(true);
  });

  it("wird bei jedem Warnsignal rot und empfiehlt die Abklärung", () => {
    for (const signal of ["zunehmend", "gangbild", "schwellung", "knochenschmerz"]) {
      const v = pruefeVertraeglichkeit({ ...leer, beschwerden: [b({ warnsignale: [signal] })] });
      expect(v.stufe).toBe("rot");
      expect(v.steigernErlaubt).toBe(false);
      expect(v.laufenErlaubt).toBe(false);
      expect(v.medizinischAbklaeren).toBe(true);
      expect(v.hinweise.join(" ")).toContain("keine Diagnose");
    }
  });

  it("stoppt das Laufen bei starken Beschwerden, auch ohne Warnsignal", () => {
    const v = pruefeVertraeglichkeit({ ...leer, beschwerden: [b({ intensitaet: 6 })] });
    expect(v.stufe).toBe("rot");
    expect(v.laufenErlaubt).toBe(false);
  });

  it("hält den Umfang bei moderaten Beschwerden, erlaubt aber das Laufen", () => {
    const v = pruefeVertraeglichkeit({ ...leer, beschwerden: [b({ intensitaet: 4 })] });
    expect(v.stufe).toBe("gelb");
    expect(v.steigernErlaubt).toBe(false);
    expect(v.laufenErlaubt).toBe(true);
  });

  it("wertet Tagebuch-Schmerzen wie Beschwerden", () => {
    expect(pruefeVertraeglichkeit({ ...leer, tagebuch: [{ datum: "2026-11-18", schmerzMax: 5 }] }).stufe).toBe("gelb");
    expect(pruefeVertraeglichkeit({ ...leer, tagebuch: [{ datum: "2026-11-18", schmerzMax: 8 }] }).stufe).toBe("rot");
  });

  it("bremst bei wiederholten leichten Fuss-/Schienbein-Meldungen", () => {
    const v = pruefeVertraeglichkeit({
      ...leer,
      beschwerden: [b({ intensitaet: 1 }), b({ intensitaet: 2, lokalisation: "fussruecken", zeitpunkt: "2026-11-17T08:00:00+01:00" })],
    });
    expect(v.stufe).toBe("gelb");
  });

  it("bremst, wenn die Vorwoche nicht absolviert wurde", () => {
    const v = pruefeVertraeglichkeit({ ...leer, vorwoche: { geplant: 2, absolviert: 1 } });
    expect(v.stufe).toBe("gelb");
  });

  it("ignoriert Beschwerden, die älter als 7 Tage sind, für die Stufe Rot", () => {
    const v = pruefeVertraeglichkeit({
      ...leer,
      beschwerden: [b({ intensitaet: 7, zeitpunkt: "2026-11-09T08:00:00+01:00" })],
    });
    expect(v.stufe).toBe("gruen");
  });
});

/* ------------------------------------------------------------------ */
describe("Übungsbibliothek", () => {
  const GELENKE: Gelenk[] = ["K", "N", "S", "H", "KN1", "F1", "Z1", "KN2", "F2", "Z2", "E1", "HA1", "E2", "HA2"];

  it("hat eindeutige IDs", () => {
    const ids = UEBUNGEN.map((u) => u.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("kennt jede Übung der Blöcke", () => {
    for (const id of [...MOBILITY_FUSS, ...MOBILITY_HUEFTE, ...BEINMODUL, ...BESTEHEND_MONTAG, ...BESTEHEND_DONNERSTAG]) {
      expect(uebung(id), id).toBeDefined();
    }
  });

  it("führt die bestehenden Übungen in der vorgegebenen Reihenfolge", () => {
    expect(BESTEHEND_MONTAG.map((id) => uebung(id)!.name)).toEqual([
      "Brustpresse",
      "Obere Brust an der Multipresse",
      "Schulterpresse an der Maschine",
      "Preacher Curls",
      "Hammercurls",
      "Einarmige Bizepscurls am Kabelturm",
    ]);
    // Routine laut Joëls Fragebogen (14.12.2026): Latzug statt Klimmzüge,
    // Rudern eng/breit statt Reverse Fly, Lower Back Extension nur noch donnerstags
    expect(BESTEHEND_DONNERSTAG.map((id) => uebung(id)!.name)).toEqual([
      "Latzug am Kabelturm",
      "Rudern, enger Griff",
      "Rudern, breiter Griff",
      "Trizeps Overhead am Kabelturm",
      "Trizeps Pushdown am Kabelturm",
      "Lower Back Extension (Eigengewicht)",
    ]);
  });

  it("gibt bestehenden Übungen keine Dosis vor", () => {
    for (const id of [...BESTEHEND_MONTAG, ...BESTEHEND_DONNERSTAG]) {
      expect(uebung(id)!.dosis).toBeUndefined();
      const k = alsKraftUebung(id);
      expect(k.bestehend).toBe(true);
      expect(dosisText(k)).toBe("wie gewohnt");
    }
  });

  it("beschreibt jede Mobility-Übung vollständig und mit Animation", () => {
    for (const id of [...MOBILITY_FUSS, ...MOBILITY_HUEFTE]) {
      const u = uebung(id)!;
      expect(u.startposition.length, id).toBeGreaterThan(10);
      expect(u.bewegungsablauf.length, id).toBeGreaterThan(10);
      expect(u.endposition.length, id).toBeGreaterThan(10);
      expect(u.technik.length, id).toBeGreaterThanOrEqual(2);
      expect(u.technik.length, id).toBeLessThanOrEqual(3);
      expect(u.haeufigeFehler.length, id).toBeGreaterThanOrEqual(1);
      expect(u.sicherheit.length, id).toBeGreaterThan(10);
      expect(u.dosis, id).toBeDefined();
      expect(u.animation, id).toBeDefined();
      expect(u.animation!.pfeile.length, id).toBeGreaterThanOrEqual(1);
    }
  });

  it("hat in jeder Animation vollständige Posen innerhalb der Zeichenfläche", () => {
    for (const u of UEBUNGEN.filter((x) => x.animation)) {
      for (const p of u.animation!.posen) {
        for (const g of GELENKE) {
          expect(p[g], `${u.id}.${g}`).toBeDefined();
          const [x, y] = p[g];
          expect(x, `${u.id}.${g}.x`).toBeGreaterThanOrEqual(4);
          expect(x, `${u.id}.${g}.x`).toBeLessThanOrEqual(196);
          expect(y, `${u.id}.${g}.y`).toBeGreaterThanOrEqual(4);
          expect(y, `${u.id}.${g}.y`).toBeLessThanOrEqual(BODEN_Y + 2);
        }
      }
      expect(u.animation!.dauerMs).toBeGreaterThan(300);
    }
  });

  it("formatiert die Dosis lesbar", () => {
    expect(dosisText(alsKraftUebung("beinpresse"))).toBe("3 × 8–12");
    expect(dosisText(alsKraftUebung("leg_extension"))).toBe("2 × 10–15");
    expect(dosisText(alsKraftUebung("kurzer_fuss"))).toBe("2 × 20 s/Seite");
  });
});

/* ------------------------------------------------------------------ */
describe("Figur-Animation", () => {
  it("interpoliert linear zwischen zwei Posen", () => {
    const ziel = { ...STAND, K: [120, 50] as [number, number] };
    expect(interpoliere(STAND, ziel, 0).K).toEqual(STAND.K);
    expect(interpoliere(STAND, ziel, 1).K).toEqual([120, 50]);
    expect(interpoliere(STAND, ziel, 0.5).K).toEqual([110, 40]);
  });

  it("läuft Start → Pause → Ende → Pause → Start", () => {
    expect(zyklusT(0, 1000, 500)).toBe(0);
    expect(zyklusT(500, 1000, 500)).toBeCloseTo(0.5);
    expect(zyklusT(1000, 1000, 500)).toBe(1);
    expect(zyklusT(1400, 1000, 500)).toBe(1);
    expect(zyklusT(2000, 1000, 500)).toBeCloseTo(0.5);
    expect(zyklusT(2700, 1000, 500)).toBe(0);
    expect(zyklusT(3000, 1000, 500)).toBe(0);
    expect(zyklusT(-500, 1000, 500)).toBe(0);
  });
});

/* ------------------------------------------------------------------ */
describe("Tagebuch", () => {
  const TYPEN: TagebuchTyp[] = ["lauf", "kraft", "marsch", "mobility", "ausdauer"];

  it("stellt pro Typ die allgemeinen Fragen und bleibt kurz", () => {
    for (const t of TYPEN) {
      const ids = FRAGEN[t].map((f) => f.id);
      for (const id of ["rpe", "befindenNach", "schmerzVor", "schmerzWaehrend", "schmerzNach", "notiz"]) {
        expect(ids, `${t}.${id}`).toContain(id);
      }
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.length).toBeLessThanOrEqual(14);
    }
  });

  it("stellt die typspezifischen Fragen", () => {
    const ids = (t: TagebuchTyp) => FRAGEN[t].map((f) => f.id);
    expect(ids("lauf")).toEqual(expect.arrayContaining(["beschwerdenOrt", "laufstilEinfluss", "paceEingehalten", "hfEingehalten", "beineFuesse", "schmerzFolgetag"]));
    expect(ids("kraft")).toEqual(expect.arrayContaining(["uebungenAbsolviert", "gewichteWdh", "technikSchwierig", "belasteteMuskeln", "belastungAngemessen"]));
    expect(ids("marsch")).toEqual(expect.arrayContaining(["distanzKm", "hoehenmeter", "dauerMin", "rucksackKg", "schuhwerk", "druckstellen", "beschwerdenOrt"]));
    expect(ids("mobility")).toEqual(expect.arrayContaining(["uebungenAbsolviert", "schwierigkeit", "beweglichkeitVor", "beweglichkeitNach", "unangenehm"]));
  });

  it("ordnet Plan- und Garmin-Typen zu", () => {
    expect(tagebuchTypFuerPlan("run_walk")).toBe("lauf");
    expect(tagebuchTypFuerPlan("wandern")).toBe("marsch");
    expect(tagebuchTypFuerPlan("mobility")).toBe("mobility");
    expect(tagebuchTypFuerPlan("ausdauer_ga")).toBe("ausdauer");
    expect(tagebuchTypFuerPlan("kraft_gym")).toBe("kraft");
    expect(tagebuchTypFuerPlan("beine")).toBe("kraft");
    expect(tagebuchTypFuerAktivitaet("trail_running")).toBe("lauf");
    expect(tagebuchTypFuerAktivitaet("hiking")).toBe("marsch");
    expect(tagebuchTypFuerAktivitaet("strength_training")).toBe("kraft");
    expect(tagebuchTypFuerAktivitaet("indoor_cycling")).toBe("ausdauer");
  });

  it("validiert Antworten streng", () => {
    const s = antwortenSchema("lauf");
    const ok = { rpe: 6, befindenNach: "gut", schmerzVor: 0, schmerzWaehrend: 2, schmerzNach: 1 };
    expect(s.safeParse(ok).success).toBe(true);
    expect(s.safeParse({ ...ok, beschwerdenOrt: ["schienbein_aussen", "fussruecken"], notiz: "Asphalt" }).success).toBe(true);
    expect(s.safeParse({ ...ok, rpe: 11 }).success).toBe(false);
    expect(s.safeParse({ ...ok, befindenNach: "super" }).success).toBe(false);
    expect(s.safeParse({ ...ok, unbekannt: 1 }).success).toBe(false);
    expect(s.safeParse({ rpe: 6 }).success).toBe(false);
    expect(s.safeParse({ ...ok, schmerzFolgetag: null }).success).toBe(true);
  });

  it("liest den höchsten Schmerzwert und erkennt Vollständigkeit", () => {
    expect(schmerzMaxAusAntworten({ schmerzVor: 1, schmerzWaehrend: 4, schmerzNach: 2, schmerzFolgetag: 6 })).toBe(6);
    expect(schmerzMaxAusAntworten(null)).toBe(0);
    expect(schmerzMaxAusAntworten({ rpe: 9 })).toBe(0);
    expect(istVollstaendig("lauf", { rpe: 6, befindenNach: "gut", schmerzVor: 0, schmerzWaehrend: 0, schmerzNach: 0 })).toBe(true);
    expect(istVollstaendig("lauf", { rpe: 6 })).toBe(false);
  });
});

/* ------------------------------------------------------------------ */
describe("Beschwerden", () => {
  it("bietet alle geforderten Lokalisationen", () => {
    expect(LOKALISATIONEN.map((l) => l.label)).toEqual([
      "Schienbein vorne",
      "Schienbein innen",
      "Schienbein aussen",
      "Fussrücken",
      "Fusssohle",
      "Ferse",
      "Innenknöchel",
      "Aussenknöchel",
      "Knie",
      "Hüfte",
      "Rücken",
      "Sonstiges",
    ]);
  });

  it("validiert die Eingabe", () => {
    const ok = {
      zeitpunkt: "2026-11-15T09:30:00+01:00",
      intensitaet: 3,
      lokalisation: "schienbein_aussen",
      seite: "rechts",
      art: "muskelkater",
    };
    const r = BeschwerdeSchema.safeParse(ok);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.warnsignale).toEqual([]);
      expect(r.data.trainingAuswirkung).toBe("keine");
    }
    expect(BeschwerdeSchema.safeParse({ ...ok, intensitaet: 11 }).success).toBe(false);
    expect(BeschwerdeSchema.safeParse({ ...ok, lokalisation: "ellbogen" }).success).toBe(false);
    expect(BeschwerdeSchema.safeParse({ ...ok, zeitpunkt: "gestern" }).success).toBe(false);
    expect(BeschwerdeSchema.safeParse({ ...ok, warnsignale: ["schwellung"] }).success).toBe(true);
  });

  it("erkennt lauf-relevante Stellen", () => {
    expect(istLaufRelevant("schienbein_innen")).toBe(true);
    expect(istLaufRelevant("fussruecken")).toBe(true);
    expect(istLaufRelevant("aussenknoechel")).toBe(true);
    expect(istLaufRelevant("ruecken")).toBe(false);
    expect(istLaufRelevant("sonstiges")).toBe(false);
  });
});
