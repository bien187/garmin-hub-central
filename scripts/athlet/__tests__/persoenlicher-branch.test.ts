import { describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pruefeDeployment, PFLICHT_ENV } from "../pruefe";
import { ATHLETEN, ATHLETEN_IDS, type AthletId, type AthletenKonfiguration } from "@/config/athletes";
import { athletenSchema } from "@/config/athletes/schema";
import { datenbankFingerprint, garminFingerprint } from "@/config/athletes/fingerprint";

/**
 * Persönliche Erweiterungs-Branch (`deployment.persoenlicherBranch`, z. B.
 * `ben` mit dem Gym-Bereich): darf nur die eigene Instanz produktiv bauen.
 */

function wurzel(lock?: string): string {
  const w = mkdtempSync(path.join(tmpdir(), "athlet-"));
  mkdirSync(path.join(w, "config"));
  if (lock) writeFileSync(path.join(w, "config", "athlete.lock"), lock + "\n");
  return w;
}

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

const prodEnv = (id: AthletId, branch: string) => ({
  ...Object.fromEntries(PFLICHT_ENV.map((k) => [k, "x"])),
  TOKEN_ENC_KEY: "a".repeat(64),
  ...zugang(id),
  VERCEL: "1",
  VERCEL_ENV: "production",
  VERCEL_GIT_COMMIT_REF: branch,
  VERCEL_PROJECT_PRODUCTION_URL: ATHLETEN[id].deployment.domains[0],
});

const mitPersoenlicher = ATHLETEN_IDS.filter((id) => ATHLETEN[id].deployment.persoenlicherBranch != null);

describe("Persönliche Erweiterungs-Branch", () => {
  it("ist eindeutig und kollidiert mit keinem Athleten-Branch", () => {
    const persoenlich = mitPersoenlicher.map((id) => ATHLETEN[id].deployment.persoenlicherBranch);
    expect(new Set(persoenlich).size).toBe(persoenlich.length);
    for (const b of persoenlich) {
      expect(ATHLETEN_IDS.map((id) => ATHLETEN[id].deployment.branch)).not.toContain(b);
    }
  });

  it("Schema lehnt main und Branches mit Schrägstrich ab", () => {
    for (const b of ["main", "athlete/me", "feature/gym"]) {
      const a = structuredClone(ATHLETEN.me) as AthletenKonfiguration;
      a.deployment.persoenlicherBranch = b;
      expect(athletenSchema.safeParse(a).success, b).toBe(false);
    }
  });

  it.each(mitPersoenlicher)("%s: Produktion von der eigenen persönlichen Branch ist erlaubt", (id) => {
    const r = pruefeDeployment(wurzel(id), prodEnv(id, ATHLETEN[id].deployment.persoenlicherBranch!), registry);
    expect(r.fehler).toEqual([]);
  });

  it.each(mitPersoenlicher)("%s: Athleten-Branch bleibt produktiv erlaubt, main nicht", (id) => {
    expect(pruefeDeployment(wurzel(id), prodEnv(id, ATHLETEN[id].deployment.branch), registry).fehler).toEqual([]);
    expect(pruefeDeployment(wurzel(id), prodEnv(id, "main"), registry).fehler.join()).toMatch(/erlaubt ist nur/);
  });

  for (const besitzer of mitPersoenlicher)
    for (const fremd of ATHLETEN_IDS.filter((x) => x !== besitzer))
      it(`${fremd} darf die persönliche Branch von ${besitzer} weder produktiv noch als Preview bauen`, () => {
        const b = ATHLETEN[besitzer].deployment.persoenlicherBranch!;
        expect(pruefeDeployment(wurzel(fremd), prodEnv(fremd, b), registry).fehler.join()).toMatch(/erlaubt ist nur/);
        const preview = pruefeDeployment(wurzel(fremd), { ATHLETE_ID: fremd, VERCEL_GIT_COMMIT_REF: b }, registry);
        expect(preview.fehler.join()).toMatch(new RegExp(`gehört zu Athlet "${besitzer}"`));
      });
});
