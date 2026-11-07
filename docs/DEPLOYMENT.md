# Deployment der Jere-Edition

Die Jere-Edition läuft als **vollständig eigene Instanz**: eigenes
Repository, eigenes Vercel-Projekt, eigene Supabase-Datenbank, eigene Domain,
eigene Secrets und Jeres eigenes Garmin-Konto. Nichts davon wird mit der
Original-Instanz geteilt.

> [!IMPORTANT]
> Keine Werte aus der Original-Instanz übernehmen: weder `.env.local` noch
> `DATABASE_URL`, Token, Schlüssel, Backups oder Datenbank-Dumps. Die neue
> Datenbank startet leer; Jeres Daten kommen ausschliesslich über seinen
> eigenen Garmin-Sync und seine eigenen Benchmarks.

## Benötigte Umgebungsvariablen

| Variable | Pflicht | Zweck | Erzeugen |
| --- | --- | --- | --- |
| `GARMIN_EMAIL`, `GARMIN_PASSWORD` | ja | Jeres Garmin-Connect-Login (nur Python-Bridge, nie im Browser) | Jeres Konto |
| `APP_PASSWORD` | ja | Login in die App | starkes, neues Passwort |
| `SESSION_SECRET` | ja | Signatur des Session-Cookies | `openssl rand -hex 32` |
| `INTERNAL_API_KEY` | ja | Shared Secret Next.js ↔ Bridge | `openssl rand -hex 32` |
| `DATABASE_URL` | ja | eigene DB: Neon (über Vercel Storage automatisch gesetzt) oder Supabase Transaction Pooler (6543) | Vercel Storage bzw. Supabase |
| `DATABASE_URL_UNPOOLED` | bei Neon | direkte Verbindung für die Python-Bridge | Vercel Storage setzt sie automatisch |
| `TOKEN_ENC_KEY` | ja | AES-GCM-Schlüssel für Jeres Garmin-Token (genau 64 Hex-Zeichen) | `openssl rand -hex 32` |
| `CRON_SECRET` | ja | schützt `/api/cron/daily` | `openssl rand -hex 16` |
| `BRIDGE_URL` | nein | nur lokal, wenn die Bridge woanders läuft | – |
| `DEMO_AKTIV` | nein | `1` schaltet die öffentliche Demo `/demo` ein (Standard: aus) | – |
| `NEXT_PUBLIC_PORTFOLIO_URL` | nein | Link im Demo-Banner | – |

Vorlage mit Platzhaltern: [`.env.example`](../.env.example). Echte Werte nur
in `.env.local` (lokal, per `.gitignore` ausgeschlossen) und in den
Vercel-Umgebungsvariablen.

## Schritt für Schritt

1. **Datenbank — empfohlen: Neon über Vercel Storage** (gratis, keine
   Supabase-Projektgrenze):
   - Zuerst das Vercel-Projekt anlegen (Schritt 2), dann im Projekt
     *Storage → Create Database → Neon (Postgres)*, Region Frankfurt
     (`eu-central-1`), Free Plan, mit dem Projekt verbinden (alle Umgebungen).
   - Vercel setzt damit automatisch `DATABASE_URL` (Pooler, für Next.js) und
     `DATABASE_URL_UNPOOLED` (direkt, nutzt die Python-Bridge) — nicht
     selbst eintragen.
   - Tabellen: legt **jedes Deployment automatisch an** (`buildCommand` in
     `vercel.json` führt `pnpm db:migrate` vor dem Build aus; idempotent).
     Im Build-Log steht „Fertig: 16 Tabellen in der Datenbank.“
     Hinweis: `vercel env pull` liefert die Neon-URLs leer (Sensitive), lokal
     funktioniert `pnpm db:migrate` nur mit selbst eingetragener URL.

   - Free Plan: 0.5 GB Speicher — reicht für eine Person (Aktivitäten,
     Streams, Schlaf). Die Compute pausiert bei Inaktivität; der erste Aufruf
     danach dauert ~1 s länger.

   *Alternative Supabase:* eigenes Projekt, Migrationen im SQL Editor,
   `DATABASE_URL` = Transaction Pooler (Port 6543).

2. **Vercel-Projekt:** Im Vercel-Dashboard *Add New → Project* →
   `bien187/garmin-hub-jere` importieren (oder `vercel link` → **neues**
   Projekt `garmin-hub-jere`, nicht das Original verknüpfen). Die Variablen
   oben (ausser den DB-URLs bei Neon) für *Production* setzen.

3. **Deployen:** `vercel --prod`. Der Cron (`0 5 * * *` auf `/api/cron/daily`)
   kommt aus `vercel.json`.

4. **Schutz:** In Vercel unter *Deployment Protection* die Vercel
   Authentication für Preview-Deployments aktivieren. Sonst sind Preview-URLs
   öffentlich erreichbar. Die App selbst ist ohne Login ohnehin vollständig
   gesperrt; `/demo` ist standardmässig aus.

5. **Erster Login:** App öffnen, mit `APP_PASSWORD` anmelden. Danach
   **Einstellungen → Profil** prüfen (Gewicht und HFmax sind Platzhalter) und
   unter **Ausrüstung & Ausgangslage** nur bestätigen, was wirklich vorhanden
   ist.

## Garmin-Verbindung für Jere

1. `GARMIN_EMAIL` und `GARMIN_PASSWORD` von **Jeres** Konto in Vercel setzen.
   Die Uhr muss mit diesem Konto gekoppelt sein.
2. Auf dem Dashboard **Sync** drücken. Der erste Login erzeugt garth-Token;
   die Bridge speichert sie AES-GCM-verschlüsselt mit `TOKEN_ENC_KEY` in
   `garmin_tokens` (nur in Jeres Datenbank).
3. Verlangt Garmin einen **MFA-Code**, erscheint ein Hinweis. Der Code wird
   unter **Einstellungen → Garmin-Verbindung** eingegeben.
4. Der Erst-Import holt die komplette Aktivitätshistorie, 365 Tage
   Gesundheitsdaten und 365 Nächte Schlaf in Chunks (der Knopf ruft weiter auf,
   bis alles da ist). Danach berechnet die App Fitness, Muskelstatus,
   Laufmodell und Leistungsanalyse.
5. **Plan → Woche generieren.** Ab dann wird der Plan nach jedem Sync und
   täglich per Cron neu bewertet.
6. Workouts gehen per „Auf die Uhr laden“ bzw. „Alle an Garmin senden“ in
   Jeres Garmin-Kalender.

Sicherheit: Zugangsdaten liegen nur serverseitig. Der Browser spricht nie mit
Garmin, Token werden verschlüsselt gespeichert, Rate-Limits begrenzen Sync,
Push und Login, Schlaf- und Gesundheitswerte erscheinen nicht in Logs und
Fehlermeldungen.

## Domain-Konfiguration

1. Domain wählen (z. B. `jere.example.ch` oder eine Subdomain einer eigenen
   Domain). Eine Domain ist im Auftrag noch nicht festgelegt.
2. Vercel → Projekt `garmin-hub-jere` → *Settings → Domains* → Domain
   hinzufügen.
3. Beim DNS-Anbieter den angezeigten Eintrag setzen: bei einer Subdomain ein
   `CNAME` auf `cname.vercel-dns.com`, bei einer Apex-Domain einen `A`-Record
   auf die von Vercel genannte IP.
4. Vercel stellt das TLS-Zertifikat automatisch aus. HTTPS ist Pflicht für die
   PWA-Installation, HSTS ist im Code bereits gesetzt.
5. Die App braucht keine Domain-Variable: Die Bridge wird über dieselbe Domain
   angesprochen (`VERCEL_URL`). Die Vercel-Standard-URL bleibt zusätzlich
   gültig.
6. Optional: In *Settings → Domains* die `*.vercel.app`-URL auf die eigene
   Domain umleiten.

## Lokal starten

```sh
pnpm install
cp .env.example .env.local   # eigene Werte eintragen
pnpm dev                     # ohne Garmin-Bridge
vercel dev                   # inkl. Python-Bridge (braucht uv)
```

## Vercel-Grenzen (Hobby)

Höchstens 12 Serverless Functions. Die Jere-Edition fügt **keine** neue
`maxDuration`-Gruppe und keine neue Python-Datei hinzu (`/api/analyse` läuft in
der Standardgruppe). Neue Bridge-Aktionen gehören weiterhin in `AKTIONEN` in
`api/_lib/bridge_aktionen.py`.
