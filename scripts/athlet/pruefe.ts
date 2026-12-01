/**
 * Deploy-Guard — läuft vor JEDEM Build (`pnpm build`, Vercel, CI).
 *
 *   node scripts/athlet/pruefe.ts            # prüfen, bei Fehlern Exit 1
 *   node scripts/athlet/pruefe.ts --deploy   # zusätzlich Migration, falls konfiguriert
 *
 * Prüft, dass diese Instanz eindeutig für EINEN Athleten gebaut wird und mit
 * SEINER Datenbank, SEINEM Garmin-Konto und SEINER Domain verbunden ist —
 * und mit keiner fremden. Gibt nie Zugangsdaten aus, nur Fingerprints.
 */
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ATHLETEN, ATHLETEN_IDS, type AthletId, type AthletenKonfiguration } from "../../config/athletes/index.ts";
import { datenbankFingerprint, garminFingerprint } from "../../config/athletes/fingerprint.ts";

const require = createRequire(import.meta.url);
const { loeseAthletAuf, leseLock } = require("../../config/athletes/aufloesen.cjs") as {
  loeseAthletAuf: (wurzel: string, env: Record<string, string | undefined>) => AthletId;
  leseLock: (wurzel: string) => AthletId | null;
};

type Env = Record<string, string | undefined>;

export interface Pruefergebnis {
  athlet: AthletId | null;
  fehler: string[];
  warnungen: string[];
  info: string[];
}

/** Pflichtvariablen einer produktiven Instanz (Werte werden nie ausgegeben) */
export const PFLICHT_ENV = [
  "APP_PASSWORD",
  "SESSION_SECRET",
  "INTERNAL_API_KEY",
  "DATABASE_URL",
  "TOKEN_ENC_KEY",
  "CRON_SECRET",
  "GARMIN_EMAIL",
  "GARMIN_PASSWORD",
] as const;

export function pruefeDeployment(
  wurzel: string,
  env: Env,
  athleten: Readonly<Record<AthletId, Readonly<AthletenKonfiguration>>> = ATHLETEN
): Pruefergebnis {
  const r: Pruefergebnis = { athlet: null, fehler: [], warnungen: [], info: [] };

  /* 1. Athlet eindeutig bestimmen (Lock-Datei ↔ ATHLETE_ID) */
  let id: AthletId;
  try {
    id = loeseAthletAuf(wurzel, env);
  } catch (e) {
    r.fehler.push(e instanceof Error ? e.message : String(e));
    return r;
  }
  r.athlet = id;
  const a = athleten[id]; // Import validiert bereits alle Konfigurationen (wirft sonst)
  const andere = ATHLETEN_IDS.filter((x) => x !== id).map((x) => athleten[x]);
  const lock = leseLock(wurzel);
  r.info.push(`Athlet: ${id} (${a.anzeigename}) · Generator ${a.training.generator} · Ziel ${a.ziel.kurz} ${a.ziel.datum}`);

  const aufVercel = env.VERCEL === "1";
  const produktion = env.VERCEL_ENV === "production";

  /* 2. Branch und Lock-Datei */
  const branch = env.VERCEL_GIT_COMMIT_REF ?? env.GITHUB_HEAD_REF ?? env.GITHUB_REF_NAME;
  // Produktiv: der Athleten-Branch und ggf. die persönliche Erweiterungs-Branch (z. B. `ben`)
  const erlaubt = [a.deployment.branch, ...(a.deployment.persoenlicherBranch ? [a.deployment.persoenlicherBranch] : [])];
  const fremdePersoenliche = andere.find((x) => x.deployment.persoenlicherBranch != null && x.deployment.persoenlicherBranch === branch);
  if (produktion) {
    if (!lock) r.fehler.push("Produktions-Build ohne config/athlete.lock — nur athlete/<id>-Branches dürfen produktiv deployt werden.");
    if (!branch || !erlaubt.includes(branch))
      r.fehler.push(`Produktions-Build vom Branch "${branch ?? "?"}" — erlaubt ist nur ${erlaubt.join(" oder ")}.`);
  } else if (branch?.startsWith("athlete/") && branch !== a.deployment.branch) {
    r.fehler.push(`Branch ${branch} baut Athlet "${id}" — erwartet ${a.deployment.branch}.`);
  } else if (fremdePersoenliche) {
    r.fehler.push(`Branch ${branch} gehört zu Athlet "${fremdePersoenliche.id}" — nicht zu "${id}".`);
  }

  /* 3. Vercel-Projekt und Domain */
  if (aufVercel) {
    const domain = env.VERCEL_PROJECT_PRODUCTION_URL?.replace(/^https?:\/\//, "").replace(/\/$/, "");
    if (!domain) r.warnungen.push("VERCEL_PROJECT_PRODUCTION_URL fehlt — Domain nicht prüfbar.");
    else if (!a.deployment.domains.includes(domain)) {
      const fremd = andere.find((o) => o.deployment.domains.includes(domain));
      r.fehler.push(
        fremd
          ? `Dieses Vercel-Projekt gehört zu "${fremd.id}" (${domain}) — falsche Athletenkonfiguration "${id}"!`
          : `Domain ${domain} ist für "${id}" nicht freigegeben (erlaubt: ${a.deployment.domains.join(", ")}).`
      );
    } else r.info.push(`Domain: ${domain}`);
  }

  /* 4. Pflichtvariablen (nur produktiv zwingend) */
  const fehlend = PFLICHT_ENV.filter((k) => !env[k]?.trim());
  if (produktion && fehlend.length) r.fehler.push(`Fehlende Umgebungsvariablen: ${fehlend.join(", ")}`);
  else if (aufVercel && fehlend.length) r.warnungen.push(`Nicht gesetzt: ${fehlend.join(", ")}`);
  if (env.TOKEN_ENC_KEY && !/^[0-9a-fA-F]{64}$/.test(env.TOKEN_ENC_KEY))
    r.fehler.push("TOKEN_ENC_KEY muss genau 64 Hex-Zeichen haben.");

  /* 5. Datenbank: eigene, nie eine fremde */
  const dbUrl = env.DATABASE_URL_UNPOOLED || env.DATABASE_URL;
  if (dbUrl) {
    let fp: string | null = null;
    try {
      fp = datenbankFingerprint(dbUrl);
    } catch {
      r.fehler.push("DATABASE_URL ist keine gültige URL.");
    }
    if (fp) {
      const fremd = andere.find((o) => o.deployment.datenbank.fingerprint === fp);
      if (fremd) r.fehler.push(`DATENBANK GEHÖRT ZU "${fremd.id}" — Build für "${id}" abgebrochen (Datentrennung).`);
      else if (a.deployment.datenbank.fingerprint && a.deployment.datenbank.fingerprint !== fp)
        r.fehler.push(`Datenbank-Fingerprint ${fp} passt nicht zu "${id}" (erwartet ${a.deployment.datenbank.fingerprint}).`);
      else if (!a.deployment.datenbank.fingerprint)
        r.warnungen.push(`Datenbank-Fingerprint für "${id}" noch nicht hinterlegt: ${fp} → in config/athletes/${id}.ts eintragen.`);
      else r.info.push(`Datenbank: ${a.deployment.datenbank.anbieter} · Fingerprint ${fp} ✓`);
    }
  } else if (aufVercel) r.warnungen.push("Keine DATABASE_URL — Datenbank nicht prüfbar.");

  /* 6. Garmin-Konto: eigenes, nie ein fremdes */
  if (env.GARMIN_EMAIL?.trim()) {
    const fp = garminFingerprint(env.GARMIN_EMAIL);
    const fremd = andere.find((o) => o.garmin.kontoFingerprint === fp);
    if (fremd) r.fehler.push(`GARMIN-KONTO GEHÖRT ZU "${fremd.id}" — Build für "${id}" abgebrochen (Datentrennung).`);
    else if (a.garmin.kontoFingerprint && a.garmin.kontoFingerprint !== fp)
      r.fehler.push(`Garmin-Fingerprint ${fp} passt nicht zu "${id}" (erwartet ${a.garmin.kontoFingerprint}).`);
    else if (!a.garmin.kontoFingerprint)
      r.warnungen.push(`Garmin-Fingerprint für "${id}" noch nicht hinterlegt: ${fp} → in config/athletes/${id}.ts eintragen.`);
    else r.info.push(`Garmin-Konto: Fingerprint ${fp} ✓`);
  }

  return r;
}

/* ---------------------------- CLI ---------------------------- */
const istHaupt = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (istHaupt) {
  const wurzel = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const deploy = process.argv.includes("--deploy");
  const e = pruefeDeployment(wurzel, process.env);
  for (const z of e.info) console.log(`✓ ${z}`);
  for (const z of e.warnungen) console.warn(`⚠ ${z}`);
  for (const z of e.fehler) console.error(`✗ ${z}`);
  if (e.fehler.length) {
    console.error(`\nDeploy-Guard: ${e.fehler.length} Fehler — Build abgebrochen.`);
    process.exit(1);
  }
  if (deploy && e.athlet && ATHLETEN[e.athlet].deployment.migrationBeimBuild) {
    console.log("→ Migration (deployment.migrationBeimBuild)");
    const m = spawnSync("node", ["scripts/db/migrate.mjs"], { cwd: wurzel, stdio: "inherit" });
    if (m.status !== 0) process.exit(m.status ?? 1);
  }
  console.log("Deploy-Guard: OK");
}
