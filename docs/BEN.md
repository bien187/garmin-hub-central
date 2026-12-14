# Branch `ben` — Bens persönliche Version

Bens Produktion (Vercel `garmin-hub`) baut die Branch `ben`. Sie enthält alles
aus `athlete/me` plus die Infrastruktur dieser Branch. Die gemeinsame Version
(`main`, `athlete/joel`, `athlete/jere`) bekommt davon nichts automatisch.

## Branch-Modell

```
main ──(Athleten-Sync, automatisch)──> athlete/me ──(manuell: git merge)──> ben ──> Vercel garmin-hub (Produktion)
```

- `ben` = `athlete/me` + Branch-Infrastruktur. Lock-Datei `me`.
- Gemeinsame Änderungen kommen **nur** über `athlete/me` herein:
  ```bash
  git fetch origin && git switch ben && git merge origin/athlete/me
  ```
  Nie in die Gegenrichtung: `ben` wird nie nach `main`, `athlete/*` oder
  `feature/*` gemergt. Allgemein nützliche Korrekturen gehen als eigener
  `feature/`-Branch von `main` per Pull Request (Beispiele: #1, #2).
- Push nur mit Bens ausdrücklicher Zustimmung.

## Schutz

| Ebene | Mechanismus |
|---|---|
| Pull Request | Leckschutz in `.github/workflows/ci.yml` (Stand `ben`): PR von `ben`/`ben/*` nach `main` schlägt fehl; zusätzlich verbietet die CI `config/athlete.lock` auf `main` |
| Deploy-Guard | `deployment.persoenlicherBranch` (`config/athletes/me.ts`: `ben`): nur Bens Instanz darf `ben` bauen; Joël/Jere werden abgewiesen (`scripts/athlet/__tests__/persoenlicher-branch.test.ts`) |
| Daten | Jede Instanz hat eine eigene Datenbank |
| Repository | Ein Collaborator kann gepushte Branches lesen → persönliche Daten nie ins Git |

## Deployment

Vercel `garmin-hub`: *Production Branch* `ben`, *Ignored Build Step*
`[ "$VERCEL_GIT_COMMIT_REF" != "ben" ]`. Updates aus `main` erreichen Bens
Produktion erst nach dem Merge `origin/athlete/me → ben`.

Rückweg: Branch Tracking wieder auf `athlete/me`, Ignored Build Step auf
`[ "$VERCEL_GIT_COMMIT_REF" != "athlete/me" ]`.

## Persönliche Anpassungen (Stand 14.12.2026)

Keine funktionalen mehr: `ben` unterscheidet sich von `athlete/me` nur durch
die Branch-Infrastruktur (Leckschutz in `.github/workflows/ci.yml`,
`deployment.persoenlicherBranch` samt Prüfung in `scripts/athlet/pruefe.ts`,
dieses Dokument, Abschnitt „Persönliche Branch `ben`" in `CLAUDE.md`).
Neue Funktionen entstehen als `feature/`-PR von `main` und kommen per
`git merge origin/athlete/me` herein.

Mit PR #11 (14.12.2026) für alle über `main`:

| Thema | Dateien | Wirkung bei Joël/Jere |
|---|---|---|
| Körper-Seite: Muskelstatus oben, Gewicht zugeklappt mit aktuellem Wert und Trend | `components/body/` | Muskelstatus gleich; Gewicht nur mit `features.gewicht` |
| Dashboard rechnet nie im Seitenaufbau, Neuberechnung mit Frist (auch im Cron) | `lib/server/compute.ts`, `lib/server/dashboard-service.ts`, `lib/server/sleep-service.ts` | gleich |
| CSP `upgrade-insecure-requests` nur in Produktion (Safari-Dev-Server) | `middleware.ts` | gleich |
| Intervalle: norwegisches 4×4, je 4-Wochen-Block eine Abwechslung (Hügel → Tempo → Spitzen) | `lib/engine/block.ts` (`intervallForm`), `lib/engine/plan.ts` | keine — nur Plan-Familie fitness-block |

## Seit Dezember 2026 für alle (über `main`)

Diese Funktionen entstanden auf `ben` und sind mit PR #7 in den gemeinsamen
Code gewandert — `athlete/me` bringt sie mit, sie sind keine persönlichen
Abweichungen mehr: Homescreen-Icon für iOS, Skitage mit eigener Datenseite,
kombinierter Sync mit Fehlerseiten und App-Fehlerprotokoll, Muskelstatus mit
genauen Garmin-Übungsnamen (`strength_sets.garmin_name`, jetzt gemeinsame
Migration `drizzle/0007_strength_garmin_name.sql` statt `drizzle/ben/0001`),
Nickerchen im Schlaf. Neu für alle: Garmin Wrapped (`docs/WRAPPED.md`) und
die Rad-Auswertung (`features.radAnalyse`).

## Entfernt: Gym-Bereich (09.12.2026)

Der Gym-Bereich (Garmin-Kraftsätze, Import, Gym-Tab) wurde auf Bens Wunsch
wieder entfernt. Seine Tabellen (`gym_*`) bleiben in Bens Datenbank bestehen —
Migrationen sind nie destruktiv. Sie werden nicht mehr gelesen oder
geschrieben. Wer sie loswerden will, löscht sie von Hand (Supabase SQL-Editor):

```sql
DROP TABLE IF EXISTS gym_saetze, gym_workout_uebungen, gym_korrekturen, gym_aliase,
  gym_workouts, gym_vorlage_uebungen, gym_vorlagen, gym_plaene, gym_uebung_profil,
  gym_uebungen_eigen, gym_garmin_roh;
DELETE FROM sync_state WHERE key IN ('kraft', 'gym_import', 'gym_ignoriert');
```

Der Code liegt in der Git-Historie (bis `d251e47`).
