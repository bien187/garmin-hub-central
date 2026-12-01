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
| Gym-Bereich (`features.gym`, Branch `ben`) | persönliche Erweiterung: Krafttraining aus Garmin, Vorlagen, Matching, Historie, Rekorde — nie in der gemeinsamen Version ([GYM.md](../GYM.md)) |
| Smart Weight Tracking mit Garmin-Waage (`features.gewicht`) | nur Ben besitzt die Waage (Index S2); Sync-Typ `gewicht`, Messprotokoll, Körperzusammensetzung ([GEWICHT.md](../GEWICHT.md)) |
| Öffentliche Demo `/demo` (`features.demo`) | Portfolio-Demo mit fiktiven Daten; bei Jere/Joël privat |
| Texte mit „FR 265" (`design.uhr`) | Bens Uhr |
| Hinweis „Krampf-Historie ab ~1000 Hm" (`design.hinweisHmWaden`) | persönlicher Kontext |

## Absicherung

Bens Original-Tests laufen unverändert als `*.me.test.ts` bzw. als
gemeinsame Tests gegen die gemeinsame Codebasis.
