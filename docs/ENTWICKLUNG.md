# Entwicklung: Features einmal bauen, für alle drei nutzen

## Grundregeln

1. **Aller Code lebt auf `main`.** Athleten-Branches enthalten zusätzlich nur
   `config/athlete.lock`. Wer auf `athlete/<id>` Code ändert, erzeugt
   Divergenz — das ist nur für Hotfixes erlaubt (siehe unten).
2. **Individuelles über die Konfiguration**, nie über die Athleten-ID im Code:
   kein `if (athlet.id === "jere")`. Stattdessen ein benannter Schalter in
   `features.*`, ein Wert in `training.*`/`design.*` oder ein eigener
   Generator. So kann ein Feature später jedem Athleten zugeschaltet werden.
3. **Keine persönlichen Daten im gemeinsamen Code** (Termine, Namen,
   Messwerte, Domains). Ein Test (`config/athletes/__tests__`) bricht ab.
4. **App-Code importiert nur `@/config/athlet`**, nie
   `config/athletes/index.ts` oder eine einzelne Athletendatei — sonst
   landet fremde Konfiguration im Bundle.

## Neues Feature für alle — Ablauf

```bash
git switch main && git pull
git switch -c feature/new-dashboard-widget
ATHLETE_ID=me pnpm dev                  # entwickeln; zwischendurch jere/joel ansehen
pnpm test                                # alle drei Athleten-Projekte
npx tsc --noEmit && pnpm lint
ATHLETE_ID=jere pnpm build               # mind. für betroffene Athleten
git push -u origin feature/new-dashboard-widget
gh pr create --base main
```

1. **Pull Request nach `main`** → CI: Guard, Typecheck, Lint, Tests und
   Migrationsprüfung für alle drei Athleten, Python-Bridge, Build und
   Bundle-Isolation je Athlet, Leckschutz.
2. **Merge nach `main`** (nur bei grüner CI; Branch-Schutz empfohlen).
3. **Athleten-Sync** (`.github/workflows/athleten-sync.yml`) startet nach der
   grünen CI auf `main`, pro Athlet nacheinander:
   main in `athlete/<id>` mergen → bei Konflikt **Stopp + Issue** → Tests,
   Build, Bundle-Isolation für diesen Athleten → erst dann Push.
4. **Vercel** baut jeden Athleten-Branch produktiv; der Deploy-Guard prüft
   Athlet, Branch, Domain, Datenbank, Garmin-Konto und Umgebungsvariablen.
5. Ergebnis je Athlet steht in der Zusammenfassung des Workflow-Laufs.

Steuerung (Repository → Settings → Variables):

| Variable | Wirkung |
|---|---|
| `ATHLETEN_SYNC=aus` | kein automatischer Sync nach Push auf `main` (manuell per „Run workflow") |
| `ATHLETEN_SYNC_MODUS=pr` | statt direktem Push ein PR je Athlet; Merge = Deployment |

Manuell: Actions → *Athleten-Sync* → *Run workflow* (optional nur ein Athlet).

## Feature nur für einen Athleten

Beispiel: neues Dashboard-Widget nur für Jere.

1. Schalter im Schema ergänzen: `config/athletes/schema.ts → featuresSchema`
   (`neuesWidget: z.boolean()`), mit Kommentar *für wen und warum*.
2. In **allen drei** Konfigurationen setzen (`true` nur bei Jere) — fehlt er
   irgendwo, bricht die Validierung ab.
3. Im Code `feature("neuesWidget")` abfragen; eine API-Route mit
   `nurMitFeature("neuesWidget")` absichern (404, wenn aus).
4. Begründung in `docs/athleten/JERE.md` eintragen.
5. Tests: allgemeine Logik in `*.test.ts` (läuft für alle drei), Verhalten
   mit Jeres Daten in `*.jere.test.ts`.

Weil der Code auf `main` liegt, kommt er in alle Branches — er ist bei den
anderen aber **ausgeschaltet** und ihre Bundles enthalten keine Daten von Jere
(Bundle-Isolation). Soll ein Feature später für alle gelten: Schalter auf
`true` setzen.

## Andere Trainingslogik

Drei Plan-Familien (Wahl über `training.generator`, Weichen in
`lib/engine/variante.ts`, Einstieg `lib/server/plan-service.ts`):

- `fitness-block` (Ben): `lib/engine/plan.ts`, `lib/server/fitness-plan-service.ts`, `/api/plan*`
- `ep-bodyweight` (Jere): `lib/engine/generatoren/zielplan.ts` (Dispatcher),
  `lib/server/zielplan-service.ts`, `/api/zielplan*`
- `rs-gym` (Joël): `lib/engine/generatoren/rs-gym.ts`, `lib/engine/rs/`,
  `lib/server/rs-plan-service.ts`, `/api/rs/*`, `components/rs/`

Grosse Unterschiede → eigene Familie bzw. eigener Generator mit eigenem
Service und eigenen Routen; kleine Unterschiede über Konfigurationswerte oder
`feature()`. Bens Dateien bleiben dabei unangetastet.

## Tests

| Datei | läuft für |
|---|---|
| `*.test.ts` | alle drei Athleten (gemeinsamer Code muss mit jeder Konfiguration funktionieren) |
| `*.me.test.ts` / `*.joel.test.ts` / `*.jere.test.ts` | nur diesen Athleten |

`pnpm vitest run --project joel` testet nur einen. Tests nie deaktivieren,
um einen Build grün zu bekommen.

## Datenbank-Änderungen

1. `lib/db/schema.ts` ändern, `DATABASE_URL=postgres://x@localhost/x pnpm db:generate`.
2. Die erzeugte SQL-Datei **idempotent** machen (`IF NOT EXISTS`) und in
   `scripts/db/migrationsplan.mjs` (`FOLGEMIGRATIONEN`) eintragen.
3. `node scripts/db/erzeuge-angleichen.mjs` (CI prüft, dass es aktuell ist).
4. Nie destruktiv (kein DROP/RENAME) — alle drei Datenbanken laufen produktiv.
   `pnpm db:push` nie gegen Produktion.

## Konflikte lösen (Issue „Merge-Konflikt: main → athlete/<id>")

```bash
git fetch origin
git switch athlete/jere && git pull
git merge origin/main            # Konflikte lösen
ATHLETE_ID=jere pnpm vitest run --project jere && pnpm build && pnpm test:isolation
git push                          # löst das Deployment aus; Issue schliessen
```

Konflikte entstehen nur, wenn auf dem Athleten-Branch Code geändert wurde.
Danach die Änderung nach `main` zurückführen (Cherry-Pick in einen
`feature/`-Branch), damit der Branch wieder nur die Lock-Datei unterscheidet.

## Hotfix für einen Athleten

Dringender Fehler nur in einer Instanz: Fix auf `main` (PR) und Sync für
diesen Athleten manuell starten. Nur wenn das nicht reicht, direkt auf
`athlete/<id>` committen und **sofort** per PR nach `main` übernehmen
(nie den Athleten-Branch selbst nach `main` mergen — die CI verbietet es).

## Lokale Befehle

```bash
ATHLETE_ID=me pnpm dev       # bzw. vercel dev für die Python-Bridge
pnpm test                    # alle Athleten
npx tsc --noEmit · pnpm lint
ATHLETE_ID=me pnpm build     # inkl. Deploy-Guard
ATHLETE_ID=me pnpm test:isolation
ATHLETE_ID=me pnpm athlet:pruefen
pnpm db:migrate              # eigene DB (DATABASE_URL in .env.local)
```

## Nachweis „Bens App bleibt identisch"

Vor jedem Merge, der geteilte Komponenten berührt: Bens Seiten mit dem
letzten Stand von `athlete/me` (bzw. Bens Original) vergleichen —
`scripts/athlet/vergleiche-seiten.mjs` (Anleitung im Dateikopf). Prüft alle
Demo-Seiten mobil und Desktop auf Pixel, sichtbaren Text und DOM-Struktur.
Erwartet: Text und Struktur überall gleich, Pixel 0 bis auf das bekannte
Rauschen der animierten Karte (≈ 100 Pixel). Weichen für Joël/Jere so bauen,
dass für Ben derselbe DOM entsteht (z. B. `feature("…") ? <Neu/> : <Alt/>`).

