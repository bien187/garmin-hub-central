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
- **Jere:** DB-Fingerprint aus dem Build-Log eingetragen (01.12.2026); der
  Garmin-Fingerprint erscheint erst im ersten Produktions-Build (Garmin-Zugang
  nur für Production gesetzt) — dann in `config/athletes/jere.ts` eintragen.

## Datenbanken

Es gibt **keine gemeinsame Datenbank**; jede Instanz behält ihre eigene.
Daten wurden nirgends kopiert oder verschoben.

Alle Instanzen migrieren seit dem 01.12.2026 **beim Build**
(`deployment.migrationBeimBuild = true`): `scripts/db/migrate.mjs` spielt
auf einer bestehenden Datenbank zuerst `angleichen.sql` (legt Fehlendes an,
ändert und löscht nie etwas), dann die Folgemigrationen ein — alle idempotent.

| Datenbank | Was die erste Migration aus dem zentralen Repo ergänzt |
|---|---|
| **Ben** (Stand `a61d60a`, Migrationen 0000–0003) | `0004`: leere Tabelle `benchmarks`; `0005`: leere Tabellen `trainings_tagebuch`, `beschwerden`, `plan_vorschlaege`, Spalten `planned_workouts.dauer_min` (Default 0), `fest` (Default false), `verschoben_von`, `benchmarks.erfasst_am`. Bens Daten und Bens App bleiben unverändert. |
| **Joël** (Stand `2b0cf79`, inkl. `0002_trainingssystem`) | über `angleichen.sql` die Tabellen und Spalten, die seit Bens Design 2.0 dazugekommen sind (u. a. Waage-Tabellen, leer), Spalte `planned_workouts.phase`; `0005` ist bei ihm ein No-op. `activity_metrics` bleibt bestehen. |
| **Jere** (Neon) | `0004`, `0005` wie bei Ben (leer) und was seit Bens Design 2.0 neu ist. |

Getestet mit Joëls Original-Schema (`drizzle/legacy/joel/0000–0002`) inkl.
Bestandsdaten und zweitem Lauf sowie mit einer frischen und einer aktuellen
Datenbank (`lib/db/__tests__/migration.test.ts`, PGlite).

### Joël: Stand

Backup (`_backup-2026-11-08/joel-db-2026-11-10.json`), Prüfung seiner
Einstellungen und die Angleichung seiner Datenbank sind erledigt (10.11.2026).
Seit dem 30.11. läuft bei ihm das RS-Trainingssystem aus `garmin-hub-joel`
(`2b0cf79`); seine Tabellen dafür (`0002_trainingssystem`) existieren also
schon. Gespeicherte Plan-Einträge, Tagebuch, Beschwerden, Vorschläge und
Messwerte werden unverändert weiter angezeigt. Nach dem ersten Deployment aus
dem zentralen Repo einmal synchronisieren (`recomputeAll()` berechnet die
abgeleiteten Werte inkl. Aerobic Performance neu).

## Deployment-Anpassungen

- `vercel.json`: `buildCommand` = Deploy-Guard (+ Migration, falls
  konfiguriert) + Build; Funktionen und Cron unverändert.
- Joëls 7 Python-Functions entfallen zugunsten der gemeinsamen Bridge
  `api/bridge/index.py` (gleiche Aktionen). Vercel-Hobby-Limit (12 Functions)
  bleibt eingehalten.
- `regions: ["dub1"]` wie in Bens Original — für alle drei Instanzen.
- Die Umstellung der Vercel-Projekte auf das zentrale Repository steht in
  DEPLOYMENT.md („Finaler Deploy"). Bis dahin laufen Ben und Joël unverändert
  aus ihren eigenen Repositories.

## Danach (optional)

- Alte Repositories archivieren (*Settings → Archive*), sobald alle drei
  Instanzen aus dem zentralen Repository deployen.
- Branch-Schutz für `main` und `athlete/*` aktivieren (PR + grüne CI).
