> Joëls Beschreibung des RS-Trainingssystems (garmin-hub-joel, Stand 2b0cf79). In der gemeinsamen Codebasis: Engine `lib/engine/rs/` und `lib/engine/generatoren/rs-gym.ts`, Planung `lib/server/rs-plan-service.ts`, Routen `/api/rs/*`, Oberfläche `components/rs/` — siehe [JOEL.md](JOEL.md).

# Trainingssystem Joël – Implementierungsplan

Stand: 12.11.2026 (umgesetzt, siehe Abschnitt 9) · Trainingszeitraum 11.11.2026 – 15.02.2027 (RS-Eintritt)

## 1. Befund: Was die App heute kann

| Bereich | Bestehend | Wiederverwendung |
|---|---|---|
| Garmin-Sync | Python-Bridge (`api/bridge/sync.py`, `api/_lib/sync_logic.py`): Aktivitäten + Streams + Kraft-Sätze, Tagesgesundheit, Schlaf. Inkrementell, idempotent, Cron 05:00 UTC. | **Unverändert.** Keine neuen Garmin-Endpunkte nötig; Forerunner 570 liefert bereits HF, HFV, Schlaf, Readiness, Body Battery, Training Load, Zonen. |
| Datenmodell | `planned_workouts` (Datum, Typ, Titel, `struktur` jsonb, Status, `matchedActivityId`), `activities`, `strength_sets`, `daily_health`, `computed_daily`, `muscle_state`, `benchmarks` (Typ `gewicht` existiert), `app_settings` (Profil) | Plan↔Aktivität-Verknüpfung existiert (`matchedActivityId`). `benchmarks` wird für Gewicht erweitert. |
| Workout-Struktur | `lib/garmin/workout-types.ts`: `WorkoutStruktur` mit `schritte` (Lauf) oder `uebungen` (Kraft); Push auf die Uhr via `workout-json.ts` | Erweitert um `uebungId`-Referenz in die Übungsbibliothek. Garmin-Push bleibt kompatibel. |
| Plan-Generator | `lib/engine/plan.ts`: deterministisch, 4 Phasen nach Restwochen, 2 Gym + 1 Rumpf + 2 Läufe, ACWR/TSB-Deckel, Entlastungswoche | **Wird ersetzt** (Phasen, Wochenstruktur, Oberkörper-Vorgaben passen nicht mehr). Steuerlogik (ACWR, TSB, Muskelzustand, +10 %/Woche) wird übernommen. |
| Readiness | `components/dashboard/readiness-card.tsx`: Ampel aus Readiness/BB/HRV/Schlaf | Basis der Tagesempfehlung; wird in die Engine verschoben und um Beschwerden ergänzt. |
| Matching | `lib/server/compute.ts#matcheGeplanteEinheiten`: Typ + Datum + Dauer ±35 % | Erweitert um neue Typen (Ergometer, Wandern, Mobility). |
| UI-Kit | Tabs, Sheet, Slider, Select, Switch, Toast, Card, Dialog; Dark-first; mobile Tab-Bar mit 5 festen Plätzen | Alles wiederverwendbar. Keine neuen Tabs in der Navbar; neue Inhalte als Unter-Tabs/Sheets. |
| Tests | Vitest, 158 Tests (Engine, Plan, Countdown, Schlaf) | `plan.test.ts` wird für den neuen Generator neu geschrieben. |

Datenlage für Zielbereiche (Stand 10.11.): Ruhepuls 56 (7-T-Median), HFmax 195 (Schätzung, kein Test). Karvonen-Zonen: Z1 126–139 · **Z2 139–153** · Z3 153–167 · Z4 167–181. Letzte 9 Läufe: Ø HF 149–162 (fast alles Z3), Pace bei 146 bpm zwischen 6:52 und 9:12 /km (Median ≈ 8:30). 5-km-Schätzung 38:54. → Lauf-Zielbereiche kommen **aus `activity_metrics.pace_bei_ref_hf`** (Median der letzten 6 Wochen ± 8 %), nicht aus Formeln. Ohne Daten gilt nur die HF-Vorgabe.

## 2. Entscheidungen

1. **Bestehendes Oberkörpertraining = eigene, fixe Einheiten.** Mo „Brust & Bizeps (bestehend)“ und Do „Rücken & Trizeps (bestehend)“ werden mit der vorgegebenen Übungsliste angelegt, Flag `fest = true`. Der Generator legt sie an, verändert sie aber nie (keine Sätze/Wdh/Gewichte erfunden – Felder bleiben leer, „wie gewohnt“). Beinmodul = **separate Einheit** am Montag, damit sie einzeln verschiebbar/kürzbar ist.
2. **Übungsbibliothek im Code, nicht in der DB** (`lib/engine/uebungen.ts`). Statischer Inhalt, versionierbar, keine Migration. **Anleitungen als einheitliche Animationen, keine Bilder oder Videos:** eine SVG-Strichfigur (`components/uebungen/figur-animation.tsx`) mit festen Gelenkpunkten; pro Übung sind Start- und Endpose als Koordinaten hinterlegt, die Komponente interpoliert in einer Schleife zwischen den Posen (CSS/requestAnimationFrame, Pfeile für die Bewegungsrichtung, Pause an den Endpunkten). Gleicher Stil für alle Übungen, offline, keine Bilddateien. Jede Übung hat eine ID, auf die `WorkoutStruktur.uebungen[].uebungId` zeigt.
3. **Fünf Phasen nach Kalender, Steigerung nach Verträglichkeit.** Die Phase bestimmt Obergrenzen (Laufminuten, Gehdauer, Rucksack-kg). Ob die Woche steigert, entscheidet die Vertäglichkeitsprüfung: Beschwerden der letzten 7 Tage, Tagebuch-Schmerzwerte, absolvierte Einheiten, ACWR, TSB.
4. **Empfehlung ≠ Änderung.** Die Engine schreibt Vorschläge in `plan_vorschlaege` (Status `offen`). Erst „Annehmen“ ersetzt die Einheit: die ursprüngliche bekommt Status `ersetzt`, die neue wird eingefügt (Historie bleibt). Beschwerden überstimmen gute Readiness.
5. **Gewicht über `benchmarks` (Typ `gewicht`)**, erweitert um Uhrzeit (`erfasst_am`) und PATCH. Zielgewicht/Startgewicht ins Profil (`startGewichtKg: 106`, `zielGewichtKg: 99.9`, `trainingsStart: 2026-11-11`). Profil-Gewicht 110 → 106 korrigieren.
6. **Tagebuch pro Einheit** als eine Zeile mit `antworten` jsonb, validiert über typ-spezifische zod-Schemas. Verknüpft mit `planned_workout_id` und/oder `activity_id`. Mobility ohne Garmin-Aktivität → Tagebuch über die Plan-Einheit („Erledigt“ öffnet das Tagebuch).
7. **Beschwerden eigenständig** (`beschwerden`-Tabelle). Verknüpfung zu Trainings wird beim Lesen berechnet (Aktivitäten der 72 h davor), nicht gespeichert – bleibt korrekt, wenn Aktivitäten nachsynchronisiert werden.
8. **Navbar bleibt bei 5 Tabs.** Plan-Tab bekommt Unter-Tabs: Woche · Werte (Gewicht, Beschwerden, Ernährung, Messwerte) · Generator. Aktivitäten-Tab: Tagebuch-Badge + Beschwerde-Nachtrag.

## 3. Datenmodell (Migration `0002_trainingssystem`)

```
planned_workouts            + fest boolean default false
                            + verschoben_von date
                            + status: 'ersetzt' zusätzlich erlaubt
                            + typ neu: beine, mobility, ausdauer_ga, wandern
                              (bestehend: kraft_gym, kraft_core, lauf_z2, run_walk, marsch, alternativ, ruhe …)

benchmarks                  + erfasst_am timestamptz   (Gewicht mit Uhrzeit; bestehende Zeilen: datum 12:00)

trainings_tagebuch          id, planned_workout_id?, activity_id?, datum, typ
                            (lauf|kraft|marsch|mobility|ausdauer), antworten jsonb,
                            erstellt_am, aktualisiert_am

beschwerden                 id, zeitpunkt timestamptz, intensitaet 0–10, lokalisation,
                            seite (links|rechts|beide), art, dauer_tage?, alltag 0–3,
                            training_auswirkung (keine|reduziert|ausgefallen), notiz,
                            erstellt_am

plan_vorschlaege            id, datum, planned_workout_id, art
                            (wie_geplant|reduziert|alternativ|ruhe), begruendung jsonb,
                            ersatz jsonb (PlanEinheit), status (offen|angenommen|abgelehnt),
                            vorgeschlagen_am, entschieden_am

app_settings.profil         + geburtsjahr 2007, startGewichtKg 106, zielGewichtKg 99.9,
                            trainingsStart '2026-11-11', gewichtKg → 106
```

Beziehungen: `plan_vorschlaege.planned_workout_id → planned_workouts.id`, `trainings_tagebuch.{planned_workout_id, activity_id}`, `planned_workouts.matched_activity_id → activities.id` (bestehend).

## 4. Engine (reine Funktionen, getestet)

| Datei | Inhalt |
|---|---|
| `lib/engine/phasen.ts` | 5 Phasen mit Datumsgrenzen + Obergrenzen (Lauf-Min, Geh-Min, Rucksack-kg, Mobility-Min, Beinmodul ja/nein). `phaseFuer(datum)`. |
| `lib/engine/uebungen.ts` | Übungsbibliothek: ID, Name, Kategorie, Dosis, Start/Ablauf/Ende, Technik (2–3), Fehler, Sicherheit, Muskelgruppen, Posen (Start/End-Gelenkpunkte + Richtungspfeile) für die Animation. Bestehende Oberkörperübungen als Einträge ohne Dosis. |
| `lib/engine/plan.ts` (neu) | `generiereWochenplan`: Mo fest + Beinmodul · Di/Fr Mobility 10–15 · Mi GA 35–45 (Ergometer/Crosstrainer, HF aus Zonen) · Do fest · Sa Lauf 30–40 (HF Z2, Pace aus Daten) · So Wandern 60–90 → Steigerung nach Phase + Verträglichkeit. Montag verschiebbar ohne Folgetag-Kollision. |
| `lib/engine/vertraeglichkeit.ts` | Aus Beschwerden + Tagebuch + Aktivitäten: `steigernErlaubt`, `laufenErlaubt`, `warnsignale` (Schwellung, punktueller Knochenschmerz, Gangbild, zunehmend) → medizinischer Hinweis. |
| `lib/engine/empfehlung.ts` | Tagesempfehlung aus Readiness/HRV/Schlaf/Ruhepuls/ACWR/TSB/Muskeln/Beschwerden → `wie_geplant | reduziert | alternativ | ruhe` + Begründungen + Ersatz-Einheit. |
| `lib/engine/tagebuch.ts` | Fragenkataloge pro Typ (Skalen, Auswahl, Mehrfach, Freitext) + zod-Schemas. |
| `lib/engine/gewicht.ts` | 7-Tage-Mittel, Δ seit Start, Zielfortschritt, Wochentrend. |
| `lib/engine/ernaehrung.ts` | Phase 1 (bis 02.12.) Erfassen; danach Defizit 300–500 kcal, Protein 150–180 g; Bewertung nur über Wochenmittel des Gewichts. |

## 5. API

```
GET/POST/PATCH/DELETE  /api/benchmarks           (PATCH + erfasst_am neu)
GET/POST/PATCH         /api/tagebuch             (?offen=1 für Erinnerungen)
GET/POST/PATCH/DELETE  /api/beschwerden
GET                    /api/empfehlung?datum=    (berechnet + persistiert offene Vorschläge)
POST                   /api/vorschlaege/[id]     ({ entscheidung: annehmen|ablehnen })
PATCH                  /api/plan/[id]            (+ datum für Verschieben, + status ersetzt)
GET                    /api/uebungen/[id]        (optional; Bibliothek ist auch clientseitig importierbar)
```

Alle Handler: `requireSession()` + `parseBody(zod)` aus `lib/api.ts`.

## 6. UI

**Plan-Tab › Woche**: Phasenbanner (Nr., Name, Zeitraum, Fokus) · Einheiten-Karte mit Badge „Bestehend“ (fest) · Detail-Sheet: Übungsliste mit Dosis, Animation, Technik/Fehler/Sicherheit; bei Läufen HF/Pace-Zielbereiche · Aktionen: Erledigt (öffnet Tagebuch), Verschieben (Datumswahl, warnt bei Kraft an Folgetagen), Alternative anzeigen, Auf die Uhr.
**Plan-Tab › Werte**: Gewicht (Eingabe mit Uhrzeit, Verlauf-Chart, 7-T-Mittel, Δ Start, Ziel) · Beschwerden (Liste + Erfassen) · Ernährung (Phase, Richtwerte) · bestehende Messwerte.
**Aktivitäten-Tab**: Badge „Tagebuch offen“ pro Aktivität · Detail: Tagebuch-Karte (ausfüllen/bearbeiten) · Kopf: „+ Beschwerde“.
**Dashboard**: Karte „Empfehlung heute“ mit Annehmen/Ablehnen · Karte „Offene Tagebücher“ (Erinnerung) · Gewichts-Mini-Kachel.

## 7. Reihenfolge (jeder Schritt einzeln prüfbar)

| # | Schritt | Dateien | Prüfung |
|---|---|---|---|
| 1 | Schema + Migration + Profil-Erweiterung | `lib/db/schema.ts`, `drizzle/0002_*`, `lib/profil-typen.ts` | `pnpm db:generate`, tsc |
| 2 | Phasen + Übungsbibliothek + Verträglichkeit | `lib/engine/phasen.ts`, `uebungen.ts`, `vertraeglichkeit.ts` + Tests | vitest |
| 3 | Neuer Generator (Oberkörper fest, Beine, Mobility, GA, Lauf, Wandern) + Matching-Typen | `lib/engine/plan.ts`, `lib/server/plan-service.ts`, `compute.ts` | vitest (neu), bestehende Push-Logik unverändert |
| 4 | Plan-Tab: Detail-Sheet, Verschieben, Bestehend-Badge, Phasenbanner | `components/plan/*` | manuell mobil |
| 5 | Tagebuch (Engine, API, Sheet, Badges, Erinnerung) | `lib/engine/tagebuch.ts`, `app/api/tagebuch`, `components/tagebuch/*` | vitest + manuell |
| 6 | Beschwerden (API, Erfassen, Liste, Verknüpfung, Warnsignale) | `app/api/beschwerden`, `components/beschwerden/*` | vitest + manuell |
| 7 | Gewicht (erfasst_am, PATCH, Chart, Ziel) | `lib/engine/gewicht.ts`, `components/plan/gewicht.tsx` | vitest + manuell |
| 8 | Übungs-Animationen (Strichfigur-Komponente, Posen je Übung, Abspielen im Detail-Sheet) | `components/uebungen/figur-animation.tsx`, Posen in `uebungen.ts` | Sichtprüfung mobil, `prefers-reduced-motion` → Standbild Start/End |
| 9 | Tagesempfehlung + Bestätigungsfluss | `lib/engine/empfehlung.ts`, `app/api/empfehlung`, `app/api/vorschlaege`, Dashboard-Karte | vitest + manuell |
| 10 | Ernährung-Karte | `lib/engine/ernaehrung.ts`, `components/plan/ernaehrung.tsx` | manuell |
| 11 | Regression: vitest, tsc, eslint, `next build`; Sync/Push/Flyover/Schlaf unverändert | – | alle grün |

## 8. Annahmen und offene Punkte

- **Sätze/Wdh/Gewichte der bestehenden Oberkörperübungen** sind nicht bekannt → werden leer gelassen („wie gewohnt“). Joël kann sie im Tagebuch pro Einheit erfassen; eine spätere Übernahme in die Vorlage ist möglich, aber nur manuell.
- **HFmax 195** bleibt (Schätzung). Alter 19 würde nach Faustformel 201 ergeben; ohne Test bleibt der konservativere Wert. Zonen sind entsprechend unsicher → Gesprächsintensität ist Primärsteuerung, HF Deckel, Pace Orientierung.
- **Gewicht**: Export zeigt 110 kg im Profil, Vorgabe sagt 106 kg → Profil wird auf 106 gesetzt (Startgewicht).
- **Beinmodul am Montag** verlängert die Einheit um ~15–20 Min. Zu lang → über „Verschieben“ auf Di oder Mi legen (Generator warnt bei Kraft an aufeinanderfolgenden Tagen).
- **Alter Plan**: bestehende `planned_workouts` ab 11.11. mit Status `geplant` werden beim ersten Generieren ersetzt (wie bisher); absolvierte bleiben.
- **Datenbank-Migration** muss von Ben ausgeführt werden (`pnpm db:push`), inkl. der noch offenen Schlaf-Migration.

## 9. Umsetzungsstand und Abweichungen vom Plan (12.11.2026)

Alle Schritte aus Abschnitt 7 sind umgesetzt. Wo die Umsetzung vom Plan oben abweicht:

- **Plan-Tab hat vier Unter-Tabs**: Woche · Gewicht · Werte · Generator. Gewicht ist ein eigener Tab (`components/plan/gewicht.tsx`) und enthält auch die Ernährung (Phase, Richtwerte, Kalorien-/Protein-Protokoll); aus „Werte“ ist das Gewicht entfernt. Eine separate `ernaehrung.tsx` gibt es nicht.
- **Kalorien und Protein** werden als `benchmarks`-Typen `kalorien` / `protein` gespeichert (ein Wert pro Tag, erneutes Speichern ersetzt).
- **Aktivitäten-Tab hat drei Unter-Tabs**: Aktivitäten · Tagebuch · Beschwerden (Hash `#tagebuch`, `#beschwerden`). Beschwerden liegen also dort und nicht unter Plan › Werte. In der Aktivitäts-Detailseite gibt es die Tagebuch-Karte mit „Beschwerde erfassen“.
- **Dashboard**: „Empfehlung heute“ und „Tagebuch offen“ stehen zuoberst. Eine Gewichts-Mini-Kachel wurde nicht gebaut.
- **API**: `/api/tagebuch/[id]` (PATCH, DELETE), `/api/beschwerden/[id]` (PATCH, DELETE), `/api/plan/[id]/alternative` (zeigt bzw. übernimmt eine Alternative). `/api/uebungen/[id]` gibt es nicht — die Bibliothek wird direkt importiert.
- **Offene Tagebücher** entstehen für absolvierte Plan-Einheiten und für Garmin-Aktivitäten der letzten 7 Tage. Deckt eine Aktivität zwei Plan-Einheiten ab (Mo: Oberkörper + Beine), bekommt jede ihr eigenes Tagebuch.
- **Beinmodul Phase 1**: Beinpresse und Leg Curl starten mit 2 Sätzen (Eingewöhnung), ab Phase 2 mit 3. Leg Extension und Wadenheben bleiben bei 2 Sätzen.
- **Rumpfübungen**: Dead Bug liegt im Dienstag-Block (Fuss), Bird Dog, Pallof Press und Seitstütz im Freitag-Block (Hüfte & Rumpf). Die Reihenfolge der Blöcke ist die Priorität — bei 10 Minuten laufen die ersten fünf Übungen, alle vier Rumpfübungen sind immer dabei (Test). Die Startwoche beginnt am Mittwoch und hat deshalb noch keinen Dienstag-Block.
- **Abgelehnte Vorschläge** werden für dieselbe Einheit nicht erneut gestellt. Wird die Woche am selben Tag neu generiert, bekommen die neu erzeugten Einheiten neue IDs — eine frühere Ablehnung gilt für sie nicht mehr.
- **Profil-Gewicht**: `startGewichtKg` ist 106. Das bereits gespeicherte Profil-Gewicht (110) wird nicht automatisch überschrieben; es lässt sich in den Einstellungen anpassen.
- **`heuteIso()`** rechnet in Schweizer Zeit (Europe/Zurich), damit „heute“ kurz nach Mitternacht stimmt.

Geprüft: `tsc`, 241 Unit-Tests (vitest), eslint, `next build`, dazu ein Durchlauf aller neuen Endpunkte und Seiten gegen eine lokale Wegwerf-Datenbank mit allen drei Migrationen (Plan generieren, Vorschlag annehmen/ablehnen, Warnzeichen, Tagebuch, Beschwerden, Gewicht) und eine Sichtprüfung im mobilen Viewport.
