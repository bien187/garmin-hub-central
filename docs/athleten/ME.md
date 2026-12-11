# Athlet `me` — Ben

Konfiguration: [`config/athletes/me.ts`](../../config/athletes/me.ts) ·
Branch `athlete/me` · Vercel `garmin-hub` · Original: `bien187/garmin-hub`
(Produkt-README: [ME-ORIGINAL-README.md](ME-ORIGINAL-README.md)).

## Grundsatz

Bens App ist das Original. Die gemeinsame Codebasis übernimmt sie **1:1**
(Stand `a61d60a`, 30.11.2026): Design „Understated Performance",
Trainingslogik, Aerobic Performance, Schlaf, Garmin-Waage. Was Joël und Jere
zusätzlich brauchen, liegt in eigenen Dateien oder hinter Weichen, die für
Ben nie greifen (`ZIELPLAN`, `RS_PLAN`, `feature()`).

Nachweis: `scripts/athlet/vergleiche-seiten.mjs` vergleicht alle Demo-Seiten
(mobil und Desktop) des Original-Builds mit dem Build `ATHLETE_ID=me` —
Pixel, sichtbarer Text und DOM-Struktur. Einzige Abweichung ist das bekannte
Rauschen der animierten Karte (≈ 100 Pixel, auch Original gegen Original).

## Ziel und Trainingslogik

- Ziel **Personal Fitness & Running Performance** ohne Zieltermin
  (`ziel.art = "fitness"`), keine EP, kein Taper, kein EP-Modul.
- Generator **`fitness-block`**: fester Wochenrhythmus Mo Gym · Di Intervalle (norwegisches 4×4, Entlastungswoche 3×4; pro 4-Wochen-Block genau eine Abwechslung, reihum Hügel → Tempo → Spitzen, `intervallForm()` in `block.ts`) ·
  Mi Zone 2 · Do Gym · Fr Ruhe · Sa/So frei in 4-Wochen-Blöcken
  (`lib/engine/plan.ts`, `block.ts`), Anpassung nach jedem Sync
  (`plan-anpassung.ts`), Läufe auf Di/Mi verteilbar
  (`verfuegbarkeit.ts`), Wochenplanung `lib/server/fitness-plan-service.ts`.
- Gym-Tage fix Mo/Do (`training.trainingstage.feste`).

## Nur bei Ben aktiv — und warum

| Merkmal | Grund |
|---|---|
| Smart Weight Tracking mit Garmin-Waage (`features.gewicht`) | nur Ben besitzt die Waage (Index S2); Sync-Typ `gewicht`, Messprotokoll, Körperzusammensetzung ([GEWICHT.md](../GEWICHT.md)) |
| Öffentliche Demo `/demo` (`features.demo`) | Portfolio-Demo mit fiktiven Daten; bei Jere/Joël privat |
| Texte mit „FR 265" (`design.uhr`) | Bens Uhr |
| Hinweis „Krampf-Historie ab ~1000 Hm" (`design.hinweisHmWaden`) | persönlicher Kontext |

## Rad-Auswertung (`features.radAnalyse`: an)

Seit Dezember 2026 für alle eingeschaltet (ursprünglich Jere): Fahrten zeigen
in der Aktivität km/h, Anstiege, Watt und 5-km-Abschnitte statt Laufmetriken.
Die Rennrad-**Planung** (`features.rennrad`) bleibt an Jeres Bodyweight-Generator
gebunden.

## Garmin Wrapped (`features.wrapped`: an)

Der Jahresrückblick ist für alle drei Athleten eingeschaltet: Er arbeitet nur
mit den eigenen Garmin-Daten dieser Instanz, braucht keine eigene Seite und
keine Konfiguration je Athlet. Der Vergleich mit den anderen beiden ist
freiwillig — Ben gibt die Jahreswerte im Player selbst frei (keine
Gesundheitsdaten), und er funktioniert nur, wenn die Partner-Instanzen per
Umgebungsvariable verbunden sind. Details: [WRAPPED.md](../WRAPPED.md).

## Absicherung

Bens Original-Tests laufen unverändert als `*.me.test.ts` bzw. als
gemeinsame Tests gegen die gemeinsame Codebasis.
