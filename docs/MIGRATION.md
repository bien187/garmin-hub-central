# Migration in das zentrale Repository

Durchgeführt am 08./09.11.2026. Die ursprünglichen Repositories und
Deployments wurden **nicht verändert**.

## Ursprüngliche Repositories

| Repository | Sichtbarkeit | Stand bei der Migration | Weitere Refs |
|---|---|---|---|
| `bien187/garmin-hub` (Ben) | public | `main` = `ba32716` (73 Commits) | `feature/public-demo`, `v1.2`, lokal `wip/vor-session-2026-11-04` |
| `bien187/garmin-hub-jere` | private | `main` = `dee42c6` (80 Commits, Fork von `8365f95`) | lokal `upstream-main` |
| `bien187/garmin-hub-joel` | private | `main` = `96d49f8`, `feature/schlaf-tracking` = `ac8d3c5` (4/5 Commits) | – |

`bien187/garmin-hub-central` wurde vor dem ersten Push auf **privat**
gestellt (die Repositories von Joël und Jere sind privat).

## Sicherungen

Vor jeder Änderung: `~/Desktop/GitHub/Garmin/_backup-2026-11-08/`
mit `git bundle --all` je Repository (verifiziert), Liste aller Refs und Liste
der nicht versionierten Dateien. Wiederherstellen:
`git clone _backup-2026-11-08/GarminHQ.bundle garmin-hub-wiederhergestellt`.

Nicht versionierte Dateien in `GarminHQ` (iCloud-Duplikate „… 2.tsx/.md")
wurden nicht übernommen und nicht gelöscht.

## Git-Historie

- **`main`** beginnt mit Bens vollständiger Historie (`ba32716`) und
  **mergt Jeres Historie** (`8725c7e`: gemeinsamer Vorfahre `8365f95`, ein
  Konflikt in `flyover-graph.tsx`, aufgelöst zugunsten beider Änderungen).
  Danach folgen die Umbau-Commits (Konfiguration, Joël-Port, Tests/CI, Doku).
- **Joëls Historie** ist ohne gemeinsamen Vorfahren. Sie wird auf
  `athlete/joel` per `git merge -s ours --allow-unrelated-histories`
  angehängt: Alle 5 Commits sind über `git log athlete/joel` erreichbar, ihr
  Dateistand ersetzt aber nichts — der Code kommt aus `main`.
- Archiv-Branches mit allen übrigen Original-Refs:
  `archive/me/feature-public-demo`, `archive/me/v1.2`,
  `archive/me/wip-vor-session-2026-11-04`, `archive/joel/main`,
  `archive/joel/feature-schlaf-tracking`, `archive/jere/main`.

## Neue Branches

| Branch | Inhalt |
|---|---|
| `main` | gemeinsame Codebasis, alle drei Generatoren und Features |
| `athlete/me` | `main` + `config/athlete.lock` = `me` |
| `athlete/joel` | `main` + `config/athlete.lock` = `joel` + Joëls Original-Historie |
| `athlete/jere` | `main` + `config/athlete.lock` = `jere` |

## Neue Athletenkonfigurationen

`config/athletes/me.ts`, `joel.ts`, `jere.ts` — Werte aus den jeweiligen
Original-Apps (Profil-Standards, Termine, Phasen, Zielwerte, Ausrüstung,
Texte, Vercel-Projekte). Annahmen, die vor dem Umstieg zu prüfen sind:

- **Joël:** `ausruestung.klimmzugstange = false` (im Original „noch offen"),
  `marschgewichtKg = 15` (Maximum seiner Rucksackmärsche), `niveau = fit`.
  Gym-Tage Mo/Do, Rumpf Mi und RS-Datum 15.02.2027 kommen jetzt aus der
  Konfiguration — **hatte Joël sie in seinen Einstellungen geändert**, gelten
  seine gespeicherten Werte nicht mehr (siehe Prüfung unten).
- **Jere:** DB- und Garmin-Fingerprint fehlen (Zugangsdaten nur in Vercel);
  Werte aus dem ersten Build-Log eintragen.

## Datenbanken

Es gibt **keine gemeinsame Datenbank**; jede Instanz behält ihre eigene.
Daten wurden nirgends kopiert oder verschoben.

- **Ben, Jere:** Schema unverändert kompatibel. Neu ist nur die leere Tabelle
  `benchmarks` (RS-Werte-Tab) — legt `pnpm db:migrate` an
  (`0003_rs_messwerte.sql`, idempotent). Bei Jere passiert das automatisch
  beim Build, bei Ben einmalig manuell (optional; die Tabelle wird nur bei
  Joël genutzt).
- **Joël:** älteres Schema. `drizzle/angleichen.sql` ergänzt **additiv**
  alle fehlenden Tabellen, Spalten und Indexe (nichts wird gelöscht oder
  geändert; `activity_metrics` bleibt bestehen). Getestet mit Joëls
  Original-Schema in PGlite inkl. Bestandsdaten und zweitem Lauf
  (`lib/db/__tests__/migration.test.ts`).

### Joël: Ablauf vor der Umstellung

1. **Backup:** Supabase → *Database → Backups* bzw.
   `pg_dump "$DATABASE_URL" > joel-vor-migration.sql` (Session-Pooler-URL, Port 5432).
2. **Einstellungen prüfen** (SQL Editor):
   `select value from app_settings where key = 'profil';`
   Weichen `rsDatum`, `gymTage`, `coreTag` oder `wochenBudgetMin` von
   `config/athletes/joel.ts` ab (15.02.2027, [0,3], 2, 330), die Konfiguration
   per PR anpassen.
3. **Migration** lokal gegen seine Datenbank (aus `athlete/joel`):
   `DATABASE_URL=… pnpm db:migrate` → erwartet „bestehende Datenbank:
   … angleichen.sql ergänzt Fehlendes" und „Fertig: … Tabellen".
   Danach optional `deployment.migrationBeimBuild = true`.
4. **Vercel umstellen** (DEPLOYMENT.md) und nach dem ersten Deployment einen
   Sync starten: `recomputeAll()` berechnet alle abgeleiteten Werte
   (Fitness, Muskelstatus, Laufmodell) im neuen Format.
5. Gespeicherte Plan-Einträge (`run_walk`, `marsch`, `kraft_gym` …) und seine
   Messwerte (`benchmarks`) werden unverändert weiter angezeigt.

## Deployment-Anpassungen

- `vercel.json`: `buildCommand` = Deploy-Guard (+ Migration, falls
  konfiguriert) + Build; Funktionen und Cron unverändert.
- Joëls 7 Python-Functions entfallen zugunsten der gemeinsamen Bridge
  `api/bridge/index.py` (gleiche Aktionen). Vercel-Hobby-Limit (12 Functions)
  bleibt eingehalten.
- Die Umstellung der drei Vercel-Projekte auf das zentrale Repository ist
  bewusst **dir überlassen** (DEPLOYMENT.md), bis dahin laufen alle drei
  Instanzen unverändert aus den alten Repositories.

## Danach (optional)

- Alte Repositories archivieren (*Settings → Archive*), sobald alle drei
  Instanzen aus dem zentralen Repository deployen.
- Branch-Schutz für `main` und `athlete/*` aktivieren (PR + grüne CI).
