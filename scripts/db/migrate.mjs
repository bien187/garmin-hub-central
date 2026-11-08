/**
 * Legt die Tabellen in der eigenen Datenbank an (Neon über Vercel Storage
 * oder Supabase) — ohne SQL-Editor.
 *
 * Läuft automatisch bei jedem Vercel-Deployment vor dem Build
 * (`buildCommand` in vercel.json) — dort stehen die Neon-Zugangsdaten zur
 * Verfügung. Lokal: DATABASE_URL in .env.local setzen, dann `pnpm db:migrate`.
 * (`vercel env pull` liefert „Sensitive"-Variablen wie die Neon-URLs leer.)
 *
 * Mehrfach ausführbar: 0000 wird übersprungen, wenn die Tabellen schon
 * existieren — dann ergänzt angleichen.sql fehlende Tabellen/Spalten (z. B.
 * Joëls älteres Schema). Alle übrigen Dateien sind idempotent. Reihenfolge:
 * scripts/db/migrationsplan.mjs. Gibt keine Zugangsdaten aus.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { migrationsplan } from "./migrationsplan.mjs";

const wurzel = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

// .env.local einlesen, ohne bereits gesetzte Variablen zu überschreiben
const envDatei = path.join(wurzel, ".env.local");
if (existsSync(envDatei)) {
  for (const zeile of readFileSync(envDatei, "utf8").split("\n")) {
    const m = zeile.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || process.env[m[1]] != null) continue;
    process.env[m[1]] = m[2].replace(/^"(.*)"$/, "$1").replace(/^'(.*)'$/, "$1");
  }
}

const roh = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!roh) {
  console.error(
    "Keine DATABASE_URL gefunden (oder leer). Hinweis: `vercel env pull` liefert Sensitive-Variablen leer — " +
      "die Migration läuft deshalb automatisch beim Vercel-Deployment. Lokal die URL selbst in .env.local eintragen."
  );
  process.exit(1);
}
const u = new URL(roh);
u.searchParams.delete("channel_binding");
// Supabase: Transaction-Pooler (6543) → Session-Pooler (5432)
if (u.hostname.includes("pooler.supabase.com") && u.port === "6543") u.port = "5432";
// Neon: direkter Endpoint statt Pooler
if (u.hostname.endsWith(".neon.tech")) u.hostname = u.hostname.replace("-pooler.", ".");
const lokal = ["localhost", "127.0.0.1"].includes(u.hostname);

const sql = postgres(u.toString(), { max: 1, ssl: lokal ? false : "require", onnotice: () => {} });
console.log(`Datenbank: ${u.hostname} / ${u.pathname.slice(1)}`);

const existiert = async (tabelle) =>
  (await sql`select to_regclass(${"public." + tabelle}) as t`)[0].t != null;

async function fuehreAus(datei) {
  const text = readFileSync(path.join(wurzel, "drizzle", datei), "utf8");
  const befehle = text.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean);
  await sql.begin(async (tx) => {
    for (const b of befehle) await tx.unsafe(b);
  });
  console.log(`✓ ${datei} (${befehle.length} Befehle)`);
}

try {
  const bestehend = await existiert("activities");
  if (bestehend) console.log("• bestehende Datenbank: 0000_init.sql übersprungen, angleichen.sql ergänzt Fehlendes");
  for (const datei of migrationsplan(bestehend)) await fuehreAus(datei);
  const [{ n }] = await sql`select count(*)::int as n from information_schema.tables where table_schema = 'public'`;
  console.log(`Fertig: ${n} Tabellen in der Datenbank.`);
} catch (e) {
  console.error("Migration fehlgeschlagen:", e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await sql.end();
}
