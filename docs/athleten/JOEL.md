# Athlet `joel` — Joël

Konfiguration: [`config/athletes/joel.ts`](../../config/athletes/joel.ts) ·
Branch `athlete/joel` · Vercel `garmin-hub-joel` · Original:
`bien187/garmin-hub-joel` (README: [JOEL-ORIGINAL-README.md](JOEL-ORIGINAL-README.md),
Trainingssystem: [JOEL-TRAININGSSYSTEM.md](JOEL-TRAININGSSYSTEM.md)).

## Ziel und Trainingslogik

- **Einrücken in die Rekrutenschule als Stingersoldat, 15.02.2027.**
  Keine benotete Prüfung → `features.epModul = false`: keine EP-Noten, kein
  Taper, keine Probe-EP, keine EP-Checkliste.
- **RS-Trainingssystem** (`features.rsTrainingssystem`, Generator `rs-gym`) aus
  `garmin-hub-joel` 83c7852/e8fc5c6 (Stand 2b0cf79), inhaltlich unverändert:
  - Mo/Do bestehendes Oberkörpertraining (fest, wird nie umgebaut), Mo plus
    Beinmodul; Di/Fr Mobility & Stabilität; Mi Grundlagenausdauer auf dem
    Ergometer; Sa kontrollierter Lauf (HF-gesteuert); So Wandern bzw.
    Marschvorbereitung.
  - 5 Phasen ab Trainingsstart 11.11.2026 bis zum Einrücken, Grenzen relativ zu
    `ziel.vorbereitungAb` und `ziel.datum` (`lib/engine/rs/phasen.ts`, Test
    `lib/ep/__tests__/rs-phasen.joel.test.ts` prüft die Originaldaten).
  - Steigerung nur bei grüner Verträglichkeit (Beschwerden, Tagebuch,
    Vorwoche); Lauf +10 %/Woche, Gehen +15 %/Woche; ACWR > 1.3 deckelt,
    TSB < −20 kürzt.
  - Tagesempfehlung (wie geplant / reduziert / alternativ / Ruhe) als
    **Vorschlag** — der Plan ändert sich nur nach Bestätigung (Original bleibt
    als „ersetzt" erhalten).
  - Pace-Orientierung nur aus gemessener Pace bei Referenzpuls — in der
    gemeinsamen Codebasis aus der Aerobic-Performance-Analyse (Median der
    letzten 42 Tage) statt der früheren Tabelle `activity_metrics`.
- Ausgangslage: Rekrutierungs-Sporttest 31.03.2026 in `training.rekrutierung`;
  Start-/Zielgewicht und Jahrgang in `profil` (in den Einstellungen änderbar).

## Nur bei Joël aktiv — und warum

| Merkmal | Schalter | Grund |
|---|---|---|
| RS-Trainingssystem: Wochenplan mit Einheit-Details, Verschieben, Alternativen, Übungsanimationen; Tagebuch; Beschwerden; Tagesempfehlung; Gewicht & Ernährung | `features.rsTrainingssystem` | Joëls Trainingslogik (Plattfuss, Schienbeinbeschwerden, Gewichtsziel) |
| Werte-Tab (Globaltest, Plank, Liegestütze, Befinden) | `features.rsMesswerte` | Fortschritt ohne Notenskala, weil keine Prüfung ansteht |
| Manuelles Gewicht (kein Garmin-Waage) | Teil von `rsTrainingssystem` | Joël hat keine Waage; Bens Smart Weight Tracking (`features.gewicht`) bleibt aus |
| RS-Countdown („Eingerückt" danach) | `ziel.art = "rs"` | Ziel ist der Einrückungstag |

## Rad-Auswertung (`features.radAnalyse`: an)

Seit Dezember 2026 für alle eingeschaltet (ursprünglich Jere): Fahrten zeigen
in der Aktivität km/h, Anstiege, Watt und 5-km-Abschnitte statt Laufmetriken.
Die Rennrad-**Planung** (`features.rennrad`) bleibt an Jeres Bodyweight-Generator
gebunden.

## Garmin Wrapped (`features.wrapped`: an)

Der Jahresrückblick ist für alle drei Athleten eingeschaltet: Er arbeitet nur
mit den eigenen Garmin-Daten dieser Instanz, braucht keine eigene Seite und
keine Konfiguration je Athlet. Der Vergleich mit den anderen beiden ist
freiwillig — Joël gibt die Jahreswerte im Player selbst frei (keine
Gesundheitsdaten), und er funktioniert nur, wenn die Partner-Instanzen per
Umgebungsvariable verbunden sind. Details: [WRAPPED.md](../WRAPPED.md).

## Muskelkarte (`koerper`)

Kalibrierung und Routine aus Joëls Fragebogen (14.12.2026), Details:
[MUSKELKARTE.md](../MUSKELKARTE.md).

- `referenzSaetze: 5`: meist 2 Arbeitssätze je Übung bis zum Versagen —
  zwei Übungen für denselben Muskel (4 Sätze) sollen „erschöpft“ zeigen.
- `erholungTage`: Brust, Bizeps, Trizeps, Oberschenkel vorne 3 Tage
  (deutlicher Muskelkater am zweiten Tag), Rücken, Schultern, Bauch,
  hintere Oberschenkel, Gesäss 2, unterer Rücken und Waden 1.
- **Nur was Garmin aufzeichnet zählt** (Vorgabe Ben, 14.12.2026): Kraft nach
  den Übungen, wie Joël sie in Garmin Connect einträgt (Latzug zählt als
  Latzug, egal was der Plan vorsah), Lauf und Cardio nach der Sportart
  (Indoor-Velo → Velo-Profil). Die geplante Einheit springt nie ein
  (`MUSKELN_AUS_PLAN` nur im Bodyweight-Plan); eine „andere Aktivität“
  ohne Übungen trägt nichts bei.
- Nach dem Gym war die Karte leer: Maschinen-Sätze ohne gezählte
  Wiederholungen fielen weg, und der Plan-Ersatz kannte nur Jeres
  Bodyweight-Übungen. Jetzt zählen Sätze mit mindestens 15 s Dauer.
- Routine aktualisiert (`lib/engine/rs/uebungen.ts`, nur für den Plan):
  Donnerstag Latzug am Kabelturm, Rudern eng und breit, Trizeps Overhead,
  Pushdown, Lower Back Extension; Reverse Fly und Klimmzüge mit Band nicht
  mehr (bleiben für ältere Pläne in der Bibliothek), Lower Back Extension
  nicht mehr am Montag.

## Code-Orte

| Teil | Ort |
|---|---|
| Engine | `lib/engine/generatoren/rs-gym.ts`, `lib/engine/rs/` (Phasen, Übungen, Figur, Verträglichkeit, Empfehlung, Tagebuch, Beschwerden, Gewicht, Ernährung) |
| Planung | `lib/server/rs-plan-service.ts` (über die Fassade `lib/server/plan-service.ts`) |
| Routen | `/api/rs/plan`, `/api/rs/plan/generate`, `/api/rs/plan/[id]`, `/api/rs/plan/[id]/alternative`, `/api/rs/tagebuch`, `/api/rs/beschwerden`, `/api/rs/vorschlaege/[id]`, `/api/rs/empfehlung` (alle `rsZugang()`), `/api/messwerte` (Werte und Gewicht) |
| Oberfläche | `components/rs/` (Plan-Seite, Woche, Einheit-Detail, Gewicht, Tagebuch, Beschwerden, Empfehlung) im Design „Understated Performance" |
| Zuordnung | `lib/server/zielplan-matching.ts` (Gehen, Ergometer, Mobility; Tag in Schweizer Zeit) |
| Datenbank | `drizzle/0005_rs_trainingssystem.sql` (bei Joël bereits vorhanden → No-op) |
| Export | `scripts/rs/export-ki.mjs` (Markdown-Export, nur lokal ablegen) |

## Tests

Joëls Original-Tests laufen als `*.joel.test.ts`: `rs-plan`, `rs-steuerung`,
`rs-trainingssystem` (Generator, Gewicht, Ernährung, Empfehlung, Tagebuch,
Beschwerden, Übungen), `rs-phasen`, `countdown`, dazu
`lib/server/__tests__/rs-matching.joel.test.ts` (Zuordnung, Garmin-Standard,
Profil). Der Migrationstest spielt Joëls Datenbank-Stand inkl.
`0002_trainingssystem` durch (`drizzle/legacy/joel/`).
