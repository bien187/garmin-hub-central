# Athlet `me` — Ben

Konfiguration: [`config/athletes/me.ts`](../../config/athletes/me.ts) ·
Branch `athlete/me` · Vercel `garmin-hub` · Original: `bien187/garmin-hub`
(Produkt-README: [ME-ORIGINAL-README.md](ME-ORIGINAL-README.md)).

## Ziel und Trainingslogik

- Eignungsprüfung Grenadier, **Mi 18. / Do 19.11.2026**, Regeneration bis 22.11.
- Generator **`ep-gym`** (`lib/engine/generatoren/ep-gym.ts`) — Bens
  Original-Generator **unverändert**: Gym Mo/Do/So fix, Schlüsseleinheit Sa,
  Lastläufe mit Rucksack/Weste, Klimmzüge mit Stange, Probe-EP.
- Phasen **fest** (Aerobe Basis bis 02.08., Last & Hügel bis 27.09.,
  Spezifisch bis 04.11., Taper ab 05.11.) — wörtlich aus der Original-App.
- Wochenplanung `lib/server/plan-woche-gym.ts` (Original): Tage sperren,
  Gymtage fix, Umverteilung per `planeVerfuegbarkeit`.
- Persönliche Zielwerte je EP-Disziplin in `training.zielwerte`.

## Nur bei Ben aktiv — und warum

| Merkmal | Grund |
|---|---|
| Öffentliche Demo `/demo` (`features.demo`) | Portfolio-Demo mit fiktiven Daten; bei Jere/Joël privat |
| Texte mit „FR 265" (`design.uhr`) | Bens Uhr |
| Hinweis „Krampf-Historie ab ~1000 Hm" (`design.hinweisHmWaden`) | persönlicher Kontext |

## Absicherung

Bens Original-Tests laufen unverändert als `*.me.test.ts` (Plan, Taper,
Verfügbarkeit, EP, Checkliste, Schlaf, Middleware, Demo) gegen die
gemeinsame Codebasis. Damit ist belegt, dass Plan und Taper für Ben genau
gleich bleiben — wichtig, weil der Taper zum Zeitpunkt der Migration läuft.
