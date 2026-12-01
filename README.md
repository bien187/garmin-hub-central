<p align="center">
  <img src="public/icons/icon-512.png" width="88" height="88" alt="Garmin-Hub-Logo: türkiser Doppelgipfel auf Nachtblau">
</p>

<h1 align="center">Garmin Hub · Zentral</h1>

<p align="center"><strong>Eine Codebasis, drei Athleten, drei vollständig getrennte Instanzen.</strong></p>

Dieses Repository vereint die drei Garmin-Hub-Apps (Ben, Joël, Jere). Neue
Features entstehen einmal auf `main` und werden kontrolliert in die drei
Athleten-Branches übernommen. Daten, Datenbanken, Garmin-Konten, Domains und
Deployments bleiben strikt getrennt.

| Branch | Athlet | Ziel | Training | Deployment |
|---|---|---|---|---|
| `main` | – | gemeinsame Basis, nie produktiv | – | – |
| `athlete/me` | Ben | Personal Fitness & Running Performance (ohne Zieltermin) | fester Wochenrhythmus in 4-Wochen-Blöcken (`fitness-block`), Garmin-Waage | garmin-hub.vercel.app |
| `athlete/joel` | Joël | RS Stingersoldat 15.02.2027 | RS-Trainingssystem: feste Gym-Einheiten, Mobility, Ergometer, Lauf, Wandern, Tagebuch und Beschwerden (`rs-gym`) | garmin-hub-joel.vercel.app |
| `athlete/jere` | Jere | EP Grenadier 14./15.01.2027 | nur Körpergewicht, ≤ 45 Min, Rennrad-Ausrichtung (`ep-bodyweight`) | garmin-hub-jere.vercel.app |

Alle drei Apps nutzen das Design „Understated Performance" aus Bens App.
Bens App ist das Original (`bien187/garmin-hub`) und bleibt Seite für Seite
identisch; die Waage (Smart Weight Tracking) gibt es nur bei Ben.

Die Athleten-Branches unterscheiden sich von `main` nur durch die Datei
`config/athlete.lock` (die Athleten-ID). Alles Individuelle steht in
`config/athletes/<id>.ts` und wird beim Build validiert.

## Schnellstart

```bash
pnpm install
ATHLETE_ID=me pnpm dev            # auf main: Athlet wählen (auf athlete/<id>: automatisch)
pnpm test                          # Tests für alle drei Athleten
pnpm vitest run --project jere     # nur ein Athlet
ATHLETE_ID=joel pnpm build         # Build inkl. Deploy-Guard
ATHLETE_ID=joel pnpm test:isolation  # keine fremden Daten im Build
```

Ohne Athleten-ID startet nichts — es gibt keine geratene oder zufällige Auswahl.

## Dokumentation

- **[Abschlussdokumentation](docs/ABSCHLUSS.md)** — Struktur, Branches, Konfiguration, CI/CD, Deployment, Datentrennung, Tests, Migration
- [Entwicklung neuer Features](docs/ENTWICKLUNG.md)
- [Deployment](docs/DEPLOYMENT.md) · [Migration](docs/MIGRATION.md)
- [Vergleich der drei Apps und Feature-Liste](docs/VERGLEICH.md)
- Athleten: [Ben](docs/athleten/ME.md) · [Joël](docs/athleten/JOEL.md) · [Jere](docs/athleten/JERE.md)
- Technik: [Architektur](docs/ARCHITEKTUR.md) · [Engine](docs/ENGINE.md) · [Schlaf](docs/SCHLAF.md) · [Aerobic Performance](docs/AEROBE-LEISTUNG.md) · [Waage](docs/GEWICHT.md) · [Garmin-Datenformat](docs/GARMIN-DATENFORMAT.md) · [EP und Taper](docs/EP-UND-TAPER.md) · [Annahmen](docs/ANNAHMEN.md)

> ⚠️ **Inoffizielle Garmin-API** (`garminconnect` + `garth`): Nutzung auf eigenes
> Risiko, jede Instanz ausschliesslich mit dem Konto ihres Athleten.
