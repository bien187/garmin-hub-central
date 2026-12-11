# Garmin Wrapped — Jahresrückblick

Persönlicher Jahresrückblick als Story im Stil von Spotify Wrapped bzw.
Strava Year in Sport, vollständig auf dem Dashboard (keine eigene Seite,
kein Menüpunkt). Feature-Schalter `features.wrapped` (alle drei an).

## Ablauf für den Athleten

1. **Dezember**: Unter Readiness/Gesundheit erscheint die grosse Kachel
   „Garmin Wrapped JJJJ" (vorläufig). Von Januar bis November gilt das
   Wrapped des Vorjahres (abgeschlossen). Unter 5 Aktivitäten im Jahr: keine Kachel.
2. **„Jetzt starten"** öffnet den Vollbild-Player als Overlay. Der erste Klick
   zählt als geöffnet (`wrapped_status`), auch wenn die Story vorzeitig
   geschlossen wird.
3. Danach verschwindet die grosse Kachel; ganz unten steht die schmale
   Archiv-Kachel „Deinen Jahresrückblick nochmals ansehen". Erneutes Ansehen
   ändert den Status nicht.

## Architektur

| Teil | Datei | Aufgabe |
|---|---|---|
| Engine (rein) | `lib/engine/wrapped/` | Jahresabgrenzung, Normalisierung, Duplikate (`jahr.ts`), Zahlen/Sportarten/Konstanz (`kennzahlen.ts`), Rekorde (`rekorde.ts`), Entwicklung (`entwicklung.ts`), Gesundheit privat (`gesundheit.ts`), Persona (`persona.ts`), Lifetime (`lifetime.ts`), Vergleich (`vergleich.ts`), Story-Aufbau (`story.ts`), Formate (`format.ts`) |
| Dienst | `lib/server/wrapped-service.ts` | Daten laden, Datenstand-Signatur, Cache `wrapped_jahre`, Laufbestzeiten (inkrementell), Status/Freigabe, Dashboard-Kachel |
| Vergleich | `lib/server/wrapped-vergleich.ts` | Partner abrufen, prüfen, puffern; Export für Partner |
| Routen | `app/api/wrapped/route.ts` (GET Story), `status/` (POST), `freigabe/` (POST), `export/` (GET, Server-zu-Server) |
| Player-Logik | `lib/wrapped/player.ts`, `audio.ts`, `einstellungen.ts`, `teilen.ts` | Navigation, Gesten, Auto-Play, Musik, Teilbild |
| Oberfläche | `components/wrapped/` | Teaser, Archiv, Player, Karten |
| Dashboard | `components/dashboard/dashboard-ansicht.tsx` (`wrappedOben`, `wrappedUnten`), `app/page.tsx` | Einbindung |
| Cron | `app/api/cron/daily/route.ts` | Vorberechnung der laufenden Saison (nur bei geänderten Daten) |

Wiederverwendet statt neu gebaut: Sport-Mapping (`lib/engine/sport.ts`,
`istRadTyp`), Bestzeiten (`bestEffort` aus `riegel.ts`), Fitness/ACWR
(`computed_daily`, `acwrZone`), Aerobic Performance (`ladeAerobeLeistung`,
`rollierenderTrend`), Korrelation (`pearson`), Zeitzonen-Helfer (`lokalDatum`).

### Datenmodell (Migration `drizzle/0006_wrapped.sql`, additiv)

| Tabelle | Schlüssel | Inhalt |
|---|---|---|
| `wrapped_status` | `athlet_id`, `jahr` | `geoeffnet_am` (erster Klick), `vergleich_freigegeben_am` |
| `wrapped_jahre` | `athlet_id`, `jahr` | `daten` (Sport), `gesundheit` (privat), `vergleich_export` (Whitelist), `export_hash`, `engine_version`, `datenstand`, `vorlaeufig`, `berechnet_am`, `geaendert_am` |
| `wrapped_vergleich` | `partner_id`, `jahr` | zuletzt abgerufener Export eines Partners, `quelle`, `export_hash`, `abgerufen_am`, `geaendert_am` |
| `app_settings["wrapped_bestzeiten"]` | — | Bestzeiten je Lauf (1/5/10/21.1 km), Cache wie `aerobe_analyse` |

Statt vieler Einzeltabellen (Monats-, Sport-, Rekordwerte …) liegt das
Ergebnis als versioniertes jsonb vor: Es wird nur als Ganzes gelesen, ist
jederzeit neu berechenbar und über `engine_version` + `datenstand`
nachvollziehbar. Gesundheit steht bewusst in einer eigenen Spalte.

### Aktualisierung

- `datenstand` = Signatur aus Aktivitäten (Anzahl, letzte Synchronisation,
  Löschungen, ID-Prüfsumme), Gesundheits-Sync, Nächten, Fitness und — im
  laufenden Jahr — dem heutigen Datum. Gleiche Signatur = Cache, keine
  Neuberechnung. Neue, korrigierte (`synced_at`) und gelöschte Aktivitäten
  ändern sie.
- Upsert je `(athlet_id, jahr)`: nie doppelte Zeilen, Ergebnis deterministisch.
- Täglicher Cron rechnet vor; sonst rechnet das erste Öffnen nach einem Sync.
- Laufbestzeiten werden pro Lauf einmal ausgewertet (Zeitbudget); unvollständige
  Auswertung hält die Signatur offen, bis alles erledigt ist.
- `geaendert_am` bzw. der `stand` im Export ändern sich nur, wenn sich die
  Werte tatsächlich ändern.

## Rechenregeln (Auszug)

- Jahr = 1.1.–31.12. nach **Zürcher Kalendertag des Starts**; Aktivitäten über
  Mitternacht zählen zum Starttag. Zeitstempel nach heute zählen nie.
- Duplikate: gleiche ID einmal; gleiche Sportart mit ≥ 80 % Zeitüberdeckung und
  ≤ 10 Min. Startversatz = Doppelaufzeichnung (die vollständigere bleibt).
- Distanz nur aus Lauf, Trail, Velo, Wandern, Schwimmen; Höhenmeter nur aus
  Lauf, Trail, Velo, Wandern (Ski: Lift). Kraft hat nie eine Distanz.
- Rekorde nur im Freien (kein Laufband/Rollentrainer), Bestzeiten nur aus
  Läufen ohne Zusatzlast und nicht schneller als 2:30/km, Velo-Schnitt ab 30 km
  und ≤ 60 km/h. „Neuer Rekord" nur mit Vorjahresdaten derselben Art.
- Konstanz: Wochenserie (Ruhetage brechen nichts), Tagesserie nur als Zusatz.
- Entwicklung braucht ≥ 8 Wochen zwischen erstem und letztem Wert.
- Gesundheit: jede Kennzahl erst ab 14 Tagen mit Werten; Zusammenhang
  Training ↔ Erholung nur bei |r| ≥ 0.3 über ≥ 15 Wochen, als Korrelation formuliert.
- Persona: feste Regeln mit Schwellen (`PERSONA_SCHWELLEN`), Mengen auf den
  Zeitraum ab der ersten Aktivität skaliert, mindestens 15 Aktivitäten in
  6 Wochen; ohne erreichte Schwelle keine Persona.
- Lifetime: alle Jahre bis zum Ende des Wrapped-Jahres, getrennt dargestellt.

## Vergleich der drei Athleten

Keine zusammengeführten Datenbanken, kein viertes Konto. Jede Instanz bietet
unter `GET /api/wrapped/export?jahr=JJJJ` ihren Export an — nur mit dem
gemeinsamen Schlüssel und nur, wenn der Athlet die Werte dieses Jahres im
Player selbst freigegeben hat. Gegenseitig: Wer nicht freigibt, sieht die
anderen nicht.

- **Erlaubt** (Whitelist `vergleichExportSchema`): Anzeigename, Jahr,
  Aktivitäten, Zeit, Höhenmeter, aktive Tage/Wochen, Sportarten (Anzahl, Zeit,
  Distanz), Vielfalt, Serie, Rekordwerte, Anzahl neuer Bestwerte, VO₂max- und
  Aerobic-Entwicklung, Persona-Name.
- **Nie**: Schlaf, HRV, Ruhepuls, Stress, Body Battery, Readiness, Gewicht,
  Körperzusammensetzung, Schritte, GPS, Aktivitätsdetails, Zugangsdaten, Tokens.
- Eingehende Exporte werden gegen dasselbe Schema geprüft, fremde Felder
  verworfen. Gepuffert 15 Minuten, danach Abruf mit ETag (unverändert → 304).
  Zieht ein Partner die Freigabe zurück (403), wird sein Puffer gelöscht.
- Rankings nur gleichartig (Lauf gegen Lauf, Velo gegen Velo, Kraft nie gegen
  Distanzen), ab zwei Werten, Gleichstand = geteilter Rang.
- Gesamtscore (spielerisch): Konstanz 25 %, Umfang 25 %, Entwicklung 25 %,
  Vielfalt 15 %, neue Bestwerte 10 %, normiert innerhalb der Teilnehmenden.
  Kategorien zählen nur, wenn alle einen Wert haben. Kein Gesamtsieger bei
  < 2 Teilnehmenden, < 10 Aktivitäten bei jemandem oder < 60 % belegtem Gewicht.
- Gemeinsame Aktivitäten werden **nicht** erkannt: Die Garmin-Daten enthalten
  keine belastbare Kennung dafür, und ähnliche Zeiten genügen nicht.

### Einrichtung (je Vercel-Projekt, einmalig)

| Variable | Wert |
|---|---|
| `WRAPPED_VERGLEICH_SCHLUESSEL` | dasselbe zufällige Geheimnis in allen drei Projekten, ≥ 32 Zeichen (`openssl rand -hex 32`) |
| `WRAPPED_PARTNER` | Produktions-URLs der **anderen beiden** Instanzen, durch Komma getrennt, z. B. `https://hub-b.example,https://hub-c.example` |

Ohne diese Variablen fehlt nur das Kapitel „Gemeinsam"; alles andere läuft.

## Player

- Navigation: Tippen rechts/links, Wischen links/rechts, Wischen nach unten
  schliesst, Pfeile unten (und am Desktop seitlich), Tastatur ←/→, Leertaste,
  M (Musik), Esc. Gedrückthalten pausiert.
- Auto-Play je Kartentyp (4.5–15 s), angehalten bei Pause, Halten,
  verborgenem Tab, offenem Menü und während des Ladens. Die letzte Karte
  bleibt stehen. Manuelle Navigation behält eine bewusste Pause.
- Barrierefreiheit: Radix-Dialog (Fokusfalle, Esc, Scroll-Sperre),
  Live-Region mit „Karte n von m", sichtbare Fokusringe, Touch-Ziele ≥ 44 px,
  `prefers-reduced-motion` schaltet alle Animationen und Zähler ab.
- Der Player-Code lädt erst beim Öffnen (`next/dynamic`).

### Musik und Soundeffekte

Die Musik ist eine eigene, im Browser erzeugte Instrumentalspur (Web Audio
API, `lib/wrapped/audio.ts`) — **keine Audiodateien, keine Lizenzen, keine
Dienste**. a-Moll (Am–F–C–G), 108 BPM, fünf Abschnitte entlang der Story:
intro (Flächen) → zahlen (Beat) → hoehepunkt (Rekorde, Persona) → vergleich →
finale (Glocken). Effekte sparsam: Whoosh beim Kapitelwechsel, Glocken bei
neuen Rekorden und der Persona, Bestätigung bei Freigabe/Teilen, Finale.

- Start nur im Klick auf „Jetzt starten" (Autoplay-Regeln); blockiert oder
  nicht unterstützt → Player läuft stumm weiter.
- Musik, Effekte und Lautstärke getrennt einstellbar; gespeichert pro Gerät
  (`localStorage`, `ghq-wrapped-ton`).
- Pause und verborgener Tab pausieren die Musik; Schliessen stoppt sofort und
  gibt den AudioContext frei; es gibt nie zwei Instanzen gleichzeitig.
- Wer später echte Musikstücke einsetzen will: eine zweite Quelle neben dem
  Sequenzer in `WrappedAudio` (z. B. `AudioBufferSourceNode` mit Dateien unter
  `public/wrapped/`), gleiche Abschnittsnamen.

## Teilen

Lokal per Canvas (1080 × 1920 PNG) über das Teilen-Menü des Systems bzw. als
Download — kein Server, kein öffentlicher Link. Der Nutzer wählt die Bereiche
selbst (Jahr in Zahlen, Sportart, Rekorde, Konstanz, Persona) oder teilt eine
einzelne Karte. Gesundheitskarten sind nie teilbar (`privat`, zusätzlich
ausgefiltert in `lib/wrapped/teilen.ts`).

## Design

Bewusste, eng begrenzte Ausnahme vom ruhigen Grunddesign: Nur Teaser und
Player nutzen Verläufe, dezenten Glow und Bewegung (`.wrapped-*` in
`app/globals.css`), ausschliesslich mit den Farben der Design-Tokens. Die
Story-Diagramme sind schlichte SVG/CSS-Formen statt Recharts (Story-Format,
keine Achsen/Tooltips), mit den festen Bedeutungsfarben des Baukastens.

## Demo

Die öffentliche Demo zeigt das Wrapped nicht (die Demo-Seite übergibt die
Kacheln nicht) — Bens Demo-Seiten bleiben dadurch unverändert.

## Tests

`lib/engine/__tests__/wrapped-*.test.ts` (Engine, Vergleich, Story),
`lib/server/__tests__/wrapped-service.test.ts` (PGlite mit echten
Migrationen: Status, Cache, Korrekturen, Löschungen, Bestzeiten, Kachel,
Vergleichsschnittstelle), `lib/wrapped/__tests__/player.test.ts` (Player,
Gesten, Audio mit nachgebautem AudioContext, Teilen),
`lib/__tests__/wrapped-dashboard.test.ts` (Platzierung, Middleware).
