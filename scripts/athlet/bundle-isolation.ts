/**
 * Prüft einen fertigen Build (`.next/`) auf Daten ANDERER Athleten.
 *
 *   ATHLETE_ID=me pnpm build && ATHLETE_ID=me node scripts/athlet/bundle-isolation.ts
 *
 * Fehlschlag, wenn Zieltermine, Easter Eggs, Domains, Projekt-IDs,
 * Fingerprints, Rekrutierungswerte oder Profilnamen eines anderen Athleten im
 * Client- oder Server-Bundle stehen (Source-Maps ausgenommen: sie enthalten
 * Code-Kommentare und werden nicht ausgeliefert). Gegenprobe: die eigenen
 * Marker MÜSSEN vorkommen, sonst prüft der Scan ins Leere.
 */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { ATHLETEN, ATHLETEN_IDS, type AthletId, type AthletenKonfiguration } from "../../config/athletes/index.ts";

const wurzel = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { loeseAthletAuf } = createRequire(import.meta.url)("../../config/athletes/aufloesen.cjs") as {
  loeseAthletAuf: (w: string, env: NodeJS.ProcessEnv) => AthletId;
};

export function marker(a: Readonly<AthletenKonfiguration>): string[] {
  return [
    a.ziel.datum,
    a.ziel.datumTag2,
    a.design.easterEgg,
    a.design.beschreibung,
    ...a.deployment.domains,
    a.deployment.vercelProjektId,
    a.deployment.datenbank.fingerprint,
    a.garmin.kontoFingerprint,
    `"${a.profil.name}"`,
    ...(a.training.rekrutierung?.disziplinen.map((d) => `"${d.resultat}"`) ?? []),
  ].filter((m): m is string => !!m);
}

function dateien(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) return f === "cache" ? [] : dateien(p);
    return /\.(js|json|html|rsc|body|css)$/.test(f) && !f.endsWith(".map") ? [p] : [];
  });
}

const id = loeseAthletAuf(wurzel, process.env);
const next = path.join(wurzel, ".next");
if (!existsSync(path.join(next, "BUILD_ID"))) {
  console.error("Kein Build gefunden — zuerst `pnpm build`.");
  process.exit(1);
}
const text = dateien(next).map((f) => [path.relative(wurzel, f), readFileSync(f, "utf8")] as const);

const fremd: string[] = [];
for (const andere of ATHLETEN_IDS.filter((x) => x !== id)) {
  for (const m of marker(ATHLETEN[andere])) {
    const treffer = text.filter(([, t]) => t.includes(m)).map(([f]) => f);
    if (treffer.length) fremd.push(`${andere}: ${m} → ${treffer.slice(0, 3).join(", ")}`);
  }
}
const eigene = marker(ATHLETEN[id]).filter((m) => text.some(([, t]) => t.includes(m)));

if (fremd.length) {
  console.error(`✗ Build für "${id}" enthält Daten anderer Athleten:\n  ${fremd.join("\n  ")}`);
  process.exit(1);
}
if (eigene.length < 2) {
  console.error(`✗ Gegenprobe fehlgeschlagen: kaum eigene Marker von "${id}" im Build — Scan ungültig.`);
  process.exit(1);
}
console.log(`✓ Bundle-Isolation "${id}": ${text.length} Dateien, keine fremden Daten (${eigene.length} eigene Marker gefunden).`);
