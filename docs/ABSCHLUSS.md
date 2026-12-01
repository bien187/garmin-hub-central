# Garmin Hub Zentral — Abschlussdokumentation

Stand: 01.12.2026 · Repository `bien187/garmin-hub-central` (privat)

> **Update 30.11./01.12.2026 — Design 2.0:** Bens App (`bien187/garmin-hub`
> bis `a61d60a`) ist 1:1 übernommen: Design „Understated Performance",
> Trainingslogik `fitness-block`, Aerobic Performance, Schlaf-Seite,
> Garmin-Waage. Jere und Joël nutzen dasselbe Design mit ihrer eigenen
> Trainingslogik und ohne Waage; dazu ihre neuen Stände (Jere 4e6c6fc:
> Rennrad-Ausrichtung und Seite „Daten"; Joël 83c7852/e8fc5c6:
> RS-Trainingssystem). Nachweis „Ben unverändert": Pixel-, Text- und
> Strukturvergleich aller Demo-Seiten mit dem Original-Build (Abschnitt 10).

## 1. Repository-Struktur

```
config/
  athlete.lock            # NUR auf athlete/<id>: die Athleten-ID dieser Instanz
  athlet.ts               # Einstieg für App-Code: import { athlet, feature } from "@/config/athlet"
  athletes/
    schema.ts             # zod-Schema + Querprüfungen, definiereAthlet()
    me.ts joel.ts jere.ts # die drei Konfigurationen
    index.ts              # Registry aller Athleten (nur Werkzeuge/Tests, nie App-Code)
    fingerprint.ts        # SHA-256-Fingerprints für DB und Garmin-Konto
    aufloesen.cjs         # Athletenauswahl: Lock-Datei ↔ ATHLETE_ID
    aktiv.d.ts            # Typ des Build-Alias @athlet/aktiv
app/ components/          # Next.js-App (gemeinsam), Features per Konfiguration
lib/engine/
  plan.ts block.ts …      # fitness-block (Ben, Original)
  generatoren/            # zielplan.ts, ep-bodyweight.ts, rad-plan.ts (Jere) · rs-gym.ts (Joël)
  rs/                     # RS-Trainingssystem (Joël): Phasen, Übungen, Tagebuch, Beschwerden …
  variante.ts             # GENERATOR, ZIELPLAN, BODYWEIGHT, RS_PLAN
lib/server/plan-service.ts      # Fassade: fitness-plan-service | zielplan-service | rs-plan-service
components/rs/            # Oberfläche RS-Trainingssystem (Joël)
api/bridge/ api/_lib/     # Python-Bridge (gemeinsam)
drizzle/                  # Migrationen 0000–0005, angleichen.sql, legacy/joel/
scripts/athlet/           # Deploy-Guard, Bundle-Isolation
scripts/db/               # migrate.mjs, Migrationsplan, Generator für angleichen.sql
.github/workflows/        # ci.yml, athleten-sync.yml
docs/                     # diese Dokumentation, docs/athleten/
```

## 2. Branch-Struktur

| Branch | Zweck | Unterschied zu `main` |
|---|---|---|
| `main` | gemeinsame Basis, Integration, nie produktiv | – |
| `athlete/me` | Bens Instanz | `config/athlete.lock` = `me` |
| `athlete/joel` | Joëls Instanz | Lock = `joel` (+ Joëls Original-Historie, ohne Dateiänderung) |
| `athlete/jere` | Jeres Instanz | Lock = `jere` |
| `feature/*` | neue Features, PR nach `main` | – |
| `archive/*` | übrige Original-Refs der drei Repositories | – |

Fluss: `feature/*` → PR → `main` → Athleten-Sync → `athlete/<id>` → Vercel.
Nie umgekehrt: Athleten-Branches werden nicht nach `main` gemergt (CI-Sperre).

## 3. Athletenkonfigurationen

Jede Datei `config/athletes/<id>.ts` enthält (validiert durch
`schema.ts`, eingefroren, ungültige Werte brechen Build/Test ab):

| Bereich | Felder | Ben | Joël | Jere |
|---|---|---|---|---|
| Identität | `id`, `anzeigename` | me, Ben | joel, Joël | jere, Jere |
| Ziel | `art`, `titel`, `datum`, `datumTag2`, `vorbereitungAb`, `regenerationTage`, `rsDirektDanach` | Fitness, ohne Termin | RS 15.02.2027 (Start 11.11.2026) | EP 14./15.01.2027 |
| Profil | Gewicht, Grösse, Ruhepuls, HFmax, Wochenbudget, Platzhalter-Flag, Jahrgang, Start-/Zielgewicht | 88 kg, 5.5 h | 106 kg → 99.9 kg, 5.5 h | Platzhalter, 7 h |
| Training | `generator`, `niveau`, `phasenModell`, `phasen`, `trainingstage`, `maxEinheitMin`, `ausruestung`, `prioritaeten`, `zielwerte`, `rekrutierung`, `ausgangswerte` | fitness-block, Gym Mo/Do | rs-gym, feste Gym-Einheiten Mo/Do | ep-bodyweight, flexibel, ≤ 45 Min, keine Geräte |
| Features | `gewicht`, `demo`, `epModul`, `rsMesswerte`, `rsTrainingssystem`, `rennrad`, `radAnalyse`, `datenSeite`, `leistungsanalyse`, `ausruestungEinstellungen`, `wocheNachSyncNeuBewerten` | gewicht, demo | rsMesswerte, rsTrainingssystem | epModul, rennrad, radAnalyse, datenSeite + weitere Jere-Features |
| Dashboard/Design | `dashboard.ausgeblendet`, `design.untertitel`, `beschreibung`, `easterEgg`, `akzent`, `uhr`, `hinweisHmWaden` | FR 265 | „RS-Vorbereitung · Stingersoldat" | „Jere du Sigma" |
| Garmin | `kontoFingerprint` | ✓ | ✓ | nach 1. Produktions-Build |
| Deployment | `branch`, `vercelProjekt(Id)`, `domains`, `datenbank.{anbieter,fingerprint}`, `migrationBeimBuild` | Supabase, Migration im Build | Supabase, Migration im Build | Neon, Migration im Build |

**Auswahl beim Build:** `config/athlete.lock` (Branch) und/oder
`ATHLETE_ID` (Umgebung) — beide müssen übereinstimmen, fehlt beides,
startet nichts. Keine Auswahl über URL, Browser oder Zufall.
`@athlet/aktiv` ist ein Build-Alias auf genau eine Datei: Nur die eigene
Konfiguration landet im Bundle.

## 4. Gemeinsame Komponenten

Für alle drei identisch (Design „Understated Performance" aus Bens App):
Dashboard als Gesundheitsübersicht (Bereitschaft, Gesundheitswerte, Schlaf,
letzte Aktivitäten, Woche, Entwicklung mit Fitness-Kurve, Aerobic Performance
und Konsistenz), Schlaf-Seite, Aktivitäten inkl. 3D-Flyover,
Karte/Routen-Builder, Körper/Body-Map, Garmin-Sync und Python-Bridge,
Workout-/Course-Push, „Freies Workout" (Lauf), Einstellungen, Login/Session,
Rate-Limits, PWA/Offline, Design-Tokens, Engine (TRIMP, CTL/ATL/TSB, GAP,
Riegel, Muskelmodell, Korrelationen, Aerobic Performance), Datenhaltung,
Sync-Fixes (Daten sofort nach dem Sync, Cron).

## 5. Individuelle Komponenten

| Komponente | Schalter | Athlet | Begründung |
|---|---|---|---|
| Generator `fitness-block` (4-Wochen-Blöcke, Anpassung nach Sync) | `training.generator` | Ben | Bens Original ohne Zieltermin |
| Smart Weight Tracking (Garmin-Waage) | `features.gewicht` | Ben | nur Ben hat die Waage |
| Generator `ep-bodyweight`, Zeitfenster, Übungslisten, Dauer, Rennrad-Ausrichtung | `training.generator`, `trainingstage.flexibel`, `features.rennrad` | Jere | nur Körpergewicht, keine festen Tage, ≤ 45 Min, Rennrad |
| RS-Trainingssystem (Generator `rs-gym`, Tagebuch, Beschwerden, Empfehlung, Gewicht & Ernährung) | `features.rsTrainingssystem` | Joël | RS ohne Prüfung, Plattfuss/Schienbein, Gewichtsziel |
| EP-Modul (Noten, Probe-EP, Checkliste, Taper) | `features.epModul` | Jere | benotete EP |
| Werte-Tab + Rekrutierung | `features.rsMesswerte` | Joël | Fortschritt ohne Notenskala |
| Rad-Analyse, Seite „Daten" | `features.radAnalyse`, `datenSeite` | Jere | fährt regelmässig Rennrad |
| Leistungsanalyse, Ausrüstungs-Formular, Neubewertung nach Sync | `features.*` | Jere | Teil seines Auftrags |
| Demo `/demo` | `features.demo` | Ben | Portfolio |
| Easter Egg | `design.easterEgg` | Jere | Wunsch |

Details: [athleten/ME.md](athleten/ME.md), [athleten/JOEL.md](athleten/JOEL.md),
[athleten/JERE.md](athleten/JERE.md). Design: Alle drei nutzen Bens Design
„Understated Performance" (Tokens in `app/globals.css`, `Abschnitt`/`KachelKopf`,
`Pill`, ruhige Unterstrich-Tabs). Joëls und Jeres eigene Ansichten
(Zielplan-Woche, RS-Woche, Tagebuch, Beschwerden, Daten …) sind im selben Stil
umgesetzt; Untertitel, Easter Egg und Texte kommen aus der Konfiguration.

## 6. CI/CD-Workflow

**`ci.yml`** (PR nach `main`/`athlete/*`, Push auf `main`/`athlete/*`/`feature/*`):

| Job | Inhalt |
|---|---|
| Leckschutz (PR nach `main`) | kein PR von `athlete/*`, keine `athlete.lock` nach `main` |
| Prüfen (je Athlet) | Deploy-Guard/Konfigurationsvalidierung, `tsc`, ESLint, Vitest (Unit, Integration, Migration mit PGlite), `angleichen.sql` aktuell |
| Python-Bridge | Offline-Tests Schlaf- und Aktivitäts-Sync |
| Build (je Athlet) | `pnpm build` + Bundle-Isolation |

Auf `main` laufen alle Jobs für alle drei Athleten, auf `athlete/<id>` nur
für diesen.

**`athleten-sync.yml`** (nach grüner CI auf `main` oder manuell): pro Athlet
nacheinander main mergen → **Konflikt: Stopp, Issue, Branch unverändert** →
Guard, `tsc`, Lint, Tests, Build, Bundle-Isolation für diesen Athleten →
nur wenn alles grün: Push (bzw. PR im Modus `pr`) → Protokoll in der
Zusammenfassung. Pausierbar mit `ATHLETEN_SYNC=aus`. Ein fehlerhaftes
Feature erreicht so keine produktive Instanz.

## 7. Deployment-Prozess

Siehe [DEPLOYMENT.md](DEPLOYMENT.md). Kurz: Push auf `athlete/<id>` →
Vercel → Deploy-Guard (Athlet, Branch, Lock, Domain, Pflicht-ENV,
DB-/Garmin-Fingerprint) → optional Migration → Build → produktiv. Rollback
per Vercel *Instant Rollback* oder `git revert -m 1` des Sync-Merges.
Die Umstellung der Vercel-Projekte auf dieses Repository steht in
DEPLOYMENT.md („Finaler Deploy").

## 8. Datenbanktrennung

- Drei getrennte Datenbanken (Ben: Supabase, Joël: Supabase anderes Projekt,
  Jere: Neon), drei getrennte Zugangsdaten, nichts geteilt oder kopiert.
- Jede Konfiguration kennt den Fingerprint (SHA-256 von Host/DB/Benutzer)
  ihrer Datenbank; der Guard verweigert jede fremde. Mit den echten lokalen
  Zugangsdaten geprüft: Ben→Ben und Joël→Joël OK; Joël/Jere mit Bens DB,
  Ben mit Joëls DB → abgebrochen.
- Schema für alle gleich (additive, idempotente Migrationen); die Daten selbst
  bleiben in der jeweiligen Instanz.

## 9. Garmin-Datenschutz

- Jede Instanz nutzt ausschliesslich das Garmin-Konto ihres Athleten
  (`GARMIN_EMAIL`/`GARMIN_PASSWORD` nur in ihrem Vercel-Projekt); Token
  AES-GCM-verschlüsselt in der eigenen DB mit eigenem `TOKEN_ENC_KEY`.
- Garmin-Fingerprint pro Athlet; fremdes Konto bricht den Build ab.
- Keine Zugangsdaten, Token oder Gesundheitsdaten im Repository oder in
  Konfigurationen (nur Fingerprints). Gesundheitsdaten werden nie geloggt.
- Bundle-Isolation: Kein Build enthält Termine, Namen, Domains, Fingerprints
  oder Rekrutierungswerte eines anderen Athleten (für alle drei geprüft).
- Hinweis: `tests/fixtures/garmin/` sind Bens anonymisierte Garmin-Antworten
  (bereits zuvor in Bens und Jeres Repository); sie dienen nur Tests und
  gelangen in kein Bundle.

## 10. Tests

| Projekt | Testdateien | Tests |
|---|---|---|
| `me` | 48 | 426 |
| `joel` | 46 | 433 |
| `jere` | 53 | 551 |

Alle grün, keiner deaktiviert. Abgedeckt:

- **Gemeinsame Komponenten/Engine** für jede der drei Konfigurationen.
- **Original-Tests aller drei Apps** gegen die gemeinsame Codebasis
  (`*.me.test.ts`, `*.joel.test.ts`, `*.jere.test.ts`).
- **Athletenkonfiguration:** Gültigkeit, Eindeutigkeit, Ablehnung ungültiger
  Werte, aktive Konfiguration = `ATHLETE_ID`.
- **Trainingsplan-Generatoren** (alle drei), EP-Berechnungen (Jere),
  RS-Phasen mit Joëls Originaldaten, Zuordnung Plan ↔ Aktivität je Plan-Familie.
- **Datenbanktrennung und Garmin-Verbindung:** Deploy-Guard für alle sechs
  Richtungen (A mit DB/Konto von B), Branch/Lock/Domain/ENV.
- **Datenbank-Migrationen** auf echtem Postgres (PGlite), inkl. Joëls Schema
  (Stand 0002_trainingssystem) und Fremdschlüsseln der Waage.
- **Keine fremden Daten:** Quellcode-Scan und Bundle-Scan je Build.
- **Deployment-Konfiguration** und **Integrationsworkflow** (CI-Jobs oben).
- Manuell: Produktions-Builds aller drei gestartet und Seiten mit Session
  gerendert (Titel, Tabs, Easter Egg nur bei Jere, Demo nur bei Ben,
  Waage nur bei Ben, `/api/rs/*` nur bei Joël).
- **Ben unverändert:** `scripts/athlet/vergleiche-seiten.mjs` gegen den Build
  von `a61d60a` — 18 Demo-Seiten (mobil/Desktop): Text und DOM-Struktur
  überall identisch, 16 pixelgleich, 2 mit dem bekannten Karten-Rauschen
  (103/117 Pixel; Original gegen Original 99–135).

## 11. Migration

Siehe [MIGRATION.md](MIGRATION.md): Sicherungen, Git-Historie (Ben + Jere
gemergt, Joël angehängt, Archiv-Branches), Datenbanken (Joël: additive
Angleichung, Schritte vor dem Umstieg), Deployment-Anpassungen. Die alten
Repositories und Deployments sind unverändert.

## 12. Entwicklungsanleitung

Siehe [ENTWICKLUNG.md](ENTWICKLUNG.md). Kurzfassung:

1. `git switch -c feature/<name> main`
2. entwickeln mit `ATHLETE_ID=<id> pnpm dev`, Individuelles nur über `features.*`/Konfiguration
3. `pnpm test`, `npx tsc --noEmit`, `pnpm lint`, `ATHLETE_ID=<id> pnpm build`
4. PR nach `main` → CI für alle drei
5. Merge → Athleten-Sync übernimmt in `athlete/me|joel|jere` (nur bei grünen Tests, Konflikt = Issue)
6. Vercel deployt die drei Instanzen unabhängig; Guard prüft jede.
