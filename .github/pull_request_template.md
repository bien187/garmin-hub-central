## Was ändert sich?

## Gilt für
- [ ] alle Athleten (gemeinsamer Code)
- [ ] nur über die Konfiguration aktivierbar (`features.*` / Generator) — Begründung in `docs/athleten/<ID>.md`

## Geprüft
- [ ] `pnpm vitest run` (alle drei Athleten-Projekte)
- [ ] `ATHLETE_ID=<id> pnpm build` für betroffene Athleten
- [ ] keine Änderung an `config/athlete.lock`, keine persönlichen Daten im gemeinsamen Code
