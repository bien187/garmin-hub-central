# Gym-Bereich — persönliche Erweiterung (Branch `ben`)

Der Gym-Bereich (Krafttraining aus Garmin, Vorlagen, Matching, Review,
Historie, Statistik, Rekorde) gehört **nur zu Bens Instanz** und lebt
ausschliesslich auf der Branch `ben`. Die gemeinsame Version (`main`,
`athlete/joel`, `athlete/jere`) bekommt ihn nie.

## Branch-Modell

```
main ──(Athleten-Sync, automatisch)──> athlete/me ──(manuell: git merge)──> ben ──> Vercel garmin-hub (Produktion)
```

- `ben` = `athlete/me` + Gym-Bereich + wenige Haken. Lock-Datei `me`.
- Gemeinsame Änderungen kommen **nur** über `athlete/me` herein:
  ```bash
  git fetch origin && git switch ben && git merge origin/athlete/me
  ```
  Nie in die Gegenrichtung: `ben` wird nie nach `main`, `athlete/*` oder
  `feature/*` gemergt, gepusht oder per Pull Request übernommen.
- Neue Gym-Arbeit direkt auf `ben` (oder `ben/<thema>`, nur lokal).

## Schutz der gemeinsamen Version

| Ebene | Mechanismus |
|---|---|
| Code | Gym-Code nur in eigenen Pfaden: `lib/gym/`, `components/gym/`, `app/gym/`, `app/api/gym/`, `drizzle/gym/`, `lib/db/schema-gym.ts`, `docs/GYM.md` |
| Pull Request | Leckschutz in `.github/workflows/ci.yml` (Stand `ben`): PR von `ben`/`ben/*` oder mit Gym-Pfaden nach `main` schlägt fehl (PR-Workflows laufen mit dem Merge-Stand, also mit dieser Prüfung) |
| Push (lokal, optional) | `scripts/git/pre-push-gym-schutz.sh` verweigert jeden Push mit Gym-Pfaden auf eine andere Branch als `ben`. Einmalig installieren: `install -m 755 scripts/git/pre-push-gym-schutz.sh .git/hooks/pre-push` |
| Deploy-Guard | `deployment.persoenlicherBranch` (`config/athletes/me.ts`: `ben`): nur Bens Instanz darf `ben` bauen; Joël/Jere werden abgewiesen (`scripts/athlet/__tests__/persoenlicher-branch.test.ts`) |
| Laufzeit | Feature-Schalter `features.gym` (nur `me` = true), Routen mit `nurMitFeature("gym")` + Session-Prüfung |
| Daten | Jede Instanz hat eine eigene Datenbank; Gym-Migrationen existieren nur auf `ben` → nur Bens Datenbank bekommt Gym-Tabellen |
| Demo | `/demo` ist öffentlich: Gym-Bereich dort ausgeblendet (404), keine persönlichen Daten |
| Repository | Ein Collaborator kann gepushte Branches lesen → **persönliche Plandaten (Gewichte, Geräteeinstellungen, Notizen) nie ins Git**, nur in die Datenbank |

## Deployment

Bens Vercel-Projekt `garmin-hub` baut produktiv `ben` statt `athlete/me`
(Umstellung im Vercel-Dashboard, einmalig):

1. *Settings → Environments → Production → Branch Tracking*: `ben`
2. *Settings → Git → Ignored Build Step → Custom*:
   `[ "$VERCEL_GIT_COMMIT_REF" != "ben" ]`
3. `ben` pushen → Vercel baut → Deploy-Guard (erlaubt `athlete/me` oder `ben`)
   → Migration → produktiv.

Rückweg: Branch Tracking wieder auf `athlete/me`, Ignored Build Step auf
`[ "$VERCEL_GIT_COMMIT_REF" != "athlete/me" ]`.

Folge: Updates aus `main` erreichen Bens Produktion erst nach dem manuellen
Merge `origin/athlete/me → ben` (siehe oben). Der Athleten-Sync aktualisiert
`athlete/me` weiterhin automatisch; Vercel ignoriert diese Builds.

## Garmin-Fixtures (Kraftsätze)

Der Parser wird gegen echte Antworten geprüft (Projektregel: Feldnamen nie
raten). Einmalig lokal:

```bash
# 1. Python-Umgebung ausserhalb von iCloud (Homebrew-Python ≥ 3.10; die System-Python 3.9 ist zu alt für garminconnect)
/opt/homebrew/bin/python3 -m venv ~/.venvs/garmin-hub && ~/.venvs/garmin-hub/bin/pip install -r requirements.txt
# 2. Zugangsdaten der eigenen Instanz (DATABASE_URL, TOKEN_ENC_KEY) nach .env.local
vercel link --project garmin-hub && vercel env pull .env.local --environment=production
# 3. Die letzten 3 Krafttrainings sichern (IDs, Namen und Orte werden entfernt)
~/.venvs/garmin-hub/bin/python scripts/garmin/dump_kraft.py 3
```

Ergebnis: `tests/fixtures/garmin/kraft/<nr>/exercise_sets.json` und
`aktivitaet.json`. Sie enthalten echte Sätze, Wiederholungen und Gewichte
(keine Gesundheitsdaten).

## Entscheidungen (Stand 01.12.2026)

| Thema | Entscheidung |
|---|---|
| Ort | eigene Branch `ben`, nie in die gemeinsame Version |
| Navigation | 6. Haupt-Tab „Gym", darin Unter-Navigation (Übersicht · Verlauf · Pläne · Übungen · Statistik · Prüfen). Einzige Abweichung von Bens bisherigen Seiten |
| Sprache | Deutsch (Schweiz) wie die übrige App: Zuordnung „Automatisch" / „Prüfen" / „Offen", Übungsstatus „Absolviert" / „Ausgelassen" / „Ungeplant" |
| Persönliche Daten | nur in der Datenbank (Pläne, Gewichte, Geräteeinstellungen), nie im Git |
| Übungsbilder | einheitliche, selbst gezeichnete Muskel-Piktogramme (Mini-Body-Map + Equipment-Icon), keine fremden Bildquellen |
| Benachrichtigungen | zuerst in der App (Badge offene Reviews, PR-Hinweis nach Sync); Web-Push später optional |
| Bestehender Plan | `fitness-block` (Mo/Do Gym) bleibt unverändert; der Gym-Bereich hat eigene Vorlagen |
| Animation | dezente Übergänge, ein besonderer PR-Moment (framer-motion, `prefers-reduced-motion` respektiert) |
| AI | keine; Matching ist regelbasiert und deterministisch |

## Architektur (Kurzfassung)

- **Ebene 1 — Rohdaten (nur anhängen):** `activities` (bestehend) +
  `gym_garmin_roh` (vollständige `exerciseSets`-Antwort je Abruf, Hash,
  Zeitpunkt). Geschrieben von der bestehenden Bridge im selben Garmin-Aufruf,
  der `strength_sets` füllt; historischer Backfill als Sync-Typ `kraft`.
  `strength_sets` bleibt unverändert (Body Map, Plan, Aktivitätsdetail).
- **Ebene 2 — normalisiert:** Übungsbibliothek (Code-Daten) + persönliche
  Angaben in der DB; `gym_plaene` → `gym_vorlagen` → `gym_vorlage_uebungen`;
  `gym_workouts` (`activity_id` UNIQUE, Status, Score, Vorlagen-Snapshot);
  `gym_workout_uebungen`; `gym_saetze` (UNIQUE je Garmin-Satzindex);
  `gym_aliase` (gelernte Korrekturen, optional je Vorlage);
  `gym_korrekturen` (Protokoll). Speichern je Workout in einer Transaktion.
- **Ebene 3 — Analytics:** reine Engine `lib/gym/engine/`, nur aus
  validierten Sätzen (Workout automatisch/bestätigt, Übung nicht
  „Prüfen"/„Offen"); PRs werden nach Korrekturen neu berechnet.
- **Matching:** Blöcke bilden (Garmin-Kandidaten, Gewicht, Pausen) →
  Alignment je Vorlage (Name/Alias, Position, Satzanzahl, Wiederholungen,
  Gewichtsnähe, zeitlicher Kontext; jedes Signal gedeckelt) → automatisch nur
  bei Schwelle **und** Abstand zur zweitbesten Vorlage, sonst Review.
  Gewichte zentral mit `MATCHER_VERSION`.
- **Integration:** `recomputeAll()` ruft hinter `feature("gym")`
  `importiereKrafttrainings()` auf (idempotent, Fehler je Aktivität sichtbar).
  Keine neue Python-Datei, keine neue Vercel-Function.

## Stand Phase 1 (Datenmodell und Import)

| Teil | Datei |
|---|---|
| Schema (11 Tabellen, 3 Ebenen) | `lib/db/schema-gym.ts`, Migration `drizzle/gym/0001_gym.sql` (läuft nach den gemeinsamen, `GYM_MIGRATIONEN` in `scripts/db/migrationsplan.mjs`) |
| Rohspeicher | `api/_lib/sync_logic.py`: `_lade_kraft_saetze` sichert die Antwort in `gym_garmin_roh`, bevor `strength_sets` wie bisher befüllt wird |
| Backfill | Sync-Typ `kraft` (Bridge, `/api/sync`, Sync-Knopf „Kraft-Historie x/y", Cron zuletzt); 10 Aktivitäten je Chunk, nach 3 Fehlversuchen übersprungen (`sync_state["kraft"]`) |
| Parser | `lib/gym/garmin/parser.ts` — Gramm → kg, fehlende Werte `null`, Pausen aus REST-Sätzen; `startTime` noch ungeprüft |
| Übungsblöcke | `lib/gym/engine/bloecke.ts` — gleiche Kategorie, oder gleiches Gewicht + kurze Pause + überlappende bzw. fehlende Erkennung |
| Import | `lib/gym/server/import.ts` (+ `import-service.ts`, aus `recomputeAll()` mit `features.gym`): idempotent, eine Transaktion je Workout, bestätigte/korrigierte Workouts nie überschrieben, Nicht-Kraft-Aktivitäten gemerkt (`sync_state["gym_ignoriert"]`), Stand in `sync_state["gym_import"]` |
| Tests | `lib/gym/**/__tests__`, `lib/db/__tests__/schema-gym.test.ts` (PGlite), `scripts/garmin/test_kraft_sync.py` |

Bis zum Matching (Phase 3) landen alle Workouts als „Prüfen" mit offenen Übungen.

## Gym-Tab (vorgezogen aus Phase 4)

Damit der Garmin-Import früh sichtbar und prüfbar ist:

- Navigation: Tab „Gym" (`components/app-shell.tsx`, nur `features.gym`, nie in `/demo`).
- `/gym` (`app/gym/page.tsx`): Kennzahlen (Workouts, diese Woche, zuletzt, zu prüfen), Stand der Garmin-Historie und Importfehler, Liste der Krafttrainings mit Dauer, Übungen, Sätzen und Volumen; Sync-Knopf im Kopf.
- `/gym/workout/[id]`: Übungen mit Garmins Erkennung (lesbar gemacht, mit Erkennungssicherheit), Sätze, Volumen je Übung; Link zur Garmin-Aktivität.
- Daten: `lib/gym/server/ansicht.ts` (serverseitig, keine API-Route), Anzeige-Helfer `lib/gym/engine/anzeige.ts`. Gesamtvolumen über mehrere Workouts erst mit validierten Daten (Matching).

## Phasen

| Phase | Inhalt | Stand |
|---|---|---|
| 0 | Branch, Schalter `gym`, `persoenlicherBranch`, CI-Leckschutz, Push-Schutz, Fixture-Skript, Doku | erledigt — Fixtures stehen aus |
| 1 | Datenmodell, Rohspeicher, Backfill `kraft`, Parser, Import-Gerüst | erledigt — Parser an echten Fixtures prüfen, sobald vorhanden |
| 2 | Übungsbibliothek, Favoriten, Pläne/Vorlagen | offen |
| 3 | Matching, Review, Alias-Lernen, Korrekturprotokoll | offen |
| 4 | Verlauf, Kalender, Gym-Übersicht | offen |
| 5 | Übungsdetail, Progression, PRs, Rep-PRs, Statistik | offen |
| 6 | Muskelgruppen / Body Map direkt–indirekt | offen |
| 7 | Offline, Animation, Hinweise, JSON-Export | offen |
| 8 | QA, Pixel-Vergleich (nur Navigation weicht ab), Deployment | offen |
