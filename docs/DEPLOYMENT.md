# Deployment

Jeder Athlet hat eine **vollständig eigene Instanz**: eigenes Vercel-Projekt,
eigene Datenbank, eigene Secrets, eigenes Garmin-Konto, eigene Domain.
Gemeinsam ist nur der Code.

| Athlet | Branch | Vercel-Projekt | Domain | Datenbank | Migration beim Build |
|---|---|---|---|---|---|
| `me` | `athlete/me` | `garmin-hub` (`prj_B5oU…`) | garmin-hub.vercel.app | Supabase | ja |
| `joel` | `athlete/joel` | `garmin-hub-joel` (`prj_MT9d…`) | garmin-hub-joel.vercel.app | Supabase | ja |
| `jere` | `athlete/jere` | `garmin-hub-jere` (`prj_SqAD…`) | garmin-hub-jere.vercel.app | Neon | ja |

Functions laufen in Dublin (`regions: ["dub1"]` in `vercel.json`, wie in
Bens Original).

Die Werte stehen in `config/athletes/<id>.ts → deployment`.

## Deploy-Guard

`vercel.json` setzt `buildCommand: node scripts/athlet/pruefe.ts --deploy && pnpm build`
(und `pnpm build` prüft noch einmal). Der Build bricht ab, wenn:

- weder `config/athlete.lock` noch `ATHLETE_ID` den Athleten festlegen, oder beide sich widersprechen,
- ein **Produktions**-Build nicht vom Branch `athlete/<id>` kommt oder die Lock-Datei fehlt,
- die Produktions-Domain des Vercel-Projekts nicht zu diesem Athleten gehört (falsches Projekt verknüpft),
- Pflichtvariablen fehlen (`APP_PASSWORD`, `SESSION_SECRET`, `INTERNAL_API_KEY`, `DATABASE_URL`, `TOKEN_ENC_KEY` (64 Hex), `CRON_SECRET`, `GARMIN_EMAIL`, `GARMIN_PASSWORD`),
- die Datenbank oder das Garmin-Konto (SHA-256-Fingerprint) **einem anderen Athleten gehört** oder nicht zum hinterlegten Fingerprint passt.

Fehlt ein Fingerprint noch (Jere: Garmin-Konto, Zugang nur im Production-Build),
gibt der Guard eine Warnung mit dem berechneten Wert aus — diesen in
`config/athletes/jere.ts` eintragen (PR nach `main`). Fremde Daten sind auch
ohne eigenen Fingerprint gesperrt. Der Guard gibt nie Zugangsdaten aus.

## Finaler Deploy: Vercel-Projekte auf das zentrale Repository umstellen

Stand 01.12.2026: `garmin-hub-jere` ist bereits mit `bien187/garmin-hub-central`
verbunden (Ignored Build Step gesetzt, Production Branch noch `main`).
`garmin-hub` (Ben) und `garmin-hub-joel` deployen noch aus ihren eigenen
Repositories. Die Athleten-Branches enthalten den fertigen Stand (Sync nach
grünen Tests, Build und Bundle-Isolation).

Pro Projekt im Vercel-Dashboard:

1. *Settings → Git*: falls noch nicht geschehen, Repository trennen und
   `bien187/garmin-hub-central` verbinden.
2. *Settings → Git → Production Branch*: `athlete/<id>` (geht nur im Dashboard).
3. *Settings → Git → Ignored Build Step* → *Custom*:
   `[ "$VERCEL_GIT_COMMIT_REF" != "athlete/<id>" ]`
   (baut nur den eigenen Athleten-Branch; der Guard würde fremde ohnehin abbrechen).
4. *Settings → Environment Variables*: `ATHLETE_ID=<id>` (Production und
   Preview). Alle bestehenden Variablen bleiben.
5. *Settings → Build & Development*: Build Command leer lassen (kommt aus
   `vercel.json`), Node.js 24.x.
6. Deployment auslösen: GitHub → *Actions → Athleten-Sync → Run workflow*,
   Athlet wählen, „Deployment auslösen" ankreuzen (leerer Commit unter deiner
   Identität, erst nach grünen Tests). Alternativ im Dashboard *Redeploy*
   des neuesten `athlete/<id>`-Deployments.
7. Build-Log prüfen: `✓ Athlet: …`, `✓ Datenbank: … ✓`, `✓ Garmin-Konto: … ✓`,
   `→ Migration`, `Deploy-Guard: OK`.
8. App öffnen, einloggen, Sync auslösen, Plan ansehen.

Hinweis: Hat ein Projekt die Datenbank-URL auch für Preview gesetzt (Jere,
Neon-Integration), migriert schon ein Preview-Build dieselbe Datenbank — das
ist gewollt unkritisch, weil alle Migrationen nur ergänzen und idempotent sind.

Empfohlene Reihenfolge: **Jere** → **Joël** → **Ben**. Schlägt ein Build fehl,
bleibt das bisherige Deployment live.

Deployment Protection für Preview-Deploys bleibt in jedem Projekt aktiv.

## Ablauf nach der Umstellung

Push auf `athlete/<id>` (durch den Athleten-Sync oder manuell) → Vercel baut
→ Guard → ggf. Migration (`deployment.migrationBeimBuild`) → `next build` →
produktiv. Schlägt der Guard oder der Build fehl, bleibt das bisherige
Deployment live.

Der Athleten-Sync pusht nur nach grünen Tests, grünem Build und bestandener
Bundle-Isolation; produktive Deployments werden also nie von fehlerhaftem
Code ausgelöst.

## Rückgängig machen

- **Sofort:** Vercel → *Deployments* → letztes gutes Deployment →
  *Instant Rollback* (bzw. *Promote to Production*).
- **Im Code:** auf dem Athleten-Branch den Sync-Merge zurücknehmen und pushen:
  `git switch athlete/<id> && git revert -m 1 <merge-commit> && git push`.
  Danach den Fehler auf `main` beheben; der nächste Sync bringt beides zusammen.
- Jeder Sync-Merge heisst `merge: main (<sha>) → athlete/<id>` und ist in der
  Zusammenfassung des Workflow-Laufs protokolliert.

## Umgebungsvariablen

| Variable | Pflicht | Zweck | Erzeugen |
|---|---|---|---|
| `ATHLETE_ID` | empfohlen | muss zu `config/athlete.lock` passen | `me` / `joel` / `jere` |
| `GARMIN_EMAIL`, `GARMIN_PASSWORD` | ja | Garmin-Login des Athleten (nur Python-Bridge) | Konto des Athleten |
| `APP_PASSWORD` | ja | Login in die App | eigenes Passwort je Instanz |
| `SESSION_SECRET` | ja | Signatur des Session-Cookies | `openssl rand -hex 32` |
| `INTERNAL_API_KEY` | ja | Shared Secret Next.js ↔ Bridge | `openssl rand -hex 32` |
| `DATABASE_URL` | ja | eigene DB (Supabase Pooler 6543 oder Neon) | Supabase / Vercel Storage |
| `DATABASE_URL_UNPOOLED` | bei Neon | direkte Verbindung (Bridge, Migration) | Vercel Storage |
| `TOKEN_ENC_KEY` | ja | AES-GCM-Schlüssel für Garmin-Token (64 Hex) | `openssl rand -hex 32` |
| `CRON_SECRET` | ja | schützt `/api/cron/daily` | `openssl rand -hex 16` |
| `DEMO_AKTIV` | nein | `1` schaltet `/demo` zusätzlich ein | – |

Secrets nie zwischen Instanzen wiederverwenden. Vorlage: [`.env.example`](../.env.example).
