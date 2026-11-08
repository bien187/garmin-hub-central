# CLAUDE.md — garmin-hub-central

Zentrales Repository für drei Garmin-Hub-Instanzen (Ben `me`, Joël `joel`,
Jere `jere`). Eine Codebasis, Verhalten je Athlet über `config/athletes/<id>.ts`.
Überblick: `README.md`, `docs/ABSCHLUSS.md`; Workflow: `docs/ENTWICKLUNG.md`.

## Athleten-Regeln (verbindlich)

- Code nur auf `main` bzw. `feature/*` ändern. `athlete/<id>` unterscheidet sich
  nur durch `config/athlete.lock` — nie Code dort ändern, nie nach `main` mergen.
- App-Code liest den Athleten NUR über `@/config/athlet` (`athlet`, `feature()`),
  nie `config/athletes/index.ts` oder eine Athletendatei (sonst fremde Daten im Bundle).
- Kein `if (athlet.id === …)`: Unterschiede als Feature-Schalter, Konfigurationswert
  oder Generator (`lib/engine/generatoren/`, Helfer in `lib/engine/variante.ts`).
- Keine persönlichen Daten (Termine, Namen, Messwerte, Domains) im gemeinsamen Code.
- Neue Feature-Schalter in `schema.ts` UND allen drei Konfigurationen setzen,
  Begründung in `docs/athleten/<ID>.md`; Routen mit `nurMitFeature()` absichern.
- Tests: `*.test.ts` laufen für alle drei Athleten, `*.<id>.test.ts` nur für einen.
  Die Original-Tests (`*.me/joel/jere.test.ts`) nie aufweichen.
- Ohne `ATHLETE_ID` (bzw. Lock-Datei) startet nichts: `ATHLETE_ID=me pnpm dev`.

### Generator-Regeln

- `ep-gym` (Ben): Original-Logik, Gymtage fix (`trainingstage.feste`).
- `ep-bodyweight` (Jere): nur Körpergewicht, Geräte nur nach Bestätigung
  (`profil.ausruestung`), ≤ `maxEinheitMin`, keine fixen Tage, Zeitfenster
  (`plan_zeitfenster_<montag>`), Verpasstes nie zusätzlich nachholen,
  Selbstangaben sind keine Messungen.
- `rs-gym` (Joël): kein EP-Modul, kein Taper, Phasen aus den Restwochen.
- Taper-Stichtage nur relativ zu `EP_DATUM` (`lib/ep/konstanten.ts`).

## Stack

- Next.js 15 (App Router, TypeScript, Turbopack), React 19, Tailwind v4 + shadcn/ui + lucide, Recharts, MapLibre.
- Drizzle ORM auf Supabase Postgres (`lib/db/schema.ts`, Migrationen in `drizzle/`).
- EINE Python-Serverless-Function `api/bridge/index.py` (Aktion per `?aktion=`, Logik in `api/_lib/bridge_aktionen.py`; Garmin über `garminconnect==0.2.25` + `garth==0.5.2`, DB über `pg8000`). Gemeinsamer Code in `api/_lib/` (Unterstrich = wird nicht deployt).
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
die Prüfungen ausführen. Vitest allein läuft auch im Desktop-Ordner.

`pnpm db:push` nicht gegen die Produktions-DB laufen lassen (kann destruktive Diffs
vorschlagen). Neue Migrationen additiv halten (`CREATE TABLE IF NOT EXISTS`,
`ADD COLUMN IF NOT EXISTS`).

## Konventionen

- UI-Sprache Deutsch (Schweiz): „ss" statt „ß". Code-Bezeichner ebenfalls deutsch.
- Commit-Messages deutsch: `feat: …`, `fix: …`, `docs: …`, `test: …`.
- Datum als ISO-String `YYYY-MM-DD`, „heute" in Europe/Zurich (`heuteIso()`, `addTage()`, `tageDiff()` in `lib/format.ts`).
- Engine (`lib/engine/`, `lib/ep/`) = reine, deterministische Funktionen ohne DB, mit Vitest-Tests in `__tests__/`.
- Server-Zugriff in `lib/server/*-service.ts`, Route Handler in `app/api/**/route.ts` (Session-Prüfung im Handler zusätzlich zur `middleware.ts`).
- Design-Tokens in `app/globals.css` (`--primary`, `--status-green/yellow/orange/red`, `--muted-foreground`, `--border`). Kachel-Titel: `text-[11px] uppercase tracking-[0.08em]`, Zahlen mit `stat-display` / `stat-mono`. Dark-first, ein Akzent, Ampelfarben nur für Status. Touch-Ziele ≥ 44 px, kein horizontales Scrollen auf 390 px.
- Öffentliche Demo unter `/demo` nur mit `features.demo` (Ben) oder `DEMO_AKTIV=1` (sonst antwortet die Middleware 404) (ohne Login, nur fiktive Daten aus `public/demo/daten/`, erzeugt mit `pnpm demo:daten`). Geteilte Komponenten verlinken intern über `AppLink`/`useAppPfad()` (`components/basis-pfad.tsx`), „jetzt" über `jetztMs()`/`heuteIso()` — nie `Date.now()` direkt in Komponenten. Die Demo ist nur lesend: neue GET-Aufrufe der UI in `lib/demo/api.ts` beantworten, schreibende Aktionen mit `useIstDemo()` sperren.
- Fehlende Daten als `null` behandeln und im UI als „nicht verfügbar" zeigen, nie als 0 oder geraten.

## Garmin-Hinweise

- Inoffizielle API. Token liegen AES-GCM-verschlüsselt in `garmin_tokens`; `get_client()` nimmt sie wieder auf. Frische Logins vermeiden (Rate-Limits, Captchas, MFA).
- Zwischen Garmin-Requests `_pause()` (≈350 ms). Sync ist chunkweise mit `hasMore` und `sync_state`, Zeitbudget 40 s pro Function-Aufruf.
- Jeder Garmin-Aufruf einzeln in `try/except`: ein fehlender Teil darf nicht den ganzen Tag verwerfen.
- Garmin ordnet eine Nacht dem **Aufwachdatum** zu.
- Echte Antwortformate liegen als Fixtures in `tests/fixtures/garmin/<datum>/` (erzeugt mit `scripts/garmin/dump_sleep.py`, Personendaten entfernt). Feldnamen immer an diesen Fixtures prüfen, nie raten. Beschreibung im README unter „Garmin-Datenformat".
- Debug-Skripte gehören nach `scripts/`, nicht nach `api/` (Vercel deployt jede `.py` unter `api/` als Function).
- **Vercel Hobby: max. 12 Serverless Functions.** Next belegt 7 (Gruppen nach `maxDuration`), die Bridge 1. Keine neuen `.py`-Dateien unter `api/` und keine neuen `maxDuration`-Werte ohne Not; neue Bridge-Aktionen in `AKTIONEN` eintragen.
- Schlafdaten sind sensibel: nie loggen, nie Werte in Fehlermeldungen.
