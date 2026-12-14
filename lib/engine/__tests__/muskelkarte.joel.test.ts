import { describe, expect, it } from "vitest";
import { kraftSatzAusZeile, lastenAusPlan } from "../muscle";
import { muskelLastenAktivitaet } from "../muskel-aktivitaet";
import { MUSKEL_KALIBRIERUNG } from "../muskel-athlet";
import { planUebungenRs } from "../rs/muskelkarte";
import { alsKraftUebung, BEINMODUL, BESTEHEND_DONNERSTAG, BESTEHEND_MONTAG } from "../rs/uebungen";

/**
 * Joël: freies Krafttraining an Maschinen, Runde pro Satz, Übungen in
 * Connect korrigiert, Beinmodul in derselben Aktivität. Vorher war nach dem
 * Gym „gar nichts eingefärbt".
 */
const struktur = (ids: string[]) => ({ uebungen: ids.map((id) => alsKraftUebung(id)) });
const opts = { koerpergewichtKg: 70, kal: MUSKEL_KALIBRIERUNG };
const krafttraining = (saetze: ReturnType<typeof kraftSatzAusZeile>[], plan: ReturnType<typeof planUebungenRs> | null) => ({
  typ: "strength_training",
  name: "Krafttraining",
  distanzM: 0,
  hmAuf: 0,
  hmAb: 0,
  manualMuscleTemplate: null,
  trimp: 50,
  saetze,
  plan,
});

describe("Joël: Gym-Einheiten auf der Körperkarte", () => {
  it("Maschinen-Sätze ohne gezählte Wiederholungen zählen (Dauer der Runde)", () => {
    const saetze = [
      ...[45, 45].map((kg) => kraftSatzAusZeile({ uebungName: "CHEST_PRESS", garminName: "CHEST_PRESS", saetze: 1, wdh: 0, gewichtKg: kg, dauerS: 40 })),
      ...[14, 14].map((kg) => kraftSatzAusZeile({ uebungName: "CURL", garminName: "EZ_BAR_PREACHER_CURL", saetze: 1, wdh: 0, gewichtKg: kg, dauerS: 35 })),
    ];
    const r = muskelLastenAktivitaet(krafttraining(saetze, null), opts);
    expect(r.quelle).toBe("saetze");
    expect(r.lasten.brust!).toBeGreaterThan(30);
    expect(r.lasten.bizeps!).toBeGreaterThan(30);
  });

  it("ohne brauchbare Sätze: Montag aus dem Plan, Oberkörper UND Beinmodul", () => {
    const plan = planUebungenRs(struktur([...BESTEHEND_MONTAG, ...BEINMODUL]));
    const r = muskelLastenAktivitaet(krafttraining([], plan), opts);
    expect(r.quelle).toBe("plan");
    for (const m of ["brust", "schultern", "bizeps", "quadrizeps", "hamstrings"] as const) {
      expect(r.lasten[m], m).toBeGreaterThan(50);
    }
    expect(r.lasten.waden!).toBeGreaterThan(20); // Wadenheben laut Plan
    expect(r.lasten.oberer_ruecken_lat ?? 0).toBe(0);
  });

  it("Donnerstag: Latzug, Rudern eng/breit, Trizeps, unterer Rücken", () => {
    const l = lastenAusPlan(planUebungenRs(struktur(BESTEHEND_DONNERSTAG)), MUSKEL_KALIBRIERUNG.referenzSaetze);
    expect(l.oberer_ruecken_lat!).toBeGreaterThan(80);
    expect(l.ruecken_mitte!).toBeGreaterThan(80);
    expect(l.trizeps!).toBeGreaterThan(80);
    expect(l.unterer_ruecken!).toBeGreaterThan(0);
  });

  it("ältere Pläne mit abgesetzten Übungen zählen deren Nachfolger", () => {
    const alt = planUebungenRs(
      struktur(["reverse_fly_maschine", "klimmzuege_band", "trizeps_overhead_kabel", "trizeps_pushdown_kabel", "lower_back_extension"])
    );
    const ref = MUSKEL_KALIBRIERUNG.referenzSaetze;
    const l = lastenAusPlan(alt, ref);
    const neu = lastenAusPlan(planUebungenRs(struktur(BESTEHEND_DONNERSTAG)), ref);
    expect(Object.keys(l).sort()).toEqual(Object.keys(neu).sort());
    for (const [m, x] of Object.entries(neu)) expect(l[m as keyof typeof l], m).toBeCloseTo(x as number, 6);
    // Nachfolger nicht doppelt, wenn der Plan sie schon enthält
    expect(planUebungenRs(struktur(["klimmzuege_band", "latzug_kabel"]))).toHaveLength(1);
  });

  it("Rumpf-Tag als „andere Aktivität“: Halteübungen zählen halb", () => {
    const plan = planUebungenRs(struktur(["dead_bug", "plank", "seitstuetz"]));
    expect(plan.length).toBeGreaterThan(0);
    for (const u of plan) expect(u.faktor).toBe(0.5);
    const r = muskelLastenAktivitaet({ ...krafttraining([], plan), typ: "other" }, opts);
    expect(r.quelle).toBe("plan");
    expect(r.lasten.bauch!).toBeGreaterThan(0);
  });
});
