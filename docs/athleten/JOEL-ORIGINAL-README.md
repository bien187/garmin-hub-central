> Produkt-README aus dem Original-Repository (Stand 2b0cf79, 2026-11-12), unverändert bis auf die Bildpfade. Verbindlich für die gemeinsame Codebasis sind [README.md](../../README.md) und [ABSCHLUSS.md](../ABSCHLUSS.md).

# Garmin Hub

Persönliche Single-User-Trainings-Webapp: synchronisiert alle Garmin-Daten
über die **inoffizielle Garmin-Connect-API**, wertet sie mit einer
**regelbasierten sportwissenschaftlichen Engine** aus (keine LLM-Aufrufe,
keine laufenden Kosten) und begleitet die **Vorbereitung auf die
Rekrutenschule als Stingersoldat** (RS-Start 15.02.2027).

> ⚠️ **Inoffizielle API:** Diese App loggt sich mit deinen normalen
> Garmin-Zugangsdaten ein (Libraries `garminconnect` + `garth`). Das ist
> von Garmin nicht offiziell unterstützt — Nutzung auf eigenes Risiko und
> ausschliesslich für den persönlichen Account. Zu häufige Logins können
> Rate-Limits/Captchas auslösen; deshalb werden die OAuth-Token
> AES-GCM-verschlüsselt in der DB gecacht (~1 Jahr gültig).

## Features

- **Dashboard**: RS-Countdown, **Pace bei gleichem Puls** als
  Fortschrittsindikator, **Konsistenz-Tracker** (12 Wochen gegen das
  Zeitbudget, Streak), Readiness-Ampel (Training Readiness, Body Battery,
  HRV, Schlaf, Ruhepuls) mit Handlungssatz, CTL/ATL/TSB-Fitness-Kurve
  (90 Tage), ACWR-Warnung, Mini-Body-Map, Wochenvergleich,
  Korrelations-Insights (z. B. Schlaf → Laufökonomie) — nur |r| ≥ 0.3,
  n ≥ 15, klar als Korrelation gelabelt.
- **Schlaf**: Garmin Sleep Score (übernommen, nie berechnet) als Ring mit
  Garmins Qualitätsstufe, Hypnogramm, Phasenanteile mit Richtwerten,
  nächtliche Herzfrequenz, SpO2, Atemfrequenz, HRV (gegen Garmin-Baseline),
  Stress, Body Battery und Bewegung auf gemeinsamer Zeitachse, 7-/30-Tage-
  Vergleich, 30-Nächte-Verlauf und regelbasierte Analyse. Bis 365 Nächte
  Historie per Chunk-Backfill. Details: [docs/SCHLAF.md](../../docs/SCHLAF.md).
- **Aktivitäten**: Liste mit Filter + Infinite Scroll + Polyline-Minikarten
  und **Intensitäts-Ampel** pro Lauf (Anteil der Zeit über Zone 2);
  Detailseite mit **3D-Flyover** (MapLibre + Terrarium-Terrain, Kamera folgt
  der Strecke, 1×/4×/10×, Scrubber, Live-km/Pace/HR/Höhe), Route eingefärbt
  nach HR oder Pace, Höhenprofil mit Karten-Hover-Sync, Splits, HR-Zonen,
  GAP (Minetti), EF, aerobe Entkopplung; bei Krafttrainings Satz-Tabelle +
  belastete Muskeln.
- **Karte**: Strava-artiger **Routen-Builder** (BRouter-Routing per Klick,
  Undo/Redo, Wegpunkte verschieben, Rückweg, Rundkurs, Luftlinien-Fallback),
  Live-Distanz/Hm/**Dauer auf Basis der eigenen GAP-Pace**, Höhenprofil,
  2D/3D-Toggle, Heatmap aller Aktivitäten, Speichern + **Push auf die Uhr**
  (`course-service`) + GPX-Export als Fallback.
- **Plan**: personalisiertes Trainingssystem für die RS-Vorbereitung
  (11.11.2026 – 15.02.2027, siehe unten und
  [docs/TRAININGSSYSTEM.md](JOEL-TRAININGSSYSTEM.md)): Wochenplan in fünf
  Phasen, das **bestehende Oberkörpertraining bleibt unverändert** (als
  „bestehend" markiert), dazu Beinmodul, Mobility & Stabilität,
  Grundlagenausdauer, kontrollierter Lauf und Wandern/Marsch. Detailansicht
  pro Einheit mit Übungen, Dosis, Puls-/Pace-Zielbereichen, Verschieben und
  Alternativen; **Übungsbibliothek mit einheitlichen Strichfigur-
  Animationen** (Start-/Endposition, Technik, Fehler, Sicherheit).
  **Workout-Push auf die Uhr**, Generator „Heute frei Schnauze", Tab
  **Gewicht** (Eingabe mit Uhrzeit, 7-Tage-Schnitt, Verlauf, Ziel,
  Kalorien-/Protein-Protokoll) und Tab **Werte** (Plank, Liegestütze,
  Rumpf-Globaltest, Befinden).
- **Tagesempfehlung**: Karte „Empfehlung heute" auf dem Dashboard aus
  Garmin-Werten (Readiness, HRV, Schlaf, Ruhepuls, Body Battery, ACWR, TSB)
  und eigenen Beschwerden — *wie geplant*, *reduzierte Intensität*,
  *gelenkschonende Alternative* oder *Regeneration*. Die App ändert den Plan
  **nie selbst**: jeder Vorschlag muss angenommen oder abgelehnt werden.
  Beschwerden zählen mehr als gute Garmin-Werte.
- **Trainingstagebuch** (Aktivitäten › Tagebuch): 5–10 typ-spezifische
  Fragen nach jeder Einheit, verknüpft mit Plan-Einheit und Garmin-Aktivität,
  nachträglich bearbeitbar, Erinnerung auf dem Dashboard solange offen.
- **Beschwerden** (Aktivitäten › Beschwerden): eigenständige Erfassung
  unabhängig von Garmin (Zeitpunkt, Stärke, Ort, Seite, Art, Dauer,
  Auswirkung), automatisch mit den Trainings der 72 Stunden davor verknüpft.
  Bei Warnzeichen: keine Lauf-/Marschsteigerung und Hinweis auf ärztliche
  Abklärung — die App stellt keine Diagnose.
- **Körper**: SVG-Body-Map (16 Muskelgruppen, vorne/hinten) mit
  Rest-Erschöpfung aus Kraft- **und** Laufeinheiten (exponentieller Abbau,
  muskelspezifisches τ), Bottom-Sheet mit Beiträgen + Sparkline,
  Systemik-Karte (TSB/ACWR/HRV-Trend).
- **PWA**: installierbar, Dark-first, Offline-Fallback auf letzte Daten.
- **Aktivitäts-Verwaltung**: **Löschen** (lokaler Soft-Delete, bleibt bei
  Garmin; kommt nach Sync nicht zurück; Swipe-to-Delete + Undo-Toast) und
  **Aktualisieren** (einzeln oder „letzte 30 Tage" gesammelt; frische Streams
  + Sätze von Garmin, manuell gepflegte Felder bleiben erhalten).
- **Plan → Garmin (Sammel-Push)**: „Alle an Garmin senden" mit Vorschau,
  explizitem `syncToGarmin`-Flag pro Einheit (kein Namens-Matching; Gym
  ausgeschlossen, per Switch umschaltbar), idempotent (keine Duplikate) und
  **rückgängig machbar** (entfernt Workout + Kalendereintrag bei Garmin).
- **Muskel-Template**: Gym-Einheiten ohne verwertbare Übungsdetails kann man
  manuell ein Template zuweisen (Push/Pull/Beine/Ganzkörper/Core); die
  Zuweisung überschreibt die Ableitung und übersteht den Resync.

## Sicherheit

- CSP + HSTS + X-Frame-DENY + Referrer-/Permissions-Policy (Kamera/Mikro aus),
  `noindex`.
- App-Login: zeitkonstanter Vergleich, signiertes HttpOnly-Cookie.
- DB-gestütztes Rate-Limiting: Login 8/15 min, Sync 240/10 min, Push 60/10 min.
- Handler-seitige Session-Prüfung zusätzlich zur Middleware; Garmin-Zugriff
  nur serverseitig; garth-Token AES-GCM-verschlüsselt in der DB.
- **In Vercel manuell aktivieren:** Deployment Protection für Preview-Deploys
  (sonst sind Preview-URLs öffentlich).

## Tech-Stack

Next.js 15 (App Router, TypeScript) · Tailwind v4 + shadcn/ui + lucide ·
Recharts · MapLibre GL (OpenFreeMap Liberty + AWS Terrarium Terrain, kein
API-Key) · BRouter Web-API · Supabase Postgres + Drizzle ORM ·
Python-Serverless-Functions (garminconnect/garth, pg8000) · jose-Cookie-Auth ·
Vitest (124 Tests für Engine, Plan und Countdown).

**Alles Free Tier:** Vercel Hobby, Supabase Free, OpenFreeMap, AWS Terrain
Tiles, BRouter — keinerlei bezahlte Keys.

## Architektur

```
Garmin-Uhr ──BT──> Garmin Connect Cloud
                        │  (inoffizielle API, garth-Token aus DB)
                        ▼
     Python Functions  /api/bridge/*   ← Vercel Cron (05:00 UTC) + Sync-Button
                        │  schreibt (pg8000)
                        ▼
              Supabase Postgres (Rohdaten + berechnete Metriken)
                        │  liest (Drizzle)
                        ▼
     Next.js Server Components / Route Handlers (Engine in TypeScript)
                        │
                        ▼
                PWA-Frontend (mobile-first)
```

Die Webapp rendert nie direkt gegen Garmin. Nur drei Aktionen sprechen live
mit Garmin: Sync, Workout-Push, Course-Push.

**Entscheidung Python-Hosting:** Die Python-Functions liegen im selben
Vercel-Projekt im Root-Ordner `api/bridge/` (Vercel unterstützt gemischte
Runtimes neben Next.js offiziell). Namenskonflikte mit Next-Routen sind
durch das Präfix `/api/bridge/*` ausgeschlossen; Next-eigene Handler leben
unter `/app/api/*`. Die Bridge akzeptiert nur Requests mit dem Header
`x-internal-key` (Shared Secret).

**Sync-Strategie:** inkrementell + idempotent. `sync_state` merkt sich
Fortschritt pro Datentyp; ein Aufruf verarbeitet ≤ 12 Aktivitäten bzw.
≤ 7 Gesundheits-Tage (je 300–500 ms Pause zwischen Garmin-Requests,
40-s-Zeitbudget) und liefert `hasMore`. Frontend/Cron loopen, bis alles da
ist — so überlebt auch der Erst-Import der kompletten Historie die
Vercel-Timeouts. Nach dem Sync materialisiert `recomputeAll()` alle
abgeleiteten Werte (`computed_daily`, `muscle_state`, Lauf-Modell,
Workout-Matching).

## Setup

### 1. Supabase

1. Kostenloses Projekt auf [supabase.com](https://supabase.com) anlegen.
2. Connection String kopieren: **Transaction Pooler** (Port 6543).

### 2. ENV

`.env.local` anlegen und füllen:

| Variable | Zweck |
|---|---|
| `GARMIN_EMAIL` / `GARMIN_PASSWORD` | Garmin-Connect-Zugangsdaten |
| `APP_PASSWORD` | Login-Passwort der App |
| `SESSION_SECRET` | `openssl rand -hex 32` |
| `INTERNAL_API_KEY` | `openssl rand -hex 32` — Next ↔ Python |
| `DATABASE_URL` | Supabase Pooler-URL |
| `TOKEN_ENC_KEY` | `openssl rand -hex 32` (exakt 64 Hex-Zeichen) |
| `CRON_SECRET` | `openssl rand -hex 16` — schützt den Cron-Endpoint |

### 3. Datenbank-Schema

```bash
pnpm db:push        # oder: Migrationen aus ./drizzle anwenden
```

Nach jedem Update mit neuer Migration (zuletzt `0001_schlaf`,
`0002_trainingssystem`) erneut ausführen. Solange eine Migration fehlt,
zeigen die betroffenen Bereiche einen Hinweis statt eines Fehlers.

### 4. Deployment (Vercel)

```bash
vercel              # Projekt anlegen, ENV-Variablen im Dashboard setzen
vercel --prod
```

Der tägliche Cron (`0 5 * * *` → `/api/cron/daily`) ist in `vercel.json`
konfiguriert (Hobby-Plan erlaubt tägliche Crons); Vercel sendet dabei
automatisch `Authorization: Bearer $CRON_SECRET`.

### 5. Erst-Import

App öffnen → einloggen → **Sync** auf dem Dashboard. Der Fortschrittsbalken
loopt durch die Chunks (komplette Aktivitäts-Historie + 365 Tage
Gesundheitsdaten). Verlangt Garmin MFA, erscheint eine Meldung — Code unter
**Einstellungen → Garmin-Verbindung** eingeben.

## Lokale Entwicklung

```bash
pnpm dev            # Next.js (Python-Bridge läuft lokal NICHT mit)
vercel dev          # inkl. Python-Functions (empfohlen zum Bridge-Testen)
pnpm test           # Vitest (Engine, Plan, Pace-bei-Puls, Countdown)
node scripts/gen-icons.mjs   # PWA-Icons neu generieren
```

Ohne `DATABASE_URL` rendert die App mit leeren Zuständen; ohne Bridge
zeigen Sync/Garmin-Status einen sauberen Fehlerbanner statt zu crashen.

## Trainingsplan

Trainingszeitraum **11.11.2026 – 15.02.2027** (RS-Eintritt als
Stingersoldat). Ausführlicher Plan mit Datenmodell und Entscheidungen:
[docs/TRAININGSSYSTEM.md](JOEL-TRAININGSSYSTEM.md).

**Ausgangslage.** 19 Jahre, 188 cm, Startgewicht 106 kg, beidseitig
Plattfüsse (rechts stärker), gelegentlich muskelkaterähnliche Beschwerden an
Schienbein aussen / Fussrücken / Sprunggelenk 1–3 Tage nach dem Joggen,
teils hypermobile Gelenke. Ziel ist allgemeine Belastbarkeit für die RS —
keine benotete Prüfung, kein Notenrechner.

**Oberste Regel: Das bestehende Oberkörpertraining bleibt unverändert.**
Übungen und Reihenfolge sind fest hinterlegt, Sätze, Wiederholungen und
Gewichte werden nicht vorgegeben („wie gewohnt"). Der Generator legt diese
Einheiten an, verändert sie aber nie.

| Tag | Einheit |
|---|---|
| Mo | **Brust & Bizeps (bestehend)** + Beinmodul (Beinpresse, Leg Curl, Leg Extension, Wadenheben; 2–3 Wdh. in Reserve) — der Montag ist verschiebbar |
| Di | Mobility & Stabilität 10–15 Min (Fuss, Sprunggelenk, Balance + Dead Bug) |
| Mi | Grundlagenausdauer 35–45 Min auf Ergometer/Crosstrainer, Puls aus den Garmin-Zonen |
| Do | **Rücken & Trizeps (bestehend)** — fixer Tag |
| Fr | Mobility & Stabilität 10–15 Min (Hüfte & Rumpf: Bird Dog, Pallof Press, Seitstütz) |
| Sa | Kontrollierter Lauf 30–40 Min (Run-Walk); Puls und Gesprächstempo steuern, Pace ist nur Orientierung |
| So | Wandern / Marschvorbereitung ab 60 Min ohne Gewicht |

**Phasen** (`lib/engine/phasen.ts`) — der Kalender gibt nur Obergrenzen vor:

| # | Zeitraum | Inhalt | Rucksack |
|---|---|---|---|
| 1 | 11.11. – 29.11.2026 | Belastbarkeit & Routine | – |
| 2 | 30.11. – 20.12.2026 | Ausdauer & Gehvolumen | bis 3 kg |
| 3 | 21.12.2026 – 24.01.2027 | Militärische Grundbelastbarkeit | bis 5 kg |
| 4 | 25.01. – 07.02.2027 | Festigen | bis 5 kg |
| 5 | 08.02. – 15.02.2027 | Entlastung vor dem Eintritt | – |

**Steigerung hängt nicht am Datum.** Ob eine Woche mehr bekommt, entscheidet
die Verträglichkeitsprüfung (`lib/engine/vertraeglichkeit.ts`) aus den
Beschwerden der letzten Tage, den Schmerzwerten im Tagebuch und den
absolvierten Einheiten. Dazu kommen: ACWR > 1.3 hält den Umfang, TSB < −20
kürzt die Ausdauereinheit, stark vorbelastete Quadrizeps/Waden machen den
Lauf gelenkschonend. Beim Wandern steigt immer nur **ein** Faktor (Dauer
*oder* Rucksack). Eine zweite Laufeinheit gibt es frühestens in Phase 3 und
nur, wenn der Lauf drei Wochen in Folge vertragen wurde. Im Beinmodul
starten Beinpresse und Leg Curl in Phase 1 mit 2 statt 3 Sätzen.

**Empfehlung ≠ Änderung.** Tagesempfehlungen werden als Vorschlag
gespeichert (`plan_vorschlaege`). Erst „Annehmen" ersetzt die Einheit; die
ursprüngliche bleibt mit Status `ersetzt` in der Historie. Warnzeichen
(Schwellung, punktueller Knochenschmerz, Humpeln, zunehmender oder
nächtlicher Schmerz) stoppen jede Lauf- und Marschsteigerung und zeigen den
Hinweis auf ärztliche Abklärung.

**Gewicht und Ernährung.** Zwischenziel unter 100 kg bis zum 15.02.2027.
Beurteilt wird der 7-Tage-Schnitt, nie ein Einzelwert. Die ersten drei
Wochen werden nur Kalorien und Protein protokolliert; danach gilt als
Richtwert ein moderates Defizit von 300–500 kcal bei 150–180 g Protein pro
Tag. Die App stellt daraus keine automatischen Ernährungsänderungen ab.

## Getroffene Annahmen

- **RS-Start:** 15.02.2027, editierbar unter Einstellungen; Countdown und
  Phasenlogik hängen daran.
- **Referenzpuls** für „Pace bei gleichem Puls" ist die Mitte von Zone 2
  (Karvonen). Er verschiebt sich, sobald Ruhepuls oder HFmax angepasst
  werden; bereits berechnete Werte werden beim nächsten Sync neu ermittelt.
- **HFmax 195** ist geschätzt, solange kein Max-Puls-Test vorliegt. Der
  Ruhepuls von 115 aus der Rekrutierung ist ein Stresswert unter Anspannung
  und fliesst bewusst **nicht** in die Zonen ein — der Sync überschreibt den
  Startwert mit dem 7-Tage-Median aus Garmin.
- **Trainingsstart** ist Mi, 11.11.2026 (Profil `trainingsStart`); daran
  hängen Startwoche, Gewichtsverlauf und die Erfassungsphase der Ernährung.
- **Intensitäts-Ampel:** bis 25 % der Zeit über Z2 gilt als locker, bis 50 %
  als grenzwertig. Grosszügig gewählt, weil Wellen im Gelände normal sind.

### Noch offen

Diese Angaben fehlen; die App arbeitet solange mit den Startwerten oben:
gemessener Maximalpuls, Sätze/Wiederholungen/Gewichte des bestehenden
Oberkörpertrainings (bewusst leer, „wie gewohnt"), aktuelle Werte für
Liegestütze und Plank, Abwesenheiten bis Februar 2027 und ob es in der RS
einen Fitnesstest mit konkreten Zielwerten gibt.
- **Health-Backfill:** 365 Tage (in `api/_lib/sync_logic.py` änderbar).
- **Course-Push:** Das JSON-Schema von `POST /course-service/course` ist
  inoffiziell; sollte Garmin es ändern, dient der GPX-Export als Fallback
  (manueller Import in Garmin Connect Web).
- **Kraft-Workout-Push:** Das Workout-Format bildet keine vollständige
  Satzstruktur für alle Übungen ab — Übungen landen als beschriftete
  Schritte auf der Uhr.
- **Muskelmodell:** Heuristik (im UI gekennzeichnet); gewichtete Läufe werden
  über den Aktivitätsnamen erkannt („Lastlauf", „Ruck", „Weste" bzw. „… kg").
- **Flyover-Kamera:** MapLibre besitzt keine FreeCamera-API (Mapbox-only);
  der Verfolger-Effekt ist mit `jumpTo` + geglättetem Bearing entlang eines
  `bezier-spline`-Kamerapfads umgesetzt.

## Engine-Formeln (lib/engine, unit-getestet)

- Banister-TRIMP `Dauer × HRr × 0.64 × e^(1.92·HRr)`, Session-RPE-Fallback
- CTL (τ=42 d) / ATL (τ=7 d) / TSB; ACWR 7:28 mit Ampel
- EF = (m/min)/HR (nur Läufe > 20 min, < 50 Hm); aerobe Entkopplung Pw:HR
- GAP über Minetti-Polynom `C(i) = 155.4i⁵ − 30.4i⁴ − 43.3i³ + 46.3i² + 19.5i + 3.6`
- Riegel `T2 = T1 × (D2/D1)^1.06` + Best-Effort-Erkennung (rollende Fenster)
- Zuschlag für gewichtete Läufe ~8.5 s/km pro 10 kg, auto-kalibriert per
  Ursprungs-Regression sobald echte gewichtete Läufe vorliegen
- Muskel-Erholung `Rest(t) = Σ Lᵢ·e^(−Δt/τ)` (Waden 30 h, kleine
  Oberkörpermuskeln 36 h, grosse Gruppen 48 h; τ×1.3 nach sehr hoher Last)
- Pearson-Korrelationen für Insights (|r| ≥ 0.3, n ≥ 15)
