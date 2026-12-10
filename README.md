<p align="center">
  <img src="public/icons/icon-512.png" width="88" height="88" alt="Garmin-Hub-Logo: Puls-Linie in Salbeigrün auf Navy">
</p>

<h1 align="center">Garmin Hub · Central</h1>
<p align="center"><strong>Eine Codebasis · drei Athleten · drei getrennte Apps</strong></p>
<p align="center">Garmin-Daten, ein adaptiver Trainingsplan und ein ehrlicher Blick auf den Fortschritt – mit eigener Trainingslogik, eigener Datenbank und eigenem Deployment für jeden Athleten.</p>
<p align="center"><a href="https://garmin-hub.vercel.app/demo"><strong>Live-Demo öffnen</strong></a> · fiktive Daten, ohne Login</p>

![Garmin Hub auf dem Desktop: Dashboard mit Training Readiness, Body Battery, Gesundheitswerten, Schlaf und letzten Aktivitäten](docs/screenshots/desktop-dashboard.png)

Garmin Hub Central vereint drei Garmin-Hub-Apps in einem Repository. Neue Funktionen
entstehen **einmal** auf `main` und erreichen über geprüfte Athleten-Branches die drei
Instanzen. Was sich zwischen den Athleten unterscheidet – Ziel, Trainingsplan,
Zusatzfunktionen, Texte – steht nicht verstreut im Code, sondern in **einer
Konfiguration pro Athlet**. Daten, Datenbanken, Garmin-Konten und Deployments bleiben
strikt getrennt.

Alles läuft im Free Tier von Vercel, Supabase und Neon, ohne bezahlte Dienste und ohne
Sprachmodelle. Die Oberfläche ist für das Smartphone gestaltet und lässt sich als PWA
installieren.

> [!NOTE]
> In diesem README heissen die drei Athleten **Athlet 1**, **Athlet 2** und **Athlet 3**.
> Auch die Branch-Namen in den Diagrammen sind pseudonymisiert (`A1`, `A2`, `A3`).

> [!WARNING]
> Garmin Hub nutzt die **inoffizielle Garmin-Connect-API** (`garminconnect` 0.3). Garmin
> unterstützt diese Anbindung nicht. Die Nutzung erfolgt auf eigenes Risiko, und jede
> Instanz arbeitet ausschliesslich mit dem Konto ihres Athleten.

## Ein Blick in die App

<table>
  <tr>
    <th>Dashboard</th>
    <th>Wochenplan</th>
    <th>Schlaf</th>
  </tr>
  <tr>
    <td><img src="docs/screenshots/mobile-dashboard.png" width="260" alt="Mobiles Dashboard mit Training Readiness, Body Battery, Ruhepuls, HRV, Stress und Form"></td>
    <td><img src="docs/screenshots/mobile-plan.png" width="260" alt="Wochenplan mit Trainingsblock, Fortschrittsring und Einheiten pro Tag"></td>
    <td><img src="docs/screenshots/mobile-schlaf.png" width="260" alt="Schlaf-Detailansicht mit Kopfwerten und Hypnogramm"></td>
  </tr>
  <tr>
    <th>Aktivitäten</th>
    <th>Aktivitätsdetail</th>
    <th>Routen-Builder</th>
  </tr>
  <tr>
    <td><img src="docs/screenshots/mobile-aktivitaeten.png" width="260" alt="Aktivitätsliste mit Minikarten, Distanz, Dauer und Pace"></td>
    <td><img src="docs/screenshots/mobile-aktivitaet.png" width="260" alt="Detail eines Laufs mit Kennzahlen, Karte und Flyover-Steuerung"></td>
    <td><img src="docs/screenshots/mobile-karte.png" width="260" alt="Routen-Builder mit Kartentypen und Höhenprofil"></td>
  </tr>
  <tr>
    <th>Muskelstatus</th>
    <th>Smart Weight Tracking<br><sub>nur Athlet 1</sub></th>
    <th>Freies Workout</th>
  </tr>
  <tr>
    <td><img src="docs/screenshots/mobile-koerper.png" width="260" alt="Body-Map mit Rest-Erschöpfung je Muskelgruppe, vorne und hinten, darunter systemische Ermüdung"></td>
    <td><img src="docs/screenshots/mobile-gewicht.png" width="260" alt="Gewichtsdiagramm mit Rohmessungen nach Messqualität und standardisiertem Trend"></td>
    <td><img src="docs/screenshots/mobile-generator.png" width="260" alt="Generator für ein freies Laufworkout nach Distanz oder Dauer und Anstrengung"></td>
  </tr>
</table>

Alle Screenshots stammen aus der [öffentlichen Demo](#öffentliche-demo) mit **fiktiven**
Daten und zeigen die Ausprägung von Athlet 1. Athlet 2 und Athlet 3 nutzen dasselbe
Design „Understated Performance" mit ihrem eigenen Plan und ohne Waage.

## Drei Athleten, eine Codebasis

|  | Athlet 1 | Athlet 2 | Athlet 3 |
| --- | --- | --- | --- |
| **Ziel** | Laufleistung, Ausdauer und allgemeine Fitness – ohne Zieltermin | Vorbereitung auf einen festen Stichtag, ohne benotete Prüfung | Vorbereitung auf eine benotete Eignungsprüfung (EP) |
| **Plan-Familie** | `fitness-block` | `rs-gym` (RS-Trainingssystem) | `ep-bodyweight` (Zielplan) |
| **Training** | Fester Wochenrhythmus in 4-Wochen-Blöcken: Mo Gym · Di Intervalle · Mi Zone 2 · Do Gym · Fr Ruhe · Sa/So frei | Feste Gym-Einheiten, dazu Mobility, Ergometer, Lauf und Wandern in fünf Phasen bis zum Stichtag | Nur Körpergewicht, höchstens 45 Min pro Einheit, flexible Tage mit Zeitfenstern, Rennrad an den üblichen Tagen, Taper vor der Prüfung |
| **Eigenes** | Garmin-Waage, öffentliche Demo | Tagebuch, Beschwerden, Tagesempfehlung, Werte-Tab | EP-Modul mit Noten, Seite „Daten", Rad-Analyse |
| **Datenbank** | Supabase | Supabase | Neon |
| **Deployment** | eigenes Vercel-Projekt | eigenes Vercel-Projekt | eigenes Vercel-Projekt |

Gemeinsam haben alle drei das Dashboard als Gesundheitsübersicht, Aerobic Performance,
Schlaf, Aktivitäten mit 3D-Flyover, den Routen-Builder, den Muskelstatus, den
Garmin-Sync und das Senden von Workouts auf die Uhr.

## Branches: vom Feature zur Instanz

Jede Änderung beginnt auf einer `feature/*`-Branch und kommt per Pull Request nach
`main`. Von dort übernimmt der **Athleten-Sync** sie in die drei Athleten-Branches – erst
nach grüner CI, Athlet für Athlet, und nur wenn für diesen Athleten Typecheck, Lint,
Tests, Build und Isolationsprüfung bestehen.

```mermaid
gitGraph
  commit id: "Basis"
  branch athlete/A1
  commit id: "Lock A1"
  checkout main
  branch athlete/A2
  commit id: "Lock A2"
  checkout main
  branch athlete/A3
  commit id: "Lock A3"
  checkout athlete/A1
  branch privat/A1
  commit id: "eigene Anpassungen"
  checkout main
  branch feature/neu
  commit id: "neues Feature"
  checkout main
  merge feature/neu id: "PR"
  checkout athlete/A1
  merge main id: "Sync A1"
  checkout athlete/A2
  merge main id: "Sync A2"
  checkout athlete/A3
  merge main id: "Sync A3"
  checkout privat/A1
  merge athlete/A1 id: "Update A1"
```

```mermaid
flowchart LR
  F["feature/*"] -->|"Pull Request<br>CI für alle drei"| M["main<br>gemeinsame Basis, nie produktiv"]
  M -->|"Athleten-Sync"| A1["athlete/A1"]
  M -->|"Athleten-Sync"| A2["athlete/A2"]
  M -->|"Athleten-Sync"| A3["athlete/A3"]
  A1 -->|"Merge"| P1["privat/A1<br>persönliche Anpassungen"]
  P1 --> I1[("Instanz 1<br>Vercel · Supabase")]
  A2 --> I2[("Instanz 2<br>Vercel · Supabase")]
  A3 --> I3[("Instanz 3<br>Vercel · Neon")]
  classDef a1 fill:#A4B99A,stroke:#A4B99A,color:#151B26
  classDef a2 fill:#8FA6C1,stroke:#8FA6C1,color:#151B26
  classDef a3 fill:#D69A72,stroke:#D69A72,color:#151B26
  class A1,P1,I1 a1
  class A2,I2 a2
  class A3,I3 a3
```

| Branch | Zweck | Unterschied zu `main` |
| --- | --- | --- |
| `main` | gemeinsame Basis und Integration, nie produktiv | – |
| `athlete/<id>` | eine Branch pro Athlet, Quelle seiner Instanz | nur `config/athlete.lock` (die Athleten-ID) |
| persönliche Branch von Athlet 1 | Instanz 1: `athlete/<id>` plus persönliche Anpassungen | eigene Commits, gemeinsame Updates per Merge von `athlete/<id>` |
| `feature/*` | neue Features, Pull Request nach `main` | – |

Der Fluss geht nur in eine Richtung. Athleten-Branches und die persönliche Branch werden
nie nach `main` gemergt; die CI blockiert Pull Requests von `athlete/*` und jede
`athlete.lock` auf `main`. Hat der Athleten-Sync einen Konflikt, hält er an, eröffnet ein
Issue und lässt die Branch unverändert. Ein fehlerhaftes Feature erreicht so keine
produktive Instanz.

## Was bei wem aktiv ist

Die App liest den Athleten nur an einer Stelle: `config/athlete.lock` auf der Branch und
die Umgebungsvariable `ATHLETE_ID` müssen übereinstimmen, sonst startet nichts. Der
Build-Alias `@athlet/aktiv` zeigt auf genau eine Konfiguration, darum landen nie fremde
Daten im Bundle. Unterschiede sind **Feature-Schalter** und **Plan-Familien**, keine
Abfragen auf einen Namen.

```mermaid
flowchart TB
  C["Gemeinsamer Code<br>app · components · lib · api"] --> W{"config/athlete.lock<br>= ATHLETE_ID"}
  W -->|"Athlet 1"| K1["Plan-Familie fitness-block<br>gewicht · demo"]
  W -->|"Athlet 2"| K2["Plan-Familie rs-gym<br>rsTrainingssystem · rsMesswerte"]
  W -->|"Athlet 3"| K3["Plan-Familie ep-bodyweight<br>epModul · rennrad · radAnalyse<br>datenSeite · leistungsanalyse …"]
  classDef a1 fill:#A4B99A,stroke:#A4B99A,color:#151B26
  classDef a2 fill:#8FA6C1,stroke:#8FA6C1,color:#151B26
  classDef a3 fill:#D69A72,stroke:#D69A72,color:#151B26
  class K1 a1
  class K2 a2
  class K3 a3
```

| Funktion | Schalter | Athlet 1 | Athlet 2 | Athlet 3 |
| --- | --- | :---: | :---: | :---: |
| Dashboard, Aerobic Performance, Schlaf, Aktivitäten, Karte, Muskelstatus, Garmin-Sync, Workout-Push, PWA | – | ✓ | ✓ | ✓ |
| Trainingsplan im festen Rhythmus mit 4-Wochen-Blöcken | Plan-Familie `fitness-block` | ✓ | – | – |
| Smart Weight Tracking: Garmin-Waage, Messqualität, Messprotokoll, Körperzusammensetzung | `features.gewicht` | ✓ | – | – |
| Öffentliche Demo unter `/demo` | `features.demo` | ✓ | – | – |
| RS-Trainingssystem: feste Gym-Einheiten, Mobility, Ergometer, Verträglichkeitsprüfung, Tagesempfehlung, Tagebuch, Beschwerden, Vorschläge statt automatischer Umbauten | `features.rsTrainingssystem` | – | ✓ | – |
| Werte-Tab ohne Notenskala (Plank, Liegestütze, Globaltest, Befinden) | `features.rsMesswerte` | – | ✓ | – |
| Zielplan nur mit Körpergewicht, ≤ 45 Min, Zeitfenster, Verpasstes wird nie nachgeholt | Plan-Familie `ep-bodyweight` | – | – | ✓ |
| EP-Modul: Noten, Benchmarks mit Notentabelle, Probe-EP, Checkliste, Taper | `features.epModul` | – | – | ✓ |
| Rennrad an den üblichen Tagen einplanen | `features.rennrad` | – | – | ✓ |
| Radspezifische Auswertung (km/h, Anstiege, Watt) | `features.radAnalyse` | – | – | ✓ |
| Seite „Daten": Umfang, Summen, Bestwerte, VO₂max, Gesundheitstrends | `features.datenSeite` | – | – | ✓ |
| Leistungsanalyse, Ausrüstung & Ausgangslage, Restwoche nach jedem Sync neu verteilen | `features.leistungsanalyse` · `ausruestungEinstellungen` · `wocheNachSyncNeuBewerten` | – | – | ✓ |

Ist ein Schalter aus, ist die Funktion auch **serverseitig** weg: Die Routen sind mit
`nurMitFeature()`, `nurZielplan()` bzw. `rsZugang()` abgesichert und antworten mit 404.
Neue Schalter stehen im Schema `config/athletes/schema.ts` und in allen drei
Konfigurationen; ungültige Kombinationen brechen Build und Tests ab.

### Nur in der persönlichen Branch von Athlet 1

Athlet 1 testet manche Neuerungen zuerst in seiner persönlichen Branch. Was sich bewährt
und allen nützt, kommt später als `feature/*`-Pull-Request nach `main`. Stand Dezember 2026:

- Intervalle als **norwegisches 4×4**, je Trainingsblock eine Abwechslung (Hügel, Tempo oder Spitzen)
- eigene **Datenseite für Skitage**: Abfahrten, Liftfahrten, Höhenmeter, Tempo je Abfahrt, Zeit auf Piste, im Lift und in Pausen
- **Nickerchen** im Tagesschlaf und auf der Schlafseite
- **schnellerer Sync** in einem einzigen Bridge-Aufruf, Fehlerseite statt Absturz, Neuberechnung mit fester Frist
- **Muskelstatus mit den genauen Garmin-Übungen** statt nur ihrer Kategorie
- Homescreen-Icon für das iPhone

## Was die App kann

| Bereich | Funktionen |
| --- | --- |
| **Dashboard** | Gesundheitsübersicht: Training Readiness und Body Battery mit 7-Tage-Vergleich, Ruhepuls, HRV, Stress und Form, Schlaf der letzten Nacht, letzte Aktivitäten, Wochenkennzahlen, 12-Wochen-Entwicklung, Form & Fitness (CTL/ATL/TSB), Aerobic Performance, Konsistenz und Korrelations-Insights. |
| **Aktivitäten** | Liste mit Sport-Symbol, Minikarte, Distanz, Dauer, Pace und Puls; Detail mit 3D-Flyover, Höhenprofil, Splits, Herzfrequenzzonen, GAP, Effizienz und aerober Entkopplung; Krafttrainings mit Satz-Tabelle und belasteten Muskeln. |
| **Karte** | Routen-Builder mit Routing per Klick, Undo/Redo, Rückweg, Rundkurs, Höhenprofil, Heatmap, GPX-Export und Senden auf die Uhr. |
| **Plan** | Adaptiver Wochenplan der jeweiligen Plan-Familie, Anpassung nach jedem Sync, Senden auf die Uhr mit Vorschau und Rückgängig, freies Workout. |
| **Körper** | Body-Map mit 16 Muskelgruppen und Rest-Erschöpfung, systemische Ermüdung (TSB, ACWR, HRV-Trend); bei Athlet 1 zusätzlich Smart Weight Tracking. |
| **Schlaf** | Detail pro Nacht mit Hypnogramm, Phasen, Herzfrequenz, SpO₂, Atmung, HRV, Stress und Body Battery, Vergleich mit 7 und 30 Tagen und regelbasierten Empfehlungen. |
| **Garmin** | Chunkweiser Sync mit Fortschritt, täglicher Cron, verschlüsselte Token, MFA in zwei Schritten, Herzfrequenzzonen aus dem Garmin-Konto. |
| **App** | Installierbare PWA mit Offline-Fallback, Dark-first-Design, Login mit einem Passwort pro Instanz. |

![Aerobic Performance auf dem Desktop: normierte Pace je Lauf, rollierender 28-Tage-Trend und Kennzahlen zur Datenqualität](docs/screenshots/desktop-aerob.png)

**Aerobic Performance** zeigt die Laufgeschwindigkeit bei vergleichbarer aerober
Belastung: Jeder Lauf wird in gleichmässige 5-Minuten-Abschnitte zerlegt, über ein
persönliches Puls-Tempo-Modell auf einen Referenzpuls normiert und zu einem
rollierenden 28-Tage-Trend zusammengefasst. Details: [Aerobic Performance](docs/AEROBE-LEISTUNG.md).

![Wochenplan auf dem Desktop: Entlastungswoche im 4-Wochen-Block mit Gym, Intervallen und Zone-2-Lauf](docs/screenshots/desktop-plan.png)

Der **Wochenplan** kommt aus der Plan-Familie des Athleten. Alle drei teilen die
Grundregeln der Engine – reine, deterministische Funktionen ohne Datenbank, mit Tests –
und die Anpassung nach jedem Sync. Fehlen Daten, zeigt die App „nicht verfügbar" statt
einer Null oder einer Schätzung.

## Öffentliche Demo

Unter **[garmin-hub.vercel.app/demo](https://garmin-hub.vercel.app/demo)** läuft eine Demo
ohne Login, ohne Garmin-Konto und ohne Datenbank. Sie nutzt dieselben Seiten und
Komponenten wie die App und zeigt die Ausprägung von Athlet 1 (`features.demo`).

- **Fiktive Daten.** `pnpm demo:daten` spielt in einem In-Memory-Postgres (PGlite) das
  Training einer erfundenen Person Woche für Woche durch – mit der echten Engine und dem
  echten Plan-Generator. Gespeichert wird ein statischer Snapshot in `public/demo/daten/`.
- **Nur lesend.** Die Middleware gibt ohne Session nur `/demo` frei und nur für GET und
  HEAD. Sync, Senden an die Uhr, Speichern und Löschen sind in der Demo gesperrt.
- **Festes Demo-Heute.** Der Snapshot zeigt Donnerstag, 11. März 2027, damit Woche,
  letzte Nacht und Plan stimmig bleiben.

## Datentrennung und Sicherheit

| Ebene | Schutz |
| --- | --- |
| **Bundle** | `@athlet/aktiv` bindet nur die eigene Konfiguration ein; `pnpm test:isolation` prüft jeden Build auf fremde Daten. |
| **Deployment** | Der Deploy-Guard prüft vor jedem Build Athlet, Branch, Lock-Datei, Domain, Pflicht-Umgebungsvariablen und die Fingerprints von Datenbank und Garmin-Konto. |
| **Daten** | Jede Instanz hat eigene Datenbank, eigenes Garmin-Konto, eigenes Passwort und eigene Secrets. |
| **Zugriff** | Middleware plus Session-Prüfung in jedem Route-Handler; ausgeschaltete Features sind serverseitig gesperrt. |
| **Garmin** | Token AES-GCM-verschlüsselt in der Datenbank, Wiederverwendung statt frischer Logins, MFA in zwei Schritten, Rate-Limits für Sync, Push und Login. |
| **Sensible Werte** | Schlaf- und Gewichtsdaten erscheinen weder in Logs noch in Fehlermeldungen. |

## Lokal starten

Voraussetzungen: Node.js 20 oder neuer, pnpm 9, Python 3.12 für die Garmin-Bridge, eine
PostgreSQL-Datenbank und für die Bridge die Vercel CLI.

```bash
pnpm install
ATHLETE_ID=<id> pnpm dev              # auf main Athlet wählen, auf athlete/<id> automatisch
pnpm test                             # Vitest für alle drei Athleten
pnpm vitest run --project <id>        # nur ein Athlet
ATHLETE_ID=<id> pnpm build            # Build inklusive Deploy-Guard
ATHLETE_ID=<id> pnpm test:isolation   # keine fremden Daten im Build
vercel dev                            # Next.js zusammen mit der Python-Bridge
```

Ohne Athleten-ID startet nichts – es gibt keine geratene oder zufällige Auswahl. Tests in
`*.test.ts` laufen für alle drei Athleten, `*.<id>.test.ts` nur für einen.

## Technik

| Ebene | Umsetzung |
| --- | --- |
| App | Next.js 15 App Router, React 19, TypeScript strict, Turbopack |
| Oberfläche | Tailwind CSS 4, shadcn/ui, Lucide, Geist, Recharts, MapLibre GL |
| Daten | PostgreSQL (Supabase bzw. Neon), Drizzle ORM, Zod; Migrationen additiv |
| Garmin-Bridge | eine Python-Function, `garminconnect` 0.3.21 mit eigener Anmeldung, `pg8000` |
| Hosting | drei Vercel-Projekte (Hobby) mit Cron, PWA mit Service Worker |
| Prüfungen | Vitest pro Athlet, PGlite für Migrationen, ESLint, TypeScript, Bundle-Isolation, Playwright für Screenshots |

```mermaid
flowchart LR
  Uhr["Garmin-Uhr"] --> GC["Garmin Connect"]
  GC <-->|"inoffizielle API"| B["Python-Bridge<br>api/bridge"]
  Knopf["Sync-Knopf"] --> N["Next.js<br>Route Handler"]
  Cron["Vercel Cron"] --> N
  N -->|"x-internal-key"| B
  B --> DB[("PostgreSQL<br>der Instanz")]
  N -->|"recomputeAll"| E["Engine<br>lib/engine"]
  E --> DB
  DB --> UI["Dashboard · Plan · Körper · Schlaf"]
```

## Dokumentation

| Dokument | Inhalt |
| --- | --- |
| [ABSCHLUSS.md](docs/ABSCHLUSS.md) | Struktur, Branches, Konfiguration, CI/CD, Deployment, Datentrennung, Tests |
| [ENTWICKLUNG.md](docs/ENTWICKLUNG.md) | Wie ein neues Feature entsteht und zu den Athleten kommt |
| [DEPLOYMENT.md](docs/DEPLOYMENT.md) · [MIGRATION.md](docs/MIGRATION.md) | Deployment, Rollback und Datenbank-Migrationen |
| [VERGLEICH.md](docs/VERGLEICH.md) | Herkunft der drei Apps und vollständige Feature-Liste |
| [ARCHITEKTUR.md](docs/ARCHITEKTUR.md) · [ENGINE.md](docs/ENGINE.md) | Datenfluss, Sync-Strategie und Formeln der Engine |
| [SCHLAF.md](docs/SCHLAF.md) · [AEROBE-LEISTUNG.md](docs/AEROBE-LEISTUNG.md) · [GEWICHT.md](docs/GEWICHT.md) | Schlaf, Aerobic Performance, Smart Weight Tracking |
| [EP-UND-TAPER.md](docs/EP-UND-TAPER.md) | EP-Modul und Taper |
| [GARMIN-DATENFORMAT.md](docs/GARMIN-DATENFORMAT.md) · [ANNAHMEN.md](docs/ANNAHMEN.md) | Garmin-Antwortformate und dokumentierte Annahmen |
| [CLAUDE.md](CLAUDE.md) | Regeln und Befehle für die Weiterentwicklung |

## Bekannte Grenzen

- **Inoffizielle API.** Ändert Garmin Endpunkte oder Anmeldung, kann der Sync ausfallen, bis die Bibliothek nachzieht.
- **Eine Person pro Instanz.** Jede Instanz hat ein Konto und ein Passwort, keine Benutzerverwaltung.
- **Schätzungen.** Muskelmodell, Schlafwerte und Körperzusammensetzung sind Modelle bzw. Geräte-Schätzungen, keine Messungen oder Diagnosen.
- **Vercel Hobby.** 60 Sekunden pro Function, höchstens 12 Functions pro Deployment, nur tägliche Crons.

Garmin Hub ist ein unabhängiges, privates Projekt ohne Verbindung zu Garmin Ltd.
„Garmin" ist eine Marke der Garmin Ltd.
