import { feature } from "@/config/athlet";
import { NextRequest, NextResponse } from "next/server";
import { bridgeFetch } from "@/lib/garmin/bridge";
import { alleSyncTypen } from "@/lib/server/sync-typen";
import { recomputeAll } from "@/lib/server/compute";
import { bewerteWocheNeu, generiereUndSpeichereWoche, passePlanAn } from "@/lib/server/plan-service";
import { aktualisiereWrapped } from "@/lib/server/wrapped-service";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** Frist des kombinierten Syncs; der Rest der 60 s gehört Neuberechnung und Plan */
const CRON_FRIST_S = 26;
/** Wrapped nur vorberechnen, wenn danach noch genug der 60 s übrig sind */
const WRAPPED_BIS_MS = 42_000;

/**
 * GET /api/cron/daily — täglicher Auto-Sync (Vercel Cron, 05:00 UTC; auf
 * Hobby feuert er irgendwann in dieser Stunde). EIN kombinierter Bridge-Aufruf
 * holt Aktivitäten, Gesundheit und Schlaf, Wägungen, HF-Zonen (höchstens
 * täglich) und bringt die Historien voran; danach Neuberechnung und Plan.
 *
 * Ein Fehler beim Sync verhindert die Neuberechnung nicht. Die Bridge hält
 * ihre Frist ein, damit recomputeAll() sicher innerhalb der 60 s fertig wird;
 * Offenes folgt beim nächsten Lauf oder manuellen Sync.
 */
export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization");
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }

  const startMs = Date.now();
  const stats = {
    ergebnisse: {} as Record<string, unknown>,
    hasMore: false,
    backfillOffen: false,
    fehler: [] as string[],
    berechnet: false,
    wrapped: false,
  };

  try {
    const r = await bridgeFetch<{ hasMore?: boolean; backfillOffen?: boolean; ergebnisse?: Record<string, unknown> }>(
      "/api/bridge/sync",
      {
        method: "POST",
        body: { typen: alleSyncTypen(), fristS: CRON_FRIST_S },
        // Bricht nur das Warten ab; die Bridge schreibt ihren Stand trotzdem fertig
        timeoutMs: (CRON_FRIST_S + 14) * 1000,
      }
    );
    stats.ergebnisse = r.ergebnisse ?? {};
    stats.hasMore = Boolean(r.hasMore);
    stats.backfillOffen = Boolean(r.backfillOffen);
  } catch (e) {
    // Nur Meldung/Code, keine Werte (Schlaf und Gewicht sind sensibel)
    stats.fehler.push(`Sync: ${e instanceof Error ? e.message : String(e)}`);
  }

  try {
    // Nur die verbleibende Zeit (60-s-Grenze), Plan-Schritte brauchen danach noch einige Sekunden
    await recomputeAll({ fristMs: Math.max(8_000, 50_000 - (Date.now() - startMs)) });
    stats.berechnet = true;
  } catch (e) {
    stats.fehler.push(`Neuberechnung: ${e instanceof Error ? e.message : String(e)}`);
  }

  // Restwoche nach dem Sync neu bewerten (flexible Tage, Readiness, Verpasstes)
  // und danach an die tatsächliche Belastung anpassen (spontane Einheiten etc.)
  await bewerteWocheNeu().catch(() => {});
  await passePlanAn().catch(() => {});

  // Garmin Wrapped der laufenden Saison vorberechnen (nur bei geänderten Daten;
  // sonst greift der Cache). Fehlt die Zeit, rechnet das erste Öffnen.
  if (feature("wrapped") && Date.now() - startMs < WRAPPED_BIS_MS) {
    try {
      stats.wrapped = (await aktualisiereWrapped({ bestzeitenBudgetMs: 6_000 })) != null;
    } catch {
      stats.fehler.push("Wrapped: Vorberechnung fehlgeschlagen");
    }
  }

  // Sonntagabend (Cron läuft Mo 05:00 UTC → plant die angebrochene Woche);
  // zusätzlich: sonntags generiert der Cron die Folgewoche.
  const heute = new Date();
  if (heute.getDay() === 0 || heute.getDay() === 1) {
    await generiereUndSpeichereWoche().catch(() => {});
  }

  return NextResponse.json({ ok: stats.fehler.length === 0, dauerMs: Date.now() - startMs, ...stats });
}
