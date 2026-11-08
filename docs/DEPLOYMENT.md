# Deployment

Jeder Athlet hat eine **vollständig eigene Instanz**: eigenes Vercel-Projekt,
eigene Datenbank, eigene Secrets, eigenes Garmin-Konto, eigene Domain.
Gemeinsam ist nur der Code.

| Athlet | Branch | Vercel-Projekt | Domain | Datenbank | Migration beim Build |
|---|---|---|---|---|---|
| `me` | `athlete/me` | `garmin-hub` (`prj_B5oU…`) | garmin-hub.vercel.app | Supabase | nein |
| `joel` | `athlete/joel` | `garmin-hub-joel` (`prj_MT9d…`) | garmin-hub-joel.vercel.app | Supabase | nein (erst nach geprüfter Migration) |
| `jere` | `athlete/jere` | `garmin-hub-jere` (`prj_SqAD…`) | garmin-hub-jere.vercel.app | Neon | ja |

Die Werte stehen in `config/athletes/<id>.ts → deployment`.

## Deploy-Guard

`vercel.json` setzt `buildCommand: node scripts/athlet/pruefe.ts --deploy && pnpm build`
(und `pnpm build` prüft noch einmal). Der Build bricht ab, wenn:

- weder `config/athlete.lock` noch `ATHLETE_ID` den Athleten festlegen, oder beide sich widersprechen,
- ein **Produktions**-Build nicht vom Branch `athlete/<id>` kommt oder die Lock-Datei fehlt,
- die Produktions-Domain des Vercel-Projekts nicht zu diesem Athleten gehört (falsches Projekt verknüpft),
- Pflichtvariablen fehlen (`APP_PASSWORD`, `SESSION_SECRET`, `INTERNAL_API_KEY`, `DATABASE_URL`, `TOKEN_ENC_KEY` (64 Hex), `CRON_SECRET`, `GARMIN_EMAIL`, `GARMIN_PASSWORD`),
- die Datenbank oder das Garmin-Konto (SHA-256-Fingerprint) **einem anderen Athleten gehört** oder nicht zum hinterlegten Fingerprint passt.

Fehlt ein Fingerprint noch (Jere: Werte nur als Sensitive-Variablen in Vercel),
gibt der Guard eine Warnung mit dem berechneten Wert aus — diesen in
`config/athletes/jere.ts` eintragen (PR nach `main`). Fremde Daten sind auch
ohne eigenen Fingerprint gesperrt. Der Guard gibt nie Zugangsdaten aus.

## Vercel-Projekte auf das zentrale Repository umstellen

**Noch nicht erledigt** — die drei Projekte deployen weiterhin aus den alten
Repositories, bis du sie umstellst. Pro Projekt:

1. *Settings → Git*: Repository trennen und `bien187/garmin-hub-central` verbinden.
2. *Settings → Git → Production Branch*: `athlete/<id>`.
3. *Settings → Git → Ignored Build Step* → *Custom*:
   `[[ "$VERCEL_GIT_COMMIT_REF" != "athlete/<id>" ]]`
   (sonst baut jedes Projekt auch die Branches der anderen — der Guard würde
   das zwar abbrechen, es spart aber Builds).
4. *Settings → Environment Variables*: `ATHLETE_ID=<id>` für alle Umgebungen
   ergänzen (zweite, unabhängige Absicherung neben der Lock-Datei). Alle
   bestehenden Variablen bleiben unverändert.
5. *Settings → Build & Development*: Build Command leer lassen (kommt aus
   `vercel.json`), Node.js 24.x (Jere: 26.x geht ebenfalls).
6. *Deployments → Redeploy* bzw. den nächsten Push auf `athlete/<id>`
   abwarten und im Build-Log prüfen: `✓ Athlet: …`, `✓ Datenbank: … ✓`,
   `✓ Garmin-Konto: … ✓`, `Deploy-Guard: OK`.
7. App öffnen, einloggen, Sync auslösen, Plan ansehen.

Empfohlene Reihenfolge: **Jere** (Code entspricht seiner Edition am
genauesten) → **Ben nach der EP** (ab 20.11.2026; während des Tapers kein
Risiko eingehen) → **Joël** zuletzt, erst nach der Datenbank-Migration
(siehe [MIGRATION.md](MIGRATION.md) → „Joël").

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
