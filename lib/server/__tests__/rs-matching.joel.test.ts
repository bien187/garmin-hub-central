// RS-Trainingssystem (Joël): Zuordnung Plan ↔ Aktivität und Garmin-Standard je Plan-Typ
// (Regeln aus garmin-hub-joel 83c7852, lib/server/compute.ts bzw. plan-service.ts)
import { describe, expect, it } from "vitest";
import { zielplanMatchRegel } from "../zielplan-matching";
import { standardSyncToGarmin } from "../plan-sync";
import { RS_PLAN } from "@/lib/engine/variante";
import { PROFIL_DEFAULTS } from "@/lib/profil-typen";

const regel = (typ: string, struktur: unknown = null) => zielplanMatchRegel({ typ, struktur });

describe("RS-Trainingssystem: Zuordnung", () => {
  it("plant über rs-gym", () => {
    expect(RS_PLAN).toBe(true);
  });

  it("ordnet jeden Plan-Typ der passenden Aktivitätsart zu", () => {
    for (const t of ["lauf_z2", "run_walk", "langer_lauf", "intervalle"]) expect(regel(t).braucht).toBe("lauf");
    for (const t of ["wandern", "marsch"]) expect(regel(t).braucht).toBe("gehen");
    for (const t of ["ausdauer_ga", "alternativ"]) expect(regel(t).braucht).toBe("ausdauer");
    for (const t of ["kraft_gym", "kraft_core", "beine"]) expect(regel(t).braucht).toBe("kraft");
    expect(regel("mobility").braucht).toBe("mobility");
    expect(regel("ruhe").braucht).toBeNull();
  });

  it("bestimmt den Tag in Schweizer Zeit und prüft die Dauer nur mit Struktur", () => {
    expect(regel("lauf_z2").tagZurich).toBe(true);
    expect(regel("lauf_z2").erwartetS).toBeNull();
    const struktur = { schritte: [{ dauerTyp: "zeit", dauerWert: 1800 }] };
    expect(regel("lauf_z2", struktur).erwartetS).toBe(1800);
  });

  it("schickt Gym, Mobility, Ergometer und Wandern nicht an Garmin", () => {
    for (const t of ["kraft_gym", "kraft_core", "beine", "mobility", "ruhe", "alternativ", "ausdauer_ga", "wandern"])
      expect(standardSyncToGarmin(t), t).toBe(false);
    for (const t of ["lauf_z2", "run_walk"]) expect(standardSyncToGarmin(t), t).toBe(true);
  });
});

describe("RS-Trainingssystem: Profil", () => {
  it("übernimmt Start, Start- und Zielgewicht aus der Konfiguration", () => {
    expect(PROFIL_DEFAULTS.trainingsStart).toBe("2026-11-11");
    expect(PROFIL_DEFAULTS.startGewichtKg).toBe(106);
    expect(PROFIL_DEFAULTS.zielGewichtKg).toBe(99.9);
    expect(PROFIL_DEFAULTS.geburtsjahr).toBe(2007);
    expect(Math.round(PROFIL_DEFAULTS.wochenBudgetH * 60)).toBe(330);
  });
});
