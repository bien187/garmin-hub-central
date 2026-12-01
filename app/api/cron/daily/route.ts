import { feature } from "@/config/athlet";
import { NextRequest, NextResponse } from "next/server";
import { bridgeFetch } from "@/lib/garmin/bridge";
import { recomputeAll } from "@/lib/server/compute";
import { bewerteWocheNeu, generiereUndSpeichereWoche, passePlanAn } from "@/lib/server/plan-service";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** Ende der Sync-Phase; der Rest der 60 s gehört Neuberechnung und Plan */
const SYNC_ENDE_MS = 32_000;
/** Kürzer lohnt sich kein neuer Bridge-Aufruf (Login + Garmin-Requests) */
const MIN_REST_MS = 4_000;

/**
 * GET /api/cron/daily — täglicher Auto-Sync (Vercel Cron, 05:00 UTC; auf
 * Hobby feuert er irgendwann in dieser Stunde). Holt Aktivitäten, Gesundheit
 * und Schlaf, Wägungen und HF-Zonen, rechnet danach alles neu und passt den
 * Plan an — dieselbe Kette wie der Sync-Knopf, nur ohne Schlaf-Backfill.
 *
 * Wichtigstes zuerst, jeder Typ einzeln abgesichert: Ein Fehler bei der Waage
 * verhindert weder die übrigen Daten noch die Neuberechnung. Die Sync-Phase
 * endet nach SYNC_ENDE_MS, damit recomputeAll() sicher innerhalb der 60 s
 * fertig wird; offene Chunks folgen beim nächsten Lauf oder manuellen Sync.
 */
export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization");
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }

  const startMs = Date.now();
  const rest = () => SYNC_ENDE_MS - (Date.now() - startMs);
  const stats = {
    activities: 0,
    health: 0,
    gewicht: 0,
    zonen: 0,
    kraft: 0,
    offen: [] as string[],
    fehler: [] as string[],
    berechnet: false,
  };

  // Wägungen nur mit features.gewicht (Ben)
  // "kraft" (Gym-Bereich) zuletzt: nur Backfill alter Krafttrainings — neue kommen schon mit "activities"
  for (const typ of (["activities", "health", "gewicht", "zonen", "kraft"] as const).filter(
    (t) => (t !== "gewicht" || feature("gewicht")) && (t !== "kraft" || feature("gym"))
  )) {
    let hasMore = true;
    while (hasMore) {
      if (rest() < MIN_REST_MS) {
        stats.offen.push(typ);
        break;
      }
      try {
        const r = await bridgeFetch<{ hasMore: boolean; verarbeitet: number }>("/api/bridge/sync", {
          method: "POST",
          body: { typ },
          // Bricht nur das Warten ab; die Bridge schreibt ihren Chunk trotzdem fertig
          timeoutMs: Math.max(rest(), MIN_REST_MS) + 5_000,
        });
        stats[typ] += r.verarbeitet ?? 0;
        hasMore = Boolean(r.hasMore);
      } catch (e) {
        // Nur Meldung/Code, keine Werte (Schlaf und Gewicht sind sensibel)
        stats.fehler.push(`${typ}: ${e instanceof Error ? e.message : String(e)}`);
        break;
      }
    }
  }

  try {
    await recomputeAll();
    stats.berechnet = true;
  } catch (e) {
    stats.fehler.push(`Neuberechnung: ${e instanceof Error ? e.message : String(e)}`);
  }

  // Restwoche nach dem Sync neu bewerten (flexible Tage, Readiness, Verpasstes)
  // und danach an die tatsächliche Belastung anpassen (spontane Einheiten etc.)
  await bewerteWocheNeu().catch(() => {});
  await passePlanAn().catch(() => {});

  // Sonntagabend (Cron läuft Mo 05:00 UTC → plant die angebrochene Woche);
  // zusätzlich: sonntags generiert der Cron die Folgewoche.
  const heute = new Date();
  if (heute.getDay() === 0 || heute.getDay() === 1) {
    await generiereUndSpeichereWoche().catch(() => {});
  }

  return NextResponse.json({ ok: stats.fehler.length === 0, dauerMs: Date.now() - startMs, ...stats });
}
