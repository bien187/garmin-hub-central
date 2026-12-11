# Analyse der drei Ausgangs-Apps

Stand der Analyse: 08.11.2026. Quellen: `bien187/garmin-hub` (main, `ba32716`),
`bien187/garmin-hub-jere` (main, `dee42c6`), `bien187/garmin-hub-joel`
(`feature/schlaf-tracking`, `ac8d3c5`; `main` = `96d49f8`).

> **Nachtrag 30.11.2026:** Seither übernommen: Ben `a61d60a` (11 Commits:
> Design „Understated Performance", Trainingslogik `fitness-block` ohne EP,
> Aerobic Performance, neue Schlaf-Seite, Garmin-Waage, Sync-Fixes), Jere
> `4e6c6fc` (Rennrad-Ausrichtung, Seite „Daten") und Joël `83c7852`,
> `e8fc5c6`, `2b0cf79` (RS-Trainingssystem). Die Matrix unten beschreibt den
> Ausgangsstand vom 08.11.; der heutige Stand steht in der Feature-Liste und
> in [ABSCHLUSS.md](ABSCHLUSS.md).

## Herkunft

- **Ben (garmin-hub)** ist das Original: 73 Commits, aktuellster Stand.
- **Jere** ist ein echter Git-Fork von Ben (gemeinsame Historie bis `8365f95`)
  mit 8 eigenen Commits; seither hat Ben einen weiteren Commit (`ba32716`,
  Flyover).
- **Joël** ist eine **ohne Git-Historie kopierte, ältere Fassung** von Bens App
  (4 eigene Commits ab 10.08.2026). Ihm fehlen 289 Dateien von Bens heutigem
  Stand; 105 Dateien sind identisch, 81 abweichend, 23 nur bei Joël.

## Vergleichsmatrix

| Bereich | Ben (`me`) | Jere (`jere`) | Joël (`joel`) |
|---|---|---|---|
| Ziel | EP Grenadier 18./19.11.2026 | EP Grenadier 14./15.01.2027 | RS Stingersoldat 15.02.2027, keine benotete Prüfung |
| Stack | Next.js 15.5, React 19, Tailwind v4, Drizzle, Python-Bridge | identisch (+ `db:migrate`) | Next.js 15 (älter), gleiche Grundbausteine |
| Python-Bridge | 1 Function `api/bridge/index.py` (`?aktion=`) | identisch | 7 Einzel-Functions (`sync.py`, `mfa.py`, `push_*.py` …) |
| Trainingsplan | festes Skelett: Gym Mo/Do/So, Lastläufe, Probe-EP, Kalender-Phasen | Einheiten-Pool, flexible Tage mit Zeitfenstern, ≤ 45 Min, Bodyweight, Rennrad, Neubewertung nach Sync | Gym Mo/Do + Rumpf Mi + 2 Läufe, Run-Walk, Rucksackmärsche, Phasen aus Restwochen, Budget-Prüfung |
| Phasen | fest (Aerobe Basis, Last & Hügel, Spezifisch, Taper) | aus Zeitraum + Niveau abgeleitet | aus Restwochen (Basis, Aufbau, Militärspezifisch, Einrücken) |
| Taper | ab EP − 13, feste Daten | relativ zum EP-Datum, Bodyweight-Texte | keiner |
| Benchmarks | EP-Disziplinen mit Notentabelle (`ep_benchmarks`) | gleich, eigene Zielwerte | Werte-Tab ohne Noten (`benchmarks`): Globaltest, Plank, Liegestütze, Gewicht, Befinden |
| Ausrüstung | Gym, Stange, Weste, Rucksack | keine (Bestätigung in den Einstellungen) | Gym |
| Zusatzfeatures | öffentliche Demo `/demo` | Leistungsanalyse, Rad-Analyse, Rennrad-Planung, Ausrüstungs-Formular, Easter Egg „Jere du Sigma" | Rekrutierungs-Ausgangslage |
| Datenbank | Supabase, Migrationen 0000–0002 | Neon (Vercel Storage), 0000–0002, Migration beim Build | Supabase, eigenes älteres Schema (0000, 0001_schlaf), u. a. `activity_metrics`, `benchmarks`, ohne `ep_benchmarks` und 7 neuere Spalten |
| Deployment | Vercel `garmin-hub` | Vercel `garmin-hub-jere`, `buildCommand` mit Migration | Vercel `garmin-hub-joel` |
| Design | Dark-first, Tokens in `globals.css` | identisch | ältere Fassung desselben Designs |
| Tests (Vitest) | 340 | 387 | Engine/Plan/Schlaf/Countdown |
| PWA/Offline | Manifest + Service Worker | identisch (eigene Beschreibung) | identisch (`sw.js` gleich) |
| Abhängigkeiten | Referenz | + `db:migrate`-Skript | ältere Versionen, gleiche Bibliotheken |

## Wie die Unterschiede zusammengeführt wurden

| Unterschied | Lösung in der gemeinsamen Codebasis |
|---|---|
| EP-Termine, Taper-Stichtage | `config/athletes/<id>.ts → ziel.*`, Stichtage relativ (`lib/ep/konstanten.ts`) |
| Phasenmodelle | `training.phasenModell` (fest/abgeleitet) bzw. RS-Phasen (`lib/ep/phasen.ts`) |
| Drei Plan-Logiken | `training.generator` → Plan-Familien: `fitness-block` (Ben, `lib/engine/plan.ts`), `ep-bodyweight` (Jere, `lib/engine/generatoren/`), `rs-gym` (Joël, `lib/engine/generatoren/rs-gym.ts` + `lib/engine/rs/`), Original-Code je Athlet unverändert |
| Wochenplanung | Fassade `lib/server/plan-service.ts` → `fitness-plan-service.ts` (Ben) · `zielplan-service.ts` (Jere) · `rs-plan-service.ts` (Joël) |
| Zusatzfeatures | `features.*` (Schalter je Athlet), Routen liefern 404, wenn aus |
| Persönliche Texte/Werte | `design.*`, `profil.*`, `training.zielwerte`, `training.rekrutierung` |
| Joëls älteres Schema | additive Migration `drizzle/angleichen.sql` |
| Joëls 7 Bridge-Functions | ersetzt durch die gemeinsame Bridge (gleiche Aktionen) |

## Vollständige Feature-Liste

Alle Features sind in der gemeinsamen Codebasis vorhanden. Spalten: wo das
Feature ursprünglich existierte → für wen es heute aktiv ist.

| Feature | Ursprung | Aktiv für |
|---|---|---|
| Dashboard: Countdown mit Phase | alle | alle (Titel aus `ziel.titel`) |
| Pace bei gleichem Puls | alle | alle |
| Konsistenz-Tracker (12 Wochen, Streak, Budget) | alle | alle |
| Readiness-Ampel mit Handlungssatz | alle | alle |
| CTL/ATL/TSB-Kurve, ACWR-Warnung | alle | alle |
| Mini-Body-Map, Wochenvergleich, Summen | alle | alle |
| Korrelations-Insights (|r| ≥ 0.3, n ≥ 15) | alle | alle |
| Dashboard als Gesundheitsübersicht, Aerobic Performance, Entwicklung | Ben (Design 2.0) | alle |
| Smart Weight Tracking (Garmin-Waage, Messprotokoll, Körperzusammensetzung) | Ben | `features.gewicht` (Ben) |
| Trainingslogik `fitness-block` (4-Wochen-Blöcke) | Ben | Generator `fitness-block` (Ben) |
| EP-Noten-Widget, EP-Prognose | Ben (bis Nov.), Jere | `features.epModul` (Jere) |
| Schlaf: Score-Ring, Hypnogramm, Phasen, HF/SpO2/Atmung/HRV/Stress/Body Battery, 7/30-Tage, Analyse, 365-Nächte-Backfill | alle (Joël: Feature-Branch) | alle |
| Aktivitäten: Liste, Filter, Infinite Scroll, Minikarten, Intensitäts-Ampel | alle | alle |
| Aktivitätsdetail: 3D-Flyover (Satellit), Höhenprofil, Splits, Zonen, GAP, EF, Entkopplung, Satz-Tabelle | alle | alle |
| Radspezifische Auswertung (km/h, Anstiege, Watt, 5-km-Abschnitte) | Jere | `features.radAnalyse` (alle, seit Dez. 2026) |
| Löschen (Soft-Delete, Swipe, Undo), Aktualisieren (Resync) | alle | alle |
| Muskel-Template für Gym-Einheiten | alle | alle |
| Karte: Routen-Builder (BRouter), Undo/Redo, Rückweg, Rundkurs, 2D/3D, Kartentypen, Heatmap, GPX, Course-Push | alle | alle |
| Wochenplan (adaptiv), Anpassungsprotokoll nach Sync | alle | alle (Generator je Athlet) |
| Feste Gym-Tage | Ben, Joël | `trainingstage.feste` (Ben, Joël) |
| Zeitfenster je Tag, flexible Tagesauswahl, Neubewertung nach Sync | Jere | `trainingstage.flexibel`, `features.wocheNachSyncNeuBewerten` (Jere) |
| Rennrad an üblichen Tagen | Jere | `features.rennrad` (Jere) |
| Bodyweight-Übungsbibliothek, Dauerberechnung, ≤ 45 Min | Jere | Generator `ep-bodyweight` (Jere) |
| RS-Trainingssystem: feste Gym-Einheiten, Mobility, Ergometer, Lauf, Wandern, Verträglichkeitsprüfung, Einheit verschieben/ersetzen, Übungsanimationen | Joël | `features.rsTrainingssystem` (Joël) |
| Trainingstagebuch, Beschwerden, Tagesempfehlung, Gewicht & Ernährung (manuell) | Joël | `features.rsTrainingssystem` (Joël) |
| Seite „Daten" (Umfang, Summen, Bestwerte, VO2max, Gesundheitstrends) | Jere | `features.datenSeite` (Jere) |
| Rennrad-Ausrichtung (Block-Wochen, Rad-Generator) | Jere | `features.rennrad` (Jere) |
| Workout-Push, Sammel-Push mit Vorschau, Rückgängig | alle | alle (Standard je Generator) |
| „Heute frei Schnauze" (Lauf) | alle | alle |
| „Heute frei Schnauze" Bodyweight-Modus | Jere | Generator `ep-bodyweight` |
| EP-Benchmarks mit Notentabelle, Probe-EP mit Metronom, EP-Checkliste, Taper | Ben (bis Nov.), Jere | `features.epModul` (Jere) |
| Leistungsanalyse | Jere | `features.leistungsanalyse` (Jere) |
| RS-Werte-Tab + Rekrutierungs-Ausgangslage | Joël | `features.rsMesswerte` (Joël) |
| Ausrüstung & Ausgangslage (Einstellungen) | Jere | `features.ausruestungEinstellungen` (Jere) |
| Profil-Einstellungen, Garmin-Zonen, MFA, Garmin-Verbindung | alle | alle |
| Öffentliche Demo `/demo` | Ben (Jere: aus) | `features.demo` (Ben) |
| Easter Egg „Jere du Sigma" | Jere | `design.easterEgg` (Jere) |
| PWA, Offline-Fallback, Dark-first | alle | alle |
| Sicherheit: CSP, HSTS, Login, Rate-Limits, AES-GCM-Token | alle | alle |
| Sync-Fixes (langsame Garmin-Antwort, Bridge hinter Deployment Protection) | Jere/Joël | alle |
| Neon-Unterstützung, `db:migrate` | Jere | alle |
| Skitage: eigene Sportart „Ski" und Datenseite (Abfahrten, Lift, Pausen, km/h, Höhen) | Ben (`ben`) | alle |
| Nickerchen im Tagesschlaf und auf der Schlafseite | Ben (`ben`) | alle |
| Kombinierter Sync (ein Bridge-Aufruf), Fehlerseiten, App-Fehlerprotokoll in den Einstellungen | Ben (`ben`) | alle |
| Muskelstatus mit genauen Garmin-Übungsnamen, Sätze nach Korrektur in Garmin Connect neu | Ben (`ben`) | alle |
| Homescreen-Icon für iOS (auch im Wurzelverzeichnis) | Ben (`ben`) | alle |
| Garmin Wrapped: Jahresrückblick als Story auf dem Dashboard, Musik, Teilbild, Vergleich freigegebener Jahreswerte ([WRAPPED.md](WRAPPED.md)) | neu (Dez. 2026) | `features.wrapped` (alle) |
