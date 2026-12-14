> **Zentrales Repository:** Die Jere-Edition lebt jetzt auf `athlete/jere` in
> `bien187/garmin-hub-central`. Alle Abweichungen unten sind über
> [`config/athletes/jere.ts`](../../config/athletes/jere.ts) geschaltet:
> Generator `ep-bodyweight`, `trainingstage.flexibel`, `maxEinheitMin: 45`,
> `features.{rennrad, radAnalyse, leistungsanalyse, ausruestungEinstellungen,
> wocheNachSyncNeuBewerten}`, `design.easterEgg`, `features.demo: false`.
> Begründung je Feature: Jeres Vorgaben (nur Körpergewicht, keine festen Tage,
> ≤ 45 Min, Rennrad an seinen üblichen Tagen). Jeres Original-Tests laufen als
> `*.jere.test.ts`. Pfadangaben unten beziehen sich auf den Stand vor der
> Zusammenführung (z. B. `lib/engine/plan.ts` → heute
> `lib/engine/generatoren/ep-bodyweight.ts`, `lib/jere.ts` → `design.easterEgg`).

> **Stand 30.11.2026 — neues Design und Rennrad-Ausrichtung:** Jere nutzt das
> Design „Understated Performance" aus Bens App (Dashboard als
> Gesundheitsübersicht, Aerobic Performance, neue Schlaf-Seite, Diagramme,
> Sync-Fixes) — **ohne** Bens Waage (`features.gewicht: false`). Seine
> Trainingslogik bleibt unverändert, dazu kommt die Rennrad-Ausrichtung aus
> `garmin-hub-jere` 4e6c6fc: geführter Plan mit Rennrad-Schwerpunkt in
> Block-Wochen als Standard (`profil.planModus = "rad"`, EP-Ausrichtung in den
> Einstellungen wählbar), Rad-Generator im „Freien Workout", Seite „Daten"
> (`features.datenSeite`: Umfang, Summen, Bestwerte, VO2max, Gesundheitstrends),
> Rad-Auswertung in der Aktivität (`features.radAnalyse`).
> Code: `lib/engine/generatoren/{ep-bodyweight,rad-plan}.ts`,
> `lib/server/zielplan-service.ts`, `components/plan/zielplan-*.tsx`,
> `components/daten/`, Routen `/api/zielplan*`, `/api/daten`.

# Garmin Hub – Jere-Edition: Abschlussdokumentation

Stand: 7. November 2026. Basis: `bien187/garmin-hub` (Commit `8365f95`). Das
Original wurde nicht verändert: Der Klon hat das Original nur als `upstream`
(Push gesperrt), die Jere-Edition lebt in einem eigenen Repository.

**Ziel:** Jere auf die Eignungsprüfung (EP) am **Do 14. und Fr 15. Januar 2027**
vorbereiten. Er trainiert nur mit Körpergewicht, ohne feste Trainingstage und
höchstens 45 Minuten pro Einheit.

---

## 1. Änderungen im Überblick

| Bereich | Original | Jere-Edition |
| --- | --- | --- |
| EP-Termin | 18./19.11.2026, Taper-Daten fest im Code | 14./15.01.2027, alle Taper-Stichtage **relativ zum EP-Datum** (`lib/ep/konstanten.ts`) |
| Phasen | feste Kalendergrenzen | aus verbleibendem Zeitraum und Niveau abgeleitet (`phasenGrenzen`): Grundlage bis 22.11., Aufbau 23.11.–13.12. (letzte Woche Entlastung), Spezifisch 14.–31.12., Taper 01.–15.01. |
| Wochenplan | festes Skelett: Gym Mo/Do/So, Schlüsseleinheit Sa | **priorisierter Einheiten-Pool**, flexibel auf freie Tage verteilt |
| Krafttraining | Gym, Klimmzugstange, Gewichtsweste | **nur Boden und Körpergewicht** (`lib/engine/bodyweight.ts`), Geräte nur nach Bestätigung |
| Dauer | nicht begrenzt (Lauf bis 110 Min) | jede Einheit **≤ 45 Min**, aus Sätzen, Wiederholungen, Pausen, Wechseln, Warm-up und Cool-down berechnet (`lib/engine/dauer.ts`) |
| Verfügbarkeit | Tag sperren ja/nein, Gymtage fix | **Zeitfenster pro Tag** (–/30/45/60 Min), keine festen Tage |
| Neubewertung | nach dem Sync nur Abschwächen von Läufen | nach jedem Sync (Knopf und Cron) wird der **Rest der Woche neu verteilt** (`bewerteWocheNeu`) |
| Verpasstes | – | wird nicht nachgeholt; eine wichtigere Einheit ersetzt höchstens eine lockere, nie zusätzlich |
| Lastlauf | Progression +2 kg/Woche mit Rucksack | nur mit bestätigtem Marschgewicht; sonst Läufe ohne Last plus transparenter Hinweis auf die Lücke |
| Probe-EP | eine Einheit mit allen 5 Disziplinen | auf **zwei Tage** aufgeteilt (Kraftteil und 5 km), weil sie zusammen länger als 45 Min dauert |
| Analyse | – | **Leistungsanalyse** aus Garmin-Daten und Benchmarks (Plan → Benchmarks) |
| Dashboard | – | Easter Egg „Jere du Sigma“ neben dem Titel |
| Demo `/demo` | öffentlich | standardmässig **aus** (`DEMO_AKTIV=1` schaltet sie ein) |

## 2. Geänderte und neue Dateien

**Neu**

- `lib/engine/bodyweight.ts`: Übungsbibliothek (Gerätebedarf und Muskelgruppen der Body-Map je Übung), Einheiten-Bausteine (Liegestütze, Rumpf, Beine, Rücken/Schultern, Benchmark-Test, Probe-EP Teil 1), `lastenAusBodyweight` für die Body-Map
- `lib/engine/dauer.ts`: realistische Dauer und Kürzung auf eine Höchstdauer (`MAX_EINHEIT_MIN = 45`)
- `lib/engine/leistungsanalyse.ts` mit `lib/server/analyse-service.ts` und `app/api/analyse/route.ts`
- `lib/engine/readiness.ts`: die Bereitschafts-Ampel, aus der Dashboard-Kachel ausgelagert (gleiche Logik für Plan und Dashboard)
- `components/plan/leistungsanalyse.tsx`, `components/settings/ausruestung-form.tsx`
- `lib/jere.ts` (Easter Egg), `.env.example`, `docs/JERE-EDITION.md`, `docs/DEPLOYMENT.md`
- Tests: `lib/engine/__tests__/jere-plan.test.ts`, `lib/engine/__tests__/leistungsanalyse.test.ts`, `lib/__tests__/easter-egg.test.ts`

**Geändert (Auswahl)**

- `lib/ep/konstanten.ts`, `lib/ep/phasen.ts`, `lib/engine/taper.ts`: Termin, abgeleitete Phasen, relative Taper-Stichtage, Bodyweight-Taper
- `lib/engine/plan.ts`: neuer Generator (Pool, Tagesauswahl, Verpasstes, Readiness, Muskel-Gates, 45-Min-Grenze); Taper-Logik übernommen
- `lib/engine/verfuegbarkeit.ts`: Zeitfenster, keine Gymtage
- `lib/server/plan-service.ts`: Eingaben aus der DB (Zeitfenster, Erledigtes/Verpasstes, ungeplante Aktivitäten, Ampel, Ausrüstung, Marsch-Schätzung), `bewerteWocheNeu`
- `lib/server/compute.ts`: Zuordnung geplanter Einheiten vor dem Muskelmodell; zugeordnete Bodyweight-Einheiten speisen die Body-Map; `hiit` zählt als Kraft
- `lib/profil-typen.ts`, `lib/profile.ts`, `app/api/settings/route.ts`: Ausrüstung, Ausgangswerte (Selbstangaben), Niveau, neutrale Platzhalter statt Bens Werte
- `components/plan/week-view.tsx`: Zeitfenster, Dauer je Einheit, Übungsliste mit Sätzen, Wiederholungen und Pausen
- `components/plan/workout-generator.tsx`, `app/api/plan/adhoc/route.ts`: Bodyweight-Modus, Läufe auf 45 Min begrenzt
- `components/dashboard/countdown-hero.tsx`, `dashboard-ansicht.tsx`, `app/page.tsx`: Easter Egg
- `lib/ep/disziplinen.ts`: Jeres Ziele (Note „sehr gut“ bis 5.0); die offiziellen Stufen sind unverändert und gegen das PDF geprüft
- `api/_lib/sync_logic.py`: speichert die Rohantworten von Training Readiness und Trainingsstatus (`daily_health.raw`, ohne Migration)
- `middleware.ts`, `app/demo/layout.tsx`, `lib/demo/pfade.ts`: Demo nur mit `DEMO_AKTIV=1`
- `lib/server/plan-sync.ts`: Bodyweight-Einheiten gehen standardmässig an Garmin
- `lib/auth.ts`, `lib/engine/correlations.ts`, Push-Texte: Bezüge auf Ben und seine Uhr entfernt

## 3. Neue Features

### Bodyweight-Training ohne Geräte

- Alle Übungen brauchen nur Boden und Körpergewicht. Ausnahmen sind Klimmzüge und Negativ-Klimmzüge (Stange) sowie Bulgarian Split Squats (Erhöhung); sie erscheinen nur, wenn die Ausrüstung in **Einstellungen → Ausrüstung & Ausgangslage** bestätigt ist.
- **Liegestütze:** Progression in drei Stufen (Technik/Kraftausdauer → Dichte/Tempo → prüfungsnahes 60-s-Format). Kein Maximaltest im normalen Training.
- **Rumpf:** Die EP-Disziplinen sind dynamisch im Sekundentakt (Sporttest KSK: Hüfte heben/senken bzw. Oberkörper senken/heben). Die Bodenvarianten trainieren genau diesen Rhythmus mit dem 60-bpm-Metronom. Die Zielzeiten steigen wöchentlich Richtung 120 s bzw. 150 s.
- **Klimmzüge ohne Stange:** Rücken/Schultern-Einheiten (Superman-Zug, Y-T-W, Reverse Snow Angels, Scapula-Push-ups) erhalten Kraft und Stabilität. Die Zugbewegung ersetzen sie nicht; der Plan nennt diese Lücke jede Woche ausdrücklich. Eine Stange ist als Option genannt, wird aber nie vorausgesetzt.
- **Benchmark-Test:** Liegestütze 60 s, Rumpf seitlich (eine Seite, wie in der EP) und Rumpf dorsal. Er wird eingeplant, wenn ein Wert fehlt oder älter als 21 Tage ist.

### Flexible, adaptive Wochenplanung

- Pool je Phase: Phase 1 und 2 mit 6, Phase 3 mit 5, Entlastungswoche mit 4 Einheiten. TSB < −20 oder ACWR > 1.3 kosten je eine Einheit.
- Prioritäten aus den EP-Noten der letzten Messungen; fehlende Werte gelten als mittlerer Bedarf.
- Tagesauswahl: nur Tage ab heute mit mindestens 25 Min Zeit, höchstens eine Einheit pro Tag, harte Einheiten mindestens 48 h auseinander, kein gleicher Kraftfokus an Folgetagen, höchstens 3 Trainingstage am Stück, Muskelermüdung ≥ 60 % sperrt die nächsten 24 h für diese Muskeln.
- Readiness-Ampel heute (Training Readiness, Body Battery, HRV, Schlaf): rot heisst heute keine Einheit, gelb heisst heute nichts Hartes.
- Nach jedem Sync wird die Restwoche neu verteilt. Übertragene, erledigte und vergangene Einträge bleiben unangetastet.

### Rennrad an Jeres üblichen Tagen

- `lib/engine/rennrad.ts` wertet die Garmin-Fahrten (`road_biking`, `cycling`, `gravel_cycling`) der letzten 12 Wochen aus (bei zu wenig Daten 26 Wochen). Ein Wochentag gilt als Rad-Tag, wenn dort mindestens 2 Fahrten liegen und mindestens 25 % der Wochen mit Fahrten eine Fahrt an diesem Tag hatten. Die Dauer ist der Schnitt dieses Wochentags, auf 5 Min gerundet. Ohne genug Fahrten gibt es kein Muster.
- Der Plan setzt an diesen Tagen „Rennrad X Min“ (Z2 nach Garmins Rad-Zonen, als Radworkout an die Uhr sendbar). Jede Fahrt, auch eine schon gefahrene der Woche, **ersetzt eine lockere Laufeinheit**; es entstehen nie mehr Einheiten als ohne Rad. Pro Tag gibt es nur die Fahrt; die Rad-Tage zählen für „max. 3 Tage am Stück“.
- Ein Zeitfenster „–“ heisst keine Fahrt, ein kürzeres Zeitfenster kürzt sie. Bei roter Ampel heute und im Taper wird keine Fahrt eingeplant.
- Ausnahme: Rennrad ist **nicht** an die 45-Min-Grenze gebunden, weil es Jeres übliche Dauer übernehmen soll (Wunsch vom 08.11.2026). Der Plan nennt das im Hinweis.
- Schalter „Rennradfahren einplanen“ unter Plan → Deine Trainingstage (Standard an, `app_settings.plan_rennrad`), mit den erkannten Tagen und Dauern. Erledigte Fahrten werden automatisch abgehakt (Datum + Rad-Aktivität, ohne Dauertoleranz).

### Radspezifische Auswertung vergangener Fahrten

- `lib/engine/rad-analyse.ts`: Für Radfahrten zeigt die Detailseite statt Pace/GAP/km-Splits: Ø km/h gesamt und in Bewegung, Max-km/h (Median über 5 Punkte gegen GPS-Sprünge, danach mind. 10 s gemittelt), Bewegungszeit und Pausen, Hm/km, erkannte **Anstiege** (ab 500 m, 30 Hm, 3 %; mit Länge, Hm, Ø %, Zeit, VAM) und **5-km-Abschnitte** (km/h, Hm, Ø Puls). Liste und Verlaufsgraph zeigen km/h.
- Leistung (Ø/NP/Max Watt), Trittfrequenz (Ø/Max rpm), TSS und IF stammen aus der Garmin-Zusammenfassung (`avgPower`, `normPower`, `maxPower`, `averageBikingCadenceInRevPerMinute`, `maxBikingCadenceInRevPerMinute`, `trainingStressScore`, `intensityFactor`). Diese Feldnamen sind **ohne Fixture unbestätigt**; die App liest nur plausible Zahlen und blendet sonst aus („kein Leistungsmesser“).

### Leistungsanalyse (Plan → Benchmarks)

Sie beantwortet die acht Fragen des Auftrags: Ausdauer (Laufmodell, VO2max,
Umfang), Belastungsverträglichkeit (CTL, Trend, ACWR), Erholung (HRV,
Ruhepuls, Schlaf, Body Battery, Stress, Readiness, Trainingsstatus,
Erholungszeit), Ausdauer- und Kraftschwächen, Rumpfstabilität, Bedarf je
Disziplin und realistische Steigerung bis zur EP. Fehlt etwas, steht „nicht
verfügbar“. Die Steigerungs-Richtwerte sind als Heuristik gekennzeichnet und
fliessen nicht in die EP-Noten ein.

### Weitere

- Generator „Heute frei Schnauze“ mit Bodyweight-Modus (Fokus, Dauer, Anstrengung); Lauf-Wünsche über 45 Min werden gekürzt.
- Dauer jeder Einheit in der Wochenansicht, aufklappbare Übungsliste.
- Body-Map: Krafteinheiten ohne Übungsdetails von Garmin werden über die zugeordnete Plan-Einheit den richtigen Muskeln zugerechnet.
- Easter Egg „Jere du Sigma“: klein, neben „Eignungsprüfung Grenadier“, nur auf `/`.

## 4. Erhaltene Originalfeatures

Alle Seiten, Komponenten und APIs des Originals sind vorhanden: Dashboard
(Countdown, Phase, Ampel, EP-Noten, Schlaf, CTL/ATL/TSB, Pace bei Puls,
Muskelstatus, Wochenvergleich, Summen, Insights, Konsistenz), Aktivitäten
(Liste, Filter, Minikarten, Detail, 3D-Flyover, Höhenprofil, Splits, Zonen,
GAP, Effizienz, Entkopplung, Kraftanalyse, Ausblenden, Resync), Karte
(Routen-Builder, Undo/Redo, Rückweg, Rundkurs, Heatmap, GPX, Course-Push,
Kartentypen), Plan (Sammel-Senden mit Vorschau und Duplikatschutz, Von der
Uhr entfernen, Anpassungsprotokoll), EP (Notentabellen, Benchmarks CRUD,
Probe-EP mit Metronom, Taper, Checkliste), Körper (16 Muskelgruppen,
Prognosen, Verlauf, TSB, ACWR, HRV-Trend), Schlaf (alle Ansichten), Garmin
(inkrementeller Sync, Fortschritt, Cron, MFA, verschlüsselte Token, Zonen,
Workout- und Course-Push), PWA, Offline-Fallback, Passwort-Login, Dark-first.

Design: Es gibt keine neuen Farben, Schriften oder Komponentenarten. Die neuen
Bedienelemente (Zeitfenster, Ausrüstung, Analyse) verwenden die vorhandenen
Karten, Segment-Buttons, Ampelfarben und Typografie.

Die öffentliche Demo ist vorhanden, aber standardmässig aus (siehe Abschnitt 6).

## 5. Tests

| Prüfung | Ergebnis (07.11.2026) |
| --- | --- |
| Vitest | **387 Tests, 33 Dateien, alle grün** (Original: 340). Datumsgebundene Original-Tests wurden auf den neuen Termin übertragen, keiner wurde deaktiviert. |
| Typecheck `tsc --noEmit` | ohne Fehler |
| ESLint | 0 Fehler, 4 Warnungen (alle aus unveränderten Original-Dateien) |
| `pnpm build` | erfolgreich |
| Bridge offline (`scripts/garmin/test_schlaf_sync.py`, Python 3.14) | alle Schlaf-Sync-Tests ok |
| Migrationen | `0000`–`0002` laufen auf leerem Postgres 16 durch (16 Tabellen) |
| Ende-zu-Ende (Playwright, Produktions-Build, leere DB, 390 px und Desktop) | Login, Easter Egg sichtbar nur auf `/`, Countdown 14.01.2027, Plan generieren, Zeitfenster setzen, Übungsliste, Leistungsanalyse, Bodyweight-Generator, Einstellungen, Aktivitäten/Karte/Körper laden; kein horizontales Scrollen, keine JS-Fehler; `/demo` 404, API ohne Session 401 |

Abgedeckt durch die neuen Tests: EP-Countdown und Phasen, Taper und EP-Tage,
keine Geräteabhängigkeit in allen Wochen und Szenarien, höchstens 45 Min und
korrekte Dauer, flexible Tage und Zeitfenster, 48-h-Abstand (Gegenprobe mit
absichtlich entfernter Regel schlägt fehl), Readiness rot/gelb, Muskel-Gates,
Erledigtes, Verpasstes ohne Zusatztraining, ungeplante Einheiten,
Benchmark-Fälligkeit, Prioritäten, Body-Map-Last, Leistungsanalyse ohne und
mit Daten, Easter Egg, Demo aus/an in der Middleware.

## 6. Offene Punkte und bekannte Grenzen

- **Garmin live nicht getestet.** Sync, MFA, Workout- und Course-Push brauchen Jeres Konto und das Deployment; lokal liefen nur die Offline-Tests der Bridge.
- **Trainingsstatus und Erholungszeit:** Die Feldnamen (`trainingStatusFeedbackPhrase`, `recoveryTime` in Minuten) sind **nicht** durch Fixtures bestätigt. Die Analyse liest sie defensiv und zeigt sonst „nicht verfügbar“. Nach dem ersten echten Sync eine Fixture mit `scripts/garmin/` erzeugen und prüfen.
- **Demo-Snapshot:** `public/demo/daten/` ist Bens fiktiver Original-Stand (EP 18.11.2026, Gym-Plan). Darum ist die Demo standardmässig aus. Für eine Jere-Demo müsste `scripts/demo/aufnahme.aufnahme.ts` auf den neuen Zeitraum umgestellt werden.
- **Dorsale Rumpfkette:** Geprüft wird über einem Schwedenkasten mit 40° Neigung. Die Bodenvariante ist ein Näherungswert, das steht in der Übung.
- **Klimmzüge und Marsch unter Last** sind ohne Stange bzw. Gewicht nicht spezifisch trainierbar. Der Plan benennt beides als Trainingslücke.
- **Header-Text** „Eignungsprüfung Grenadier“ ist vom Original übernommen (Disziplinen und Notentabelle stammen aus der Grenadier-EP des KSK). Falls Jere eine andere EP absolviert, sind Titel, Disziplinen und Notentabelle zu prüfen.
- **Profil-Platzhalter:** Gewicht 75 kg und HFmax 195 sind neutrale Platzhalter, bis Jere sie speichert (die Einstellungen weisen darauf hin). Ruhepuls und Laufzonen übernimmt der erste Sync.
- **Domain:** Noch nicht festgelegt; siehe `docs/DEPLOYMENT.md`.

## 7.–10. Umgebungsvariablen, Deployment, Garmin-Verbindung, Domain

Siehe [DEPLOYMENT.md](DEPLOYMENT.md).

## Muskelkarte (`koerper`: Standard)

Jere hat keinen Fragebogen ausgefüllt: `referenzSaetze: null` und
`erholungTage: {}` behalten die Standardwerte. Die Karte zeigt den Rücken wie
bei allen in fünf Regionen ([MUSKELKARTE.md](../MUSKELKARTE.md)); die
Bodyweight-Zuordnung (`BW_UEBUNGEN`) ist unverändert.

## Garmin Wrapped (`features.wrapped`: an)

Der Jahresrückblick ist für alle drei Athleten eingeschaltet: Er arbeitet nur
mit den eigenen Garmin-Daten dieser Instanz, braucht keine eigene Seite und
keine Konfiguration je Athlet. Der Vergleich mit den anderen beiden ist
freiwillig — Jere gibt die Jahreswerte im Player selbst frei (keine
Gesundheitsdaten), und er funktioniert nur, wenn die Partner-Instanzen per
Umgebungsvariable verbunden sind. Details: [WRAPPED.md](../WRAPPED.md).

## Quellen der EP-Anforderungen

- „Notentabelle Eignungsprüfung EP_AZ SK“ (vtg.admin.ch, Stand 28.02.2025). Am 07.11.2026 Wert für Wert mit `lib/ep/disziplinen.ts` verglichen: identisch. Bestanden bei einem Schnitt ≥ genügend (3.60).
- „Sporttest an der Eignungsprüfung für Grenadiere“ (Kommando Spezialkräfte, vtg.admin.ch). Ausführung: Liegestütze 60 s aus der Bauchlage mit Handwechsel; Rumpf seitlich bzw. dorsal im Sekundentakt bis max. 120 s bzw. 150 s; Klimmzüge im Ristgriff ohne Zeitlimite; 5 km mit 20-kg-Rucksack, Ordonnanzstiefeln und Tarnanzug, hauptsächlich auf Strassen.
