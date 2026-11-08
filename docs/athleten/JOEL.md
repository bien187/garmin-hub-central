# Athlet `joel` — Joël

Konfiguration: [`config/athletes/joel.ts`](../../config/athletes/joel.ts) ·
Branch `athlete/joel` · Vercel `garmin-hub-joel` · Original:
`bien187/garmin-hub-joel` (README: [JOEL-ORIGINAL-README.md](JOEL-ORIGINAL-README.md)).

## Ziel und Trainingslogik

- **Einrücken in die Rekrutenschule als Stingersoldat, 15.02.2027.**
  Es gibt **keine benotete Prüfung** → `features.epModul = false`: keine
  EP-Noten, kein Taper, keine Probe-EP, keine EP-Checkliste.
- Generator **`rs-gym`** (`lib/engine/generatoren/rs-gym.ts`) — Joëls
  Original-Planungslogik **unverändert** (nur Typnamen mit Präfix `Rs`):
  Gym Mo/Do, Rumpf-Tag Mi zuhause, mittlerer Lauf + lange Einheit
  (Run-Walk in der Basis, Rucksackmärsche 8 → 15 kg in Phase 3,
  gelenkschonende Alternative bei müden Beinen), +10 %/Woche, jede 4. Woche
  Entlastung, Budget-Prüfung gegen 5.5 h.
- Phasen aus den Restwochen: Basis (> 19), Aufbau (10–19),
  Militärspezifisch (3–9), Einrücken (≤ 2) — Tag für Tag gegen
  `phasenVorgabe` getestet (`lib/ep/__tests__/rs-phasen.joel.test.ts`).
- Ausgangslage: Rekrutierungs-Sporttest 31.03.2026 (53 Punkte, „Genügend";
  Schwachstellen Rumpfkraft-Ausdauer und Cardio) in `training.rekrutierung`.

## Nur bei Joël aktiv — und warum

| Merkmal | Grund |
|---|---|
| Werte-Tab (`features.rsMesswerte`) | Fortschrittskontrolle ohne Notenskala (Globaltest, Plank, Liegestütze, Gewicht, Befinden), weil keine Prüfung ansteht |
| Rekrutierungs-Ausgangslage | Referenzpunkt aus seinem Sporttest |
| RS-Countdown („Eingerückt" danach) | Ziel ist der Einrückungstag |

## Mit dem Umstieg neu für Joël

Alles, was Bens App seit Joëls Kopie (August 2026) dazugewonnen hat:
3D-Flyover mit Satellit, Kartentypen, Tage sperren mit Umverteilung,
Anpassung nach jedem Sync, Sammel-Push, Schlaf-Detail, Sicherheits- und
Sync-Fixes, eine statt sieben Python-Functions.

## Vor dem Umstieg

Datenbank-Migration und Prüfung seiner gespeicherten Einstellungen:
[MIGRATION.md → Joël](../MIGRATION.md#joël-ablauf-vor-der-umstellung).
Seine Original-Tests (Generator, Countdown) laufen als `*.joel.test.ts`.
