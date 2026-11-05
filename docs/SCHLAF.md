# Schlaf: Daten, Sync, Analyse und Ansichten

Garmin-Schlaftracking mit Sleep Score, Schlafphasen (Hypnogramm) und den
nächtlichen Messreihen. Nutzt ausschliesslich die bestehende Garmin-Anbindung
(Python-Bridge, `garminconnect`/`garth`, Token aus `garmin_tokens`) — keine
zweite Integration, keine neue Authentifizierung.

## Datenfluss

```
Garmin Connect ──get_sleep_data / get_hrv_data──> Python-Bridge (api/_lib/sync_logic.py)
        │  schreibt Direktwerte + kompakte Rohantwort
        ▼
  sleep_nights ──bereiteSchlafAuf() (lib/server/sleep-service.ts)──> sleep_epochen, sleep_zeitreihen
        │                         Parser: lib/engine/schlaf-parser.ts
        ▼
  ladeSchlafDetail() ──analysiereSchlaf() (lib/engine/schlaf.ts)──> /api/schlaf/[datum] ──> UI
```

Die Bridge bleibt dünn: Es gibt genau einen Parser (TypeScript, reine
Funktion, getestet mit echten anonymisierten Fixtures).

## Tabellen (Migration `drizzle/0001_schlaf.sql`, rein additiv)

| Tabelle | Inhalt |
|---|---|
| `sleep_nights` (PK `datum` = Aufwachdatum) | `schlaf_start`/`schlaf_ende` (UTC aus `sleepStart/EndTimestampGMT`), `garmin_score` (`sleepScores.overall.value`, unverändert übernommen), `schlaf_dauer_s` (`sleepTimeSeconds`, ohne Wach), `tief_s`/`leicht_s`/`rem_s`/`wach_s`, abgeleitet `anzahl_wachphasen`, `einschlafzeit_s`, `effizienz_proz`; `raw` (get_sleep_data kompakt), `hrv_baseline` (`get_hrv_data().hrvSummary`), `zuletzt_synchronisiert`, `aufbereitet_am` |
| `sleep_epochen` (PK `datum, art, start`) | `art` `phase` (Level 0 Tief, 1 Leicht, 2 REM), `wach` (Level 3) oder `bewegung` (unruhige Momente, Level 1–3); `start` (UTC), `dauer_s`. Gleiche Nachbarn zusammengefasst |
| `sleep_zeitreihen` (PK `datum, metrik`) | `metrik` `hr`, `spo2`, `atemfrequenz`, `hrv`, `stress`, `body_battery`, `bewegung`; `punkte` = `[[sekunden_seit_schlaf_start, wert], …]` als Minutenmittel, `roh_anzahl`, `roh_aufloesung_s`, `quelle` |

Anwenden: `pnpm db:push` oder den Inhalt von `drizzle/0001_schlaf.sql` im
Supabase-SQL-Editor ausführen (idempotent, `CREATE TABLE IF NOT EXISTS`).

## Sync

- **Täglich/inkrementell:** `_health_tag()` ruft `get_sleep_data` und
  `get_hrv_data` ohnehin auf und upsertet zusätzlich `sleep_nights`. Der
  Health-Sync schreibt immer mindestens die letzten 2 Tage neu
  (Start = min(lastDate, gestern)) → nachträglich eintreffende bzw.
  unvollständige Nächte werden aktualisiert. Läuft im Cron und im Sync-Button.
- **Historie (Backfill):** Sync-Typ `schlaf`, `sync_state`-Key `sleep`.
  Rückwärts von heute bis heute − 365 Tage, je Aufruf ≤ 15 Nächte bzw. 30 s
  (Vercel 60 s). Antwort mit `fortschritt {erledigt, gesamt}` → Sync-Button
  zeigt „Schlaf-Historie x/y". Ist der Backfill durch, antwortet die Bridge
  sofort, ohne Garmin-Login. Der Cron startet den Backfill nicht.
- **Keine Duplikate:** `INSERT … ON CONFLICT (datum) DO UPDATE`; die
  Aufbereitung ersetzt Epochen und Zeitreihen einer Nacht in einer
  Transaktion. `hrv_baseline` wird nie mit NULL überschrieben.
- **Rate-Limits:** 350 ms Pause zwischen Garmin-Requests; Nächte, die schon
  nach dem Aufwachtag synchronisiert wurden, gelten als final und werden im
  Backfill ohne Garmin-Aufruf übersprungen. 401/403/429 brechen den Chunk ab,
  ohne den Cursor weiterzuschieben. Einzelne fehlerhafte Nächte werden
  übersprungen und nach dem Durchlauf genau einmal wiederholt.
- **Ersatzreihen:** Fehlt eine Reihe in `get_sleep_data`, obwohl
  `dailySleepDTO` einen Mittelwert dafür meldet, wird der Tages-Endpunkt
  geholt und auf das Schlaffenster gefiltert (`raw.zusatz`, mit Quelle).
  Ohne Mess-Beleg kein Zusatzaufruf.
- **Aufbereitung:** `/api/sync` bereitet die gemeldeten Nächte sofort auf;
  `recomputeAll()` (Finalize/Cron) holt bis zu 30 offene Reste nach. Danach
  `router.refresh()` → die Dashboard-Kachel zeigt die neuen Daten.

## Datenregeln

- Fehlende Werte sind NULL, nie 0. Leere Nacht → keine Zeile.
- `null` und negative Platzhalter (`-1`, `-2`) sind Lücken; bei HF, SpO2,
  Atmung und HRV zusätzlich 0. Fehlt eine Reihe ganz, fehlt die Metrik.
- Charts überbrücken echte Lücken nicht (Segmente statt Interpolation).
- Der Garmin Sleep Score und Garmins Qualitätsstufen (`qualifierKey`) werden
  übernommen, nie berechnet. Fehlt der `qualifierKey`, wird der Score in
  Garmins dokumentierte Bereiche eingeordnet (≥ 90 Ausgezeichnet, 80–89 Gut,
  60–79 Ausreichend, < 60 Schlecht).
- Die „Regel-Bewertung" ist eine eigene, transparente Punktzahl und wird
  getrennt angezeigt — nie als Garmin-Score.
- HRV-Baseline nur aus Garmin (`balancedLow`–`balancedUpper`); fehlt sie,
  gibt es keine Einordnung.
- 7-/30-Tage-Mittel ohne die betrachtete Nacht und nur aus Nächten mit Wert.

## Analyse (lib/engine/schlaf.ts)

| Bereich | Regel |
|---|---|
| Phasen | Minuten aus den Garmin-Summen; Tief/Leicht/REM in % der Schlafzeit, Wach in % der Bettzeit. Richtwerte = Garmins persönliche Zielbereiche, sonst allgemeine Werte (Tief 16–33 %, Leicht 30–64 %, REM 21–31 %) |
| Herzfrequenz | Min/Mittel/Max mit Zeitpunkt, Nachtabfall, tiefste HF im Tiefschlaf, Ruhepuls laut Garmin |
| SpO2 | Mittel, Minimum, Minuten < 90 % / < 92 %, Abfälle (zusammenhängende Läufe) |
| Atemfrequenz | Mittel/Min/Max/Schwankung, Mittel je Schlafphase |
| HRV | Mittel/Min/Max, Einordnung zum Garmin-Bereich |
| Stress, Body Battery, Bewegung | Mittel/Max; Start/Ende/Aufladung; Bewegungsphasen + unruhige Momente |
| Auffälligkeiten | kurze Nacht, niedriger Score, Effizienz, Wachphasen, Phasen unter Richtwert, kaum Pulsabfall, SpO2 < 90 %, HRV ausserhalb Bereich, ≥ 15 % ungünstige Abweichung vom 30-Tage-Mittel, Atemfrequenz ≥ 10 % abweichend (je ≥ 5 Vergleichsnächte) |
| Empfehlungen (max. 3) | 3 Nächte < 7 h; HRV unter Bereich; Tiefschlaf < 75 % des 30-Tage-Mittels; Dauer ≥ 15 % unter Mittel; Score ≥ 10 Punkte unter Mittel. Ohne Messwerte keine Empfehlung |
| Warnhinweis | SpO2 mehrfach/≥ 5 Min unter 90 %, oder Atemfrequenz die ganze Nacht deutlich erhöht. Immer mit „kein medizinischer Befund" |

## Ansichten

- **Dashboard-Kachel** (`components/dashboard/schlaf-kachel.tsx`): Score-Ring
  mit Garmin-Qualitätsstufe, Dauer, Bettzeit, Effizienz, Mini-Hypnogramm,
  Phasen-Balken, Vergleich zum 7-Tage-Mittel, 14-Nächte-Trend, Fazit. Klick
  → Detailansicht. Eigene Suspense-Grenze.
- **Detailansicht** `/schlaf/<Aufwachdatum>` (`/schlaf` → letzte Nacht):
  Navigation vorher/nachher + Datumsauswahl · Kopf mit grossem Score-Ring ·
  Garmin-Teilbewertungen · Hypnogramm · Phasenverteilung mit Richtwerten ·
  Herzfrequenz · SpO2 (Linien 92/90 %) · Atemfrequenz (+ je Phase) · HRV (Band)
  · Stress · Body Battery · Bewegung · Vergleich 7/30 Tage · Verlauf 30 Nächte
  (Metrik-Umschalter, Klick öffnet Nacht) · Analyse · Datenqualität.
  Alle Zeit-Charts teilen ein Minutenraster und `syncId="schlaf"`; Tooltips
  zeigen Uhrzeit, Schlafphase und exakten Wert.

## Datenschutz

Keine Schlafwerte in Logs oder Fehlermeldungen (nur Datumsstrings). Garmin-
Zugriff nur serverseitig über die Bridge (`x-internal-key`); im Browser
liegen keine Tokens. `/api/schlaf/*` verlangt eine gültige Session.

## Tests

- `lib/engine/__tests__/schlaf-parser.test.ts`, `schlaf-raster.test.ts`,
  `schlaf.test.ts` (Vitest, echte anonymisierte Fixtures unter
  `tests/fixtures/garmin/`)
- `tests/python/test_schlaf_sync.py` (`python3 tests/python/test_schlaf_sync.py`,
  ohne DB/Garmin: Upsert, Duplikate, Aktualisierung, Backfill, Rate-Limit)
