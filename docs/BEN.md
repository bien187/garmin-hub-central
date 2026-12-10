# Branch `ben` — Bens persönliche Version

Bens Produktion (Vercel `garmin-hub`) baut die Branch `ben`. Sie enthält alles
aus `athlete/me` plus Bens persönliche Anpassungen. Die gemeinsame Version
(`main`, `athlete/joel`, `athlete/jere`) bekommt davon nichts automatisch.

## Branch-Modell

```
main ──(Athleten-Sync, automatisch)──> athlete/me ──(manuell: git merge)──> ben ──> Vercel garmin-hub (Produktion)
```

- `ben` = `athlete/me` + persönliche Anpassungen. Lock-Datei `me`.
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

## Persönliche Anpassungen (Stand)

| Thema | Dateien |
|---|---|
| Intervalle: norwegisches 4×4, je 4-Wochen-Block eine Abwechslung (Hügel → Tempo → Spitzen) | `lib/engine/block.ts` (`intervallForm`), `lib/engine/plan.ts` |
| Homescreen-Icon für iOS (auch im Wurzelverzeichnis, ohne Login) | `public/apple-touch-icon*.png`, `middleware.ts`, `scripts/gen-icons.mjs` |
| CSP `upgrade-insecure-requests` nur in Produktion (Safari-Dev-Server) | `middleware.ts` |
| Skitage: eigene Sportart „Ski“ und Datenseite (Abfahrten, Lift, Pausen, km/h, Höhen) statt Laufmetriken | `lib/engine/ski-analyse.ts`, `components/activities/detail/ski-abschnitt.tsx`, `app/api/activities/[id]/route.ts`, Liste: Hm ↓ statt Pace |
| Kombinierter Sync (ein Bridge-Aufruf für alle Typen, Historien ohne Blockade), Fehlergrenzen und App-Fehlerprotokoll | `api/_lib/sync_logic.py` (`sync_mehrere`), `components/dashboard/sync-button.tsx`, `app/error.tsx`, `app/global-error.tsx`, `/api/fehler` — Details in `docs/ARCHITEKTUR.md` |
| Muskelstatus mit genauen Garmin-Übungsnamen; Sätze nach Korrektur in Garmin Connect neu geholt (Issue #4) | `api/_lib/sync_logic.py` (`_lade_kraft_saetze`), `strength_sets.garmin_name` (`drizzle/ben/0001`), `lib/engine/muscle.ts` |
| Nickerchen im Tagesschlaf und auf der Schlafseite (Issue #3) | `lib/engine/schlaf.ts`, `lib/server/sleep-service.ts`, `components/schlaf/nickerchen-zeile.tsx`, `docs/SCHLAF.md` |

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
