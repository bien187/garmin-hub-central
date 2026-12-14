# CLAUDE.md — garmin-hub-central

Zentrales Repository für drei Garmin-Hub-Instanzen: Ben (`me`), Joël (`joel`),
Jere (`jere`). Eine Codebasis im Design „Understated Performance", Verhalten je
Athlet über `config/athletes/<id>.ts`. Überblick: `README.md`,
`docs/ABSCHLUSS.md`; Workflow: `docs/ENTWICKLUNG.md`.

## Athleten-Regeln (verbindlich)

- Code nur auf `main` bzw. `feature/*` ändern. `athlete/<id>` unterscheidet sich
  nur durch `config/athlete.lock` — nie Code dort ändern, nie nach `main` mergen.
- **Bens App ist das Original** (bien187/garmin-hub): Seine Seiten müssen
  pixelgenau so bleiben. Änderungen für Joël/Jere als eigene Dateien bzw. als
  Weiche, die für Ben nie greift (`ZIELPLAN`, `RS_PLAN`, `feature()`); Nachweis mit dem
  Pixel-Vergleich der Demo-Seiten (docs/ENTWICKLUNG.md).
- App-Code liest den Athleten NUR über `@/config/athlet` (`athlet`, `feature()`),
  nie `config/athletes/index.ts` oder eine Athletendatei (sonst fremde Daten im Bundle).
- Kein `if (athlet.id === …)`: Unterschiede als Feature-Schalter, Konfigurationswert
  oder Plan-Familie (`lib/engine/variante.ts`: `ZIELPLAN`, `BODYWEIGHT`, `RS_PLAN`).
- Keine persönlichen Daten (Termine, Namen, Messwerte, Domains) im gemeinsamen Code.
- Neue Feature-Schalter in `schema.ts` UND allen drei Konfigurationen setzen,
  Begründung in `docs/athleten/<ID>.md`; Routen mit `nurMitFeature()`,
  `nurZielplan()` bzw. `rsZugang()` absichern.
- Tests: `*.test.ts` laufen für alle drei Athleten, `*.<id>.test.ts` nur für einen.
  Die Original-Tests (`*.me/joel/jere.test.ts`) nie aufweichen.
- Ohne `ATHLETE_ID` (bzw. Lock-Datei) startet nichts: `ATHLETE_ID=me pnpm dev`.

### Persönliche Branch `ben`

- Bens Produktion baut `ben` = `athlete/me` + nur noch Branch-Infrastruktur (Leckschutz in der CI,
  Deploy-Guard `persoenlicherBranch`, `docs/BEN.md`); alle Funktionen sind seit PR #11 gemeinsam.
  Gemeinsames kommt nur per `git merge origin/athlete/me` herein; `ben` nie
  nach `main`/`athlete/*`/`feature/*` mergen. Neues immer als `feature/`-PR von `main`.
- Push nur mit Bens ausdrücklicher Zustimmung. Details: `docs/BEN.md`.
- Der Gym-Bereich wurde am 09.12.2026 entfernt (Tabellen `gym_*` bleiben ungenutzt in Bens DB).

### Plan-Familien

- **fitness-block (Ben):** `lib/engine/plan.ts`, `block.ts`, `plan-anpassung.ts`,
  `plan-bestand.ts`, `verfuegbarkeit.ts`, `lib/server/fitness-plan-service.ts`,
  `components/plan/week-view.tsx`, Routen `/api/plan*` — Bens Original.
- **Zielplan (Jere `ep-bodyweight`):** `lib/engine/generatoren/`
  (`zielplan*.ts`, `ep-bodyweight.ts`, `rad-plan.ts`), `lib/engine/taper.ts`,
  `lib/ep/`, `lib/server/zielplan-*.ts`, `components/plan/zielplan-*.tsx`,
  Routen `/api/zielplan*` (`nurZielplan()`). Nur Körpergewicht, Geräte nur nach
  Bestätigung, ≤ `maxEinheitMin`, Zeitfenster, Verpasstes nie nachholen,
  Selbstangaben sind keine Messungen.
- **RS-Trainingssystem (Joël `rs-gym`, `features.rsTrainingssystem`):**
  `lib/engine/generatoren/rs-gym.ts`, `lib/engine/rs/`, `lib/server/rs-plan-service.ts`,
  `components/rs/`, Routen `/api/rs/*` (`rsZugang()`). Kein EP-Modul, kein Taper,
  Phasen 1–5 relativ zu `ziel.vorbereitungAb`/`ziel.datum`; feste Gym-Einheiten
  werden nie umgebaut; Anpassungen nur als Vorschlag, nie automatisch.
- Einstieg für Routen: `lib/server/plan-service.ts` (Fassade).
- Smart Weight Tracking (Waage) nur mit `features.gewicht` (Ben).

## Stack

- Next.js 15 (App Router, TypeScript, Turbopack), React 19, Tailwind v4 + shadcn/ui + lucide, Recharts, MapLibre.
- Drizzle ORM auf Supabase Postgres (`lib/db/schema.ts`, Migrationen in `drizzle/`). Pool-Einstellungen
  in `lib/db/index.ts` (`POOL_OPTIONEN`): `max_pipeline: 0` nie ändern — der Transaction Pooler hängt bei
  gepipelineten Abfragen (Startseite im 60-s-Timeout). postgres.js `begin` scheitert damit; Transaktionen
  laufen über `beginUeberReserve` (reservierte Verbindung) — `client.begin` nicht zurücksetzen.
- EINE Python-Serverless-Function `api/bridge/index.py` (Aktion per `?aktion=`, Logik in `api/_lib/bridge_aktionen.py`; Garmin über `garminconnect==0.3.21` (eigene Anmeldung mit `curl_cffi`, ohne `garth`; Python ≥ 3.12), DB über `pg8000`). Gemeinsamer Code in `api/_lib/` (Unterstrich = wird nicht deployt).
- Vercel Hobby, alles Free Tier. Keine bezahlten Dienste, keine API-Keys, keine LLM-Aufrufe.

## Befehle

```bash
ATHLETE_ID=me pnpm dev   # Next.js lokal (ohne Python-Bridge)
vercel dev          # inkl. Python-Functions
pnpm test           # Vitest, alle drei Athleten (--project <id> für einen)
npx tsc --noEmit    # Typecheck
pnpm lint           # ESLint
ATHLETE_ID=me pnpm build  # Deploy-Guard + Produktions-Build
ATHLETE_ID=me pnpm test:isolation  # keine fremden Daten im Build
pnpm db:generate    # Drizzle-Migration aus schema.ts erzeugen
```

**Achtung iCloud:** Liegt das Repo im iCloud-synchronisierten `~/Desktop`, bleiben
Massen-Lesezugriffe (tsc, eslint, next build) gelegentlich minutenlang in `read()`
hängen. Dann das Repo ohne `node_modules`/`.next`/`.git` per `rsync` in einen Ordner
ausserhalb von iCloud spiegeln, dort `pnpm install --offline --frozen-lockfile` und
die Prüfungen ausführen. Vitest allein läuft auch im Desktop-Ordner. Ausgelagerte Dateien
(`ls -lO` zeigt `dataless`) lassen sich mit `brctl download <pfad>` gezielt zurückholen.

`pnpm db:push` nicht gegen die Produktions-DB laufen lassen (kann destruktive Diffs
vorschlagen). Neue Migrationen additiv halten (`CREATE TABLE IF NOT EXISTS`,
`ADD COLUMN IF NOT EXISTS`).

## Konventionen

- UI-Sprache Deutsch (Schweiz): „ss" statt „ß". Code-Bezeichner ebenfalls deutsch.
- Commit-Messages deutsch: `feat: …`, `fix: …`, `docs: …`, `test: …`.
- Datum als ISO-String `YYYY-MM-DD`, „heute" in Europe/Zurich (`heuteIso()`, `addTage()`, `tageDiff()` in `lib/format.ts`).
- Engine (`lib/engine/`) = reine, deterministische Funktionen ohne DB, mit Vitest-Tests in `__tests__/`.
- Trainingsplan Ben (fitness-block): fester Rhythmus Mo Gym · Di Intervalle (norwegisches 4×4, je Block eine Abwechslung: Hügel/Tempo/Spitzen) · Mi Zone 2 · Do Gym ·
  Fr Ruhe · Sa/So frei (`lib/engine/plan.ts`), 4-Wochen-Block ab `PROGRAMM_START`
  (= `ziel.vorbereitungAb`, `lib/engine/block.ts`). Planwochen davor sind Archiv (neutral,
  schreibgeschützt). In Bens App keine Noten-, Prüfungs- oder EP-Logik; das EP-Modul gehört
  ausschliesslich zu Jeres Zielplan (`features.epModul`).
- Server-Zugriff in `lib/server/*-service.ts`, Route Handler in `app/api/**/route.ts` (Session-Prüfung im Handler zusätzlich zur `middleware.ts`).
- Design „Understated Performance" (Tokens in `app/globals.css`): Hintergrund `#151B26`,
  Fläche `--card`, erhöhte Fläche `--surface`/`--surface-2`, Akzente nur mit Bedeutung —
  Salbei `--primary` (Fortschritt, aktiv), Blau `--blau` (Erholung, Schlaf), gedecktes Orange
  `--coral` (Laufen, Intensität); `--status-green/yellow/orange/red` nur für Status. Keine
  Schatten, kein Glow, keine Verläufe, keine Lime-Flächen, keine verschachtelten Karten, kaum
  Animation. Gliederung über `Abschnitt` (Titel + feine Trennlinie) bzw. `KachelKopf`
  (`components/ui/kachel.tsx`), Zahlen mit `stat-display` / `stat-mono`, sparsam `Pill`,
  `Ring`/`Balken`, Icons über `SportIcon`/`EinheitIcon`. Schrift Geist. Diagramme immer mit dem
  Baukasten `components/ui/diagramm.tsx` (Vorbild Aerobic Performance): Kennzahlen darüber, Zeitraum
  rechts, `X_ACHSE`/`Y_ACHSE`/`GITTER`, `TooltipKarte`, `Legende`, `DiagrammHinweis`, feste Farben
  `DIAGRAMM_FARBEN` (Pace Orange, Puls Rot, Fortschritt Salbei, Erholung Blau, Höhe neutral). Dashboard = Gesundheits-
  übersicht, „Nächstes Training" nur im Plan. Grids mit `grid-cols-1` (sonst sprengen
  `truncate`-Texte die Spalte). Touch-Ziele ≥ 44 px, kein horizontales Scrollen auf 390 px.
- Öffentliche Demo unter `/demo` (ohne Login, nur fiktive Daten aus `public/demo/daten/`, erzeugt mit `pnpm demo:daten`). Geteilte Komponenten verlinken intern über `AppLink`/`useAppPfad()` (`components/basis-pfad.tsx`), „jetzt" über `jetztMs()`/`heuteIso()` — nie `Date.now()` direkt in Komponenten. Die Demo ist nur lesend: neue GET-Aufrufe der UI in `lib/demo/api.ts` beantworten, schreibende Aktionen mit `useIstDemo()` sperren.
- Fehlende Daten als `null` behandeln und im UI als „nicht verfügbar" zeigen, nie als 0 oder geraten.
- Garmin Wrapped (`features.wrapped`, Details `docs/WRAPPED.md`): Engine rein in `lib/engine/wrapped/`,
  Cache `wrapped_jahre` mit `WRAPPED_ENGINE_VERSION` + Datenstand (Regeländerung → Version erhöhen).
  Gesundheitswerte nur in `gesundheit`, nie im Vergleichsexport (Whitelist `vergleichExportSchema`) oder
  Teilbild. Verläufe/Glow/Animation nur unter `.wrapped-*`; keine eigene Seite, nur Dashboard-Kacheln.
- Aerobic Performance (Entwicklung → Nachfolger von „Pace bei Puls"): Abschnitts-Analyse je Lauf im
  Cache `app_settings["aerobe_analyse"]` (`lib/server/aerob-service.ts`; Regeländerung →
  `ABSCHNITT_VERSION` erhöhen), Modell/Normierung/Trend rein in `lib/engine/aerobe-*.ts`. Details:
  `docs/AEROBE-LEISTUNG.md`.

## Garmin-Hinweise

- Inoffizielle API (Garmin hat im März 2026 die Anmeldung geändert; `garth` funktioniert nicht mehr). DI-Token (JSON) liegen AES-GCM-verschlüsselt in `garmin_tokens`; `get_client()` nimmt sie wieder auf, und nach jedem Bridge-Aufruf schreibt `token_sichern()` erneuerte Token zurück. Frische Logins vermeiden (Rate-Limits, Captchas, MFA). MFA in zwei Schritten: Login hält an (`return_on_mfa`), Zwischenstand in `garmin_tokens` (`mfa_wartet`), Code setzt per `resume_login` fort; 10 Min nach einem Code kein neuer Login. Die offizielle Personal API ist bewusst NICHT im Einsatz (nur lesend, kein Workout-Push).
- Zwischen Garmin-Requests `_pause()` (≈350 ms). Sync ist chunkweise mit `hasMore` und `sync_state`, Zeitbudget 40 s pro Function-Aufruf.
- Jeder Garmin-Aufruf einzeln in `try/except`: ein fehlender Teil darf nicht den ganzen Tag verwerfen.
- Garmin ordnet eine Nacht dem **Aufwachdatum** zu.
- Echte Antwortformate liegen als Fixtures in `tests/fixtures/garmin/<datum>/` (erzeugt mit `scripts/garmin/dump_sleep.py`, Personendaten entfernt). Feldnamen immer an diesen Fixtures prüfen, nie raten. Beschreibung im README unter „Garmin-Datenformat".
- Debug-Skripte gehören nach `scripts/`, nicht nach `api/` (Vercel deployt jede `.py` unter `api/` als Function).
- **Vercel Hobby: max. 12 Serverless Functions.** Next belegt 7 (Gruppen nach `maxDuration`), die Bridge 1. Keine neuen `.py`-Dateien unter `api/` und keine neuen `maxDuration`-Werte ohne Not; neue Bridge-Aktionen in `AKTIONEN` eintragen.
- Schlaf- und Gewichtsdaten sind sensibel: nie loggen, nie Werte in Fehlermeldungen.
- Gewicht: Sync-Typ `gewicht` (`sync_gewicht`, `get_weigh_ins`), Tabellen `gewicht_messungen`
  (nur Sync schreibt, Werte nie verändern) und `gewicht_bedingungen` (Messprotokoll). Score und
  Trend in `lib/engine/gewicht.ts` — keine Kilogramm-Korrekturen. Details: `docs/GEWICHT.md`.
