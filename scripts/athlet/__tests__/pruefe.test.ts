import { describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pruefeDeployment, PFLICHT_ENV } from "../pruefe";
import { ATHLETEN, ATHLETEN_IDS, type AthletId, type AthletenKonfiguration } from "@/config/athletes";
import { datenbankFingerprint, garminFingerprint } from "@/config/athletes/fingerprint";

/** Projektwurzel mit optionaler Lock-Datei (wie auf athlete/<id>) */
function wurzel(lock?: string): string {
  const w = mkdtempSync(path.join(tmpdir(), "athlet-"));
  mkdirSync(path.join(w, "config"));
  if (lock) writeFileSync(path.join(w, "config", "athlete.lock"), lock + "\n");
  return w;
}

/* Synthetische Zugangsdaten je Athlet — Registry mit passenden Fingerprints */
const zugang = (id: AthletId) => ({
  DATABASE_URL: `postgres://postgres.${id}:pw@aws-0-eu.pooler.supabase.com:6543/postgres`,
  GARMIN_EMAIL: `${id}@beispiel.ch`,
});
const registry = Object.fromEntries(
  ATHLETEN_IDS.map((id) => {
    const a = structuredClone(ATHLETEN[id]) as AthletenKonfiguration;
    a.deployment.datenbank.fingerprint = datenbankFingerprint(zugang(id).DATABASE_URL);
    a.garmin.kontoFingerprint = garminFingerprint(zugang(id).GARMIN_EMAIL);
    return [id, a];
  })
) as Record<AthletId, AthletenKonfiguration>;

const prodEnv = (id: AthletId, zugangVon: AthletId = id) => ({
  ...Object.fromEntries(PFLICHT_ENV.map((k) => [k, "x"])),
  TOKEN_ENC_KEY: "a".repeat(64),
  ...zugang(zugangVon),
  VERCEL: "1",
  VERCEL_ENV: "production",
  VERCEL_GIT_COMMIT_REF: `athlete/${id}`,
  VERCEL_PROJECT_PRODUCTION_URL: ATHLETEN[id].deployment.domains[0],
});

describe("Deploy-Guard", () => {
  it.each(ATHLETEN_IDS)("korrektes Produktions-Deployment für %s ist erlaubt", (id) => {
    const r = pruefeDeployment(wurzel(id), prodEnv(id), registry);
    expect(r.fehler).toEqual([]);
    expect(r.athlet).toBe(id);
  });

  // Alle sechs Richtungen: Instanz von A mit Datenbank/Garmin-Konto von B
  for (const a of ATHLETEN_IDS)
    for (const b of ATHLETEN_IDS.filter((x) => x !== a))
      it(`${a} mit Daten von ${b} wird abgebrochen`, () => {
        const r = pruefeDeployment(wurzel(a), prodEnv(a, b), registry);
        expect(r.fehler.join("\n")).toMatch(new RegExp(`DATENBANK GEHÖRT ZU "${b}"`));
        expect(r.fehler.join("\n")).toMatch(new RegExp(`GARMIN-KONTO GEHÖRT ZU "${b}"`));
      });

  it("ohne Lock-Datei und ohne ATHLETE_ID: kein Build (keine geratene Auswahl)", () => {
    expect(pruefeDeployment(wurzel(), {}, registry).fehler[0]).toMatch(/Kein Athlet festgelegt/);
  });

  it("ATHLETE_ID widerspricht der Lock-Datei", () => {
    expect(pruefeDeployment(wurzel("me"), { ATHLETE_ID: "jere" }, registry).fehler[0]).toMatch(/widerspricht/);
  });

  it("Produktion nur vom eigenen athlete/-Branch und mit Lock-Datei", () => {
    const vonMain = pruefeDeployment(wurzel("me"), { ...prodEnv("me"), VERCEL_GIT_COMMIT_REF: "main" }, registry);
    expect(vonMain.fehler.join()).toMatch(/erlaubt ist nur athlete\/me/);
    const ohneLock = pruefeDeployment(wurzel(), { ...prodEnv("me"), ATHLETE_ID: "me" }, registry);
    expect(ohneLock.fehler.join()).toMatch(/ohne config\/athlete\.lock/);
  });

  it("Vercel-Projekt eines anderen Athleten wird erkannt", () => {
    const r = pruefeDeployment(wurzel("me"), { ...prodEnv("me"), VERCEL_PROJECT_PRODUCTION_URL: ATHLETEN.jere.deployment.domains[0] }, registry);
    expect(r.fehler.join()).toMatch(/gehört zu "jere"/);
  });

  it("fehlende Pflichtvariablen und ungültiger Schlüssel stoppen den Produktions-Build", () => {
    const env: Record<string, string | undefined> = { ...prodEnv("joel"), APP_PASSWORD: "", TOKEN_ENC_KEY: "kurz" };
    const r = pruefeDeployment(wurzel("joel"), env, registry);
    expect(r.fehler.join()).toMatch(/APP_PASSWORD/);
    expect(r.fehler.join()).toMatch(/TOKEN_ENC_KEY/);
  });

  it("noch nicht hinterlegter Fingerprint: Warnung, aber fremde Daten bleiben gesperrt", () => {
    const reg = structuredClone(registry);
    reg.jere.deployment.datenbank.fingerprint = null;
    const ok = pruefeDeployment(wurzel("jere"), prodEnv("jere"), reg);
    expect(ok.fehler).toEqual([]);
    expect(ok.warnungen.join()).toMatch(/noch nicht hinterlegt/);
    const fremd = pruefeDeployment(wurzel("jere"), prodEnv("jere", "me"), reg);
    expect(fremd.fehler.join()).toMatch(/DATENBANK GEHÖRT ZU "me"/);
  });
});
