# Muskelkarte und Erholung

Körper-Seite (Muskelstatus), Mini-Karte in der Aktivität und die Muskel-Werte,
die die Pläne nutzen, rechnen nach **einer** Regel. Überarbeitet im Dezember
2026 nach Fragebögen an Ben und Joël.

## Ablauf

1. **Last je Aktivität** (`lib/engine/muskel-aktivitaet.ts`, rein):
   - Krafttraining: Übungen und Sätze, wie sie in Garmin stehen (in Garmin
     Connect korrigierte Übungen zählen so, wie sie eingetragen sind) →
     manuelle Vorlage → Ganzkörper-Schätzung (nur bei echtem Krafttraining,
     nicht bei Cardio-Geräten).
   - Geplante Einheit als Ersatz nur im Bodyweight-Plan (`MUSKELN_AUS_PLAN`,
     Jere): zugeordnete Plan-Übungen, wenn Garmin keine Sätze liefert, auch
     bei „anderer Aktivität“. Ben und Joël: Planvorgaben zählen nie.
   - Ausdauer: Profil je Sportart (`ausdauerArt`: Laufen, Gehen/Wandern, Velo,
     Ski alpin, Skitour, Langlauf, Schwimmen, Rudern, Crosstrainer, Treppe).
     Unbekannte Typen (Yoga, Atemübungen …) tragen nichts bei.
2. **Sammeln** (`lib/server/muscle-service.ts`): Sätze, TRIMP (und im
   Bodyweight-Plan die zugeordneten Einheiten) laden, Last je Aktivität berechnen. Eine Quelle für
   Neuberechnung (`muscle_state`), Körper-Seite (`/api/body`, live),
   Pläne (`muskelStatusHeute()`) und Aktivitäts-Detail
   (`muskelLastenDerAktivitaet()`).
3. **Erholung** (`lib/engine/muscle.ts`): `Rest = Σ L·e^(−Δt/τ)`, τ × 1.3
   nach einer Einzellast ≥ 70. „Voll belastbar in …“ (`belastbarInStunden`)
   rechnet mit denselben Ereignissen und τ vorwärts bis ≤ 20 %.

## Sätze

- Dosis = **harte Sätze** je Muskel (Haupt 1.0, Neben 0.4), normiert auf
  `referenzSaetze` (so viele harte Sätze erschöpfen den Muskel in einer
  Einheit voll), gedeckelt bei 110.
- Intensität relativ zum schwersten Satz derselben Übung (Aufwärmsätze zählen
  kaum).
- Wiederholungen: 4–25 voll, ≤ 3 × 0.8, 26–40 × 0.85, darüber × 0.7.
- Sätze **ohne gezählte Wiederholungen** (Maschinen, Runde pro Satz) zählen,
  wenn sie mindestens 15 s dauern; sonst sind es Phantomsätze.
- Sätze ohne erkannte Übung (UNKNOWN) zählen wie ein typischer erkannter
  Satz der Einheit (Bodyweight-Plan: wie ein Satz der geplanten Einheit),
  nicht mehr als Bauch und unterer Rücken.
- Garmin-Namen vor Kategorie: Latzug mit jedem Griff (Kategorie PULL_UP) →
  Lat, Schrägbank → Brust + Schultern, Hammer-Curls → Bizeps + Unterarme,
  Beinstrecker → nur Quadrizeps.

## Rücken in fünf Regionen

| Region (`MuskelId`) | Typische Übungen |
|---|---|
| Nacken/Trapez (`nacken_trapez`) | Shrugs, Rudern (neben) |
| Mitte oberer Rücken (`ruecken_mitte`) | Rudern (Haupt), breites Rudern, Reverse Fly |
| Hintere Schulter (`hintere_schulter`) | Reverse Fly, vorgebeugtes Seitheben, Face Pulls, breites Rudern |
| Lat (`oberer_ruecken_lat`) | Latzug, Klimmzüge, Rudern (Haupt) |
| Unterer Rücken (`unterer_ruecken`) | Rückenstrecker, Kreuzheben, vorgebeugtes Rudern (neben) |

Die Karte (`components/body/body-map.tsx`) zeichnet jede Gruppe mit einem oder
mehreren Pfaden (z. B. drei Köpfe des Quadrizeps), Arme und Beine frei.

## Kalibrierung je Athlet (`koerper`)

`config/athletes/<id>.ts` → `koerper`:

- `referenzSaetze`: harte Sätze für volle Erschöpfung (`null` = Standard 10).
- `erholungTage`: Selbstangabe „nach einer harten Einheit nach X Tagen wieder
  voll belastbar“ je Muskel. Umrechnung: eine harte Einheit (100 %, τ × 1.3)
  fällt in X Tagen auf 20 % ⇒ `τ = 24·X / (1.3·ln 5)`. Fehlende Muskeln
  behalten den Standard (Waden 30 h, kleine Muskeln 36 h, grosse 48 h).

Die Werte stammen aus Selbstangaben (keine Messungen) und lassen sich jederzeit
nachjustieren. Begründung je Athlet: `docs/athleten/<ID>.md`.
