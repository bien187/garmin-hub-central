# Getroffene Annahmen

Dokumentationspflichtige Annahmen und bewusst kurz gehaltene Zeitfenster.

## Jere-Edition (07.11.2026)

- **EP:** Do 14.01.2027 / Fr 15.01.2027; Disziplinen und Notentabelle der
  Grenadier-EP (AZ SK) unverändert übernommen und gegen das offizielle PDF geprüft.
- **Ausrüstung:** Standard keine. Klimmzugstange, Erhöhung und Marschgewicht
  werden nur nach Bestätigung in den Einstellungen eingeplant.
- **Ausgangswerte:** „über 15 Klimmzüge“ und „30–40 Liegestütze“ sind
  Selbstangaben (normale Form). Sie dienen nur als Startumfang; EP-Form-
  Arbeitswert ohne Benchmark = 70 % der unteren Grenze (21).
- **Phasenanker:** `PLAN_START` = Mo 09.11.2026, Niveau „sehr fit“.
- **Wochenumfang:** 6/6/5 Einheiten (Phase 1/2/3), Entlastung 4; jede 25–45 Min.
- **Benchmark-Test:** fällig, wenn ein Bodenwert fehlt oder > 21 Tage alt ist.
- **Rumpf-Zielzeiten:** linear von der letzten Messung (Start 60 s/80 s) Richtung
  120 s/150 s (Note 5.0).
- **Steigerungs-Richtwerte (Analyse):** Liegestütze +0.5–1 Wdh./Woche, Rumpf
  +3–6 s/Woche, 5 km 0.3–0.8 %/Woche — Heuristik, keine Prognose.
- **Garmin-Rohfelder:** `recoveryTime` (Minuten) und
  `trainingStatusFeedbackPhrase` ohne Fixture — defensiv gelesen.
- **Regeneration nach der EP:** 2 Tage (16./17.01.), danach kein Plan (RS).

## Getroffene Annahmen (dokumentationspflichtig laut Auftrag)

- **EP-Datum:** fix Mi 18.11.2026 (Tag 1) und Do 19.11.2026 (Tag 2) in
  `lib/ep/konstanten.ts`, nicht mehr editierbar — Details unter
  „EP-Termin und Taper-Plan".
- **Notentabellen:** exakt nach der offiziellen „Notentabelle Eignungsprüfung
  EP_AZ SK" als Stufen ohne Interpolation (`lib/ep/disziplinen.ts`). Bestanden
  ist die EP bei einem Schnitt von mindestens 3.60 („genügend"). Eine 1.0 gilt
  laut Tabelle nicht als Ausschluss und wird nur als Warnung angezeigt.
  Bruchteile: Zeiten zählen bis einschliesslich der Grenze (30:00.4 ist schon
  über 30:00), Haltezeiten und Wiederholungen ab der Grenze (69.9 s = 69 s).
- **EP-Notenanzeige ohne Prognose:** Das Dashboard zeigt seit dem 5.11.2026 nur
  den zuletzt erfassten Wert je Disziplin (`aktuellerEpStand` in
  `lib/ep/prognose.ts`): kein Trend, kein Lauf-Modell, keine Altersgrenze. Die
  frühere Trend-Prognose (`berechneEpPrognose`, gedämpft auf ±20 %, mit
  Lauf-Modell für den Marsch) bleibt im Code, wird aber nicht mehr angezeigt.
- **Health-Backfill:** 365 Tage (in `api/_lib/sync_logic.py` änderbar).
- **Course-Push:** Das JSON-Schema von `POST /course-service/course` ist
  inoffiziell; sollte Garmin es ändern, dient der GPX-Export als Fallback
  (manueller Import in Garmin Connect Web).
- **Kraft-Workout-Push:** Das Workout-Format bildet keine vollständige
  Satzstruktur für alle Übungen ab — Übungen landen als beschriftete
  Schritte auf der Uhr; Rumpf-Einheiten nutzen zusätzlich das In-App-
  Metronom.
- **Muskelmodell:** Heuristik (im UI gekennzeichnet); Lastläufe werden über
  den Aktivitätsnamen erkannt („Lastlauf", „Ruck", „Weste" bzw. „… kg").
- **Wochenindex** für den Entlastungsrhythmus zählt ab Mo, 13.07.2026.
- **Flyover-Kamera:** MapLibre besitzt keine FreeCamera-API (Mapbox-only);
  der Verfolger-Effekt ist mit `jumpTo` + geglättetem Bearing entlang eines
  `bezier-spline`-Kamerapfads umgesetzt.

## Verlaufs-Graphen seit Trainingsstart

- **Trainingsstart** = erster Tag in `computed_daily` (die Tagesserie in
  `compute.ts` beginnt am Tag der ersten Aktivität), aber nie vor
  `min(start_zeit)` der nicht gelöschten `activities`
  (`trainingsstartAus` in `lib/engine/fortschritt.ts`): `computed_daily` wird
  nur per Upsert geschrieben, nach dem Löschen der ersten Einheit blieben
  davor veraltete Zeilen stehen und würden sonst dauerhaft angezeigt. Er wird
  bei jedem Aufruf aus den Daten bestimmt, nicht gespeichert (echte DB:
  27.06.2026). Dashboard und Insights nutzen dieselbe Regel.
- **Dashboard** (`lib/server/dashboard-service.ts`) liefert Fitness
  (CTL/ATL/TSB) und die Wochen der Pace-bei-Puls-Kurve vom Trainingsstart bis
  heute. Bei ~130–400 Tagen ist die Payload unkritisch und wird nicht
  ausgedünnt.
- **Zeitraum-Umschalter** (`lib/engine/zeitachse.ts`, rein und getestet):
  filtert clientseitig auf den gelieferten Punkten, ohne weitere Requests;
  Bezug ist das letzte Datum der Reihe (= heute). Angeboten werden nur
  Zeiträume, die sich von „Alles" unterscheiden — beginnt das Training erst
  nach der 6-Monats-Grenze, entfällt „6 Mon." (aktuell: „90 Tage · Alles");
  bleibt nur „Alles", verschwindet der Umschalter. Reihenfolge nach Länge
  (90 Tage · 6 Mon. · Alles). Die Auswahl wird nicht gespeichert.
  Kartentitel und Datumsspanne im Untertitel folgen dem gewählten Zeitraum
  („Fitness · seit Trainingsstart" bzw. „· letzte 90 Tage"); der Zustand
  liegt dazu in `ZeitraumBereich` um die ganze Karte.
- **Achse:** Spannweite > 120 Tage → ein Tick je Monat (deutsche Kürzel
  Jan … Dez, bei Jahreswechsel „Jan 27"), gesetzt auf den ersten Datenpunkt
  eines Monats, sofern er in dessen ersten sieben Tagen liegt (ein
  angebrochener Startmonat bekommt kein Etikett direkt neben dem nächsten).
  Sonst Tagesticks wie bisher.
- **Lücken** bleiben leer: Wochen ohne passende Messung sind `null`, die
  Linie wird nicht verbunden (`connectNulls={false}`), nichts interpoliert.
  CTL/ATL/TSB hat keine Lücken — Ruhetage haben TRIMP 0 und sind echter
  Abbau, keine fehlenden Daten.
- **Insights** (`app/api/insights/route.ts`): Tagesreihe ab Trainingsstart
  statt 90 Tage. Ältere `daily_health`-Tage bleiben aussen vor, weil jedes
  Korrelationspaar eine Trainingsmetrik braucht. Der EF-Trend-Tipp
  vergleicht damit das erste und letzte Drittel seit Trainingsstart.
  Schwellen unverändert (|r| ≥ 0.3, n ≥ 15). Waden-Erschöpfung stammt aus
  `muscle_state`, das je Recompute die letzten 60 Tage materialisiert
  (ältere Zeilen bleiben per Upsert erhalten).
- **Bewusst bei kurzen Fenstern geblieben**, weil sie aktuelle Zustände
  statt Verläufe zeigen:
  - EP-Noten: zeigen den zuletzt erfassten Wert, unabhängig vom Alter
    (siehe „EP-Notenanzeige ohne Prognose").
  - ACWR 7:28 und Wochenvergleich (diese Woche vs. Vorwoche).
  - Körper-Tab (`app/api/body/route.ts`): Muskel-Sparklines 14 Tage
    (Erschöpfung klingt mit τ = 30–48 h ab, ältere Werte sind 0) und
    HRV-Trend 7 Tage.
  - Aktivitätsliste: Filter Gesamt / 30 T / 90 T war schon „Gesamt" als
    Standard.
  - Rechenfenster in `compute.ts` (Pace bei Referenzpuls 120 Tage per
    `COALESCE`-Upsert, Lauf-Modell 42 Tage, Workout-Matching 21 Tage):
    betreffen die Berechnung, nicht die Anzeige; die Pace-Werte älterer Tage
    bleiben gespeichert. Ändert sich der Referenzpuls, werden alle
    gespeicherten Pace-Werte verworfen und die letzten 400 Tage neu
    gerechnet — bei einer längeren Historie bleiben die Wochen davor leer,
    statt still Werte mit dem alten Referenzpuls zu zeigen.
