/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS, damit next.config.ts und Node-Skripte dieselbe Auflösung nutzen */
/**
 * Bestimmt die Athleten-ID für Build, Dev und Tests — deterministisch, nie
 * geraten. Reihenfolge:
 *   1. `config/athlete.lock` (nur auf den Branches athlete/<id> vorhanden)
 *   2. Umgebungsvariable ATHLETE_ID
 * Sind beide gesetzt, MÜSSEN sie übereinstimmen. Fehlt beides → Fehler.
 * Keine Auswahl über Browser-Parameter, Hostnamen oder Zufall.
 */
const { existsSync, readFileSync } = require("node:fs");
const path = require("node:path");

const IDS = ["me", "joel", "jere"];

function leseLock(wurzel) {
  const datei = path.join(wurzel, "config", "athlete.lock");
  if (!existsSync(datei)) return null;
  const id = readFileSync(datei, "utf8").trim();
  if (!IDS.includes(id)) throw new Error(`config/athlete.lock enthält unbekannte ID "${id}" (erlaubt: ${IDS.join(", ")})`);
  return id;
}

function loeseAthletAuf(wurzel, env = process.env) {
  const lock = leseLock(wurzel);
  const umgebung = env.ATHLETE_ID?.trim() || null;
  if (umgebung && !IDS.includes(umgebung)) throw new Error(`ATHLETE_ID="${umgebung}" ist unbekannt (erlaubt: ${IDS.join(", ")})`);
  if (lock && umgebung && lock !== umgebung)
    throw new Error(`ATHLETE_ID="${umgebung}" widerspricht config/athlete.lock ("${lock}") — falsche Instanz?`);
  const id = lock ?? umgebung;
  if (!id)
    throw new Error(
      "Kein Athlet festgelegt. Auf main: ATHLETE_ID=me|joel|jere setzen (z. B. `ATHLETE_ID=me pnpm dev`). " +
        "Auf athlete/<id> kommt die ID aus config/athlete.lock."
    );
  return id;
}

function konfigPfad(wurzel, id) {
  return path.join(wurzel, "config", "athletes", `${id}.ts`);
}

module.exports = { IDS, leseLock, loeseAthletAuf, konfigPfad };
