# EP-Termin und Taper

Nur Jere bereitet sich auf eine Eignungsprüfung (EP Grenadier, 14./15.01.2027)
vor. Termin, Regenerationstage und Zielwerte stehen in
`config/athletes/jere.ts` (`ziel.*`, `training.zielwerte`). Alle
Taper-Stichtage leiten sich relativ zum EP-Datum ab (`lib/ep/konstanten.ts`,
EP − 13 / − 11 / − 9 / − 8 / − 6 / − 2 Tage). In Jeres Rennrad-Ausrichtung
(Standard seit 4e6c6fc) plant der Generator in Block-Wochen ohne Taper; die
EP-Ausrichtung lässt sich in den Einstellungen wählen.

- Ben trainiert ohne Zieltermin (`fitness-block`): kein EP-Modul, kein Taper.
- Joël rückt in die Rekrutenschule ein (keine benotete Prüfung): kein Taper,
  Phasen 1–5 des RS-Trainingssystems.

Ausführliche Begründung: [athleten/JERE-EP-UND-TAPER.md](athleten/JERE-EP-UND-TAPER.md)
