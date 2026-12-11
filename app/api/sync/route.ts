import { feature } from "@/config/athlet";
import { NextResponse } from "next/server";
import { z } from "zod";
import { bridgeFetch, BridgeError } from "@/lib/garmin/bridge";
import { recomputeAll } from "@/lib/server/compute";
import { bewerteWocheNeu, passePlanAn } from "@/lib/server/plan-service";
import { bereiteSchlafAuf } from "@/lib/server/sleep-service";
import { alleSyncTypen } from "@/lib/server/sync-typen";
import { parseBody, requireSession } from "@/lib/api";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";

export const maxDuration = 60;

const SyncSchema = z.object({
  typ: z.enum(["alle", "activities", "health", "schlaf", "zonen", "gewicht", "finalize"]),
});

/** Nach so langer Laufzeit keine Schlaf-Aufbereitung mehr in diesem Aufruf (60-s-Grenze); den Rest macht finalize */
const AUFBEREITEN_BIS_MS = 45_000;

/**
 * POST /api/sync — Proxy auf die Python-Bridge.
 * Body: { typ: "alle" | "activities" | "health" | "schlaf" | "zonen" | "gewicht" | "finalize" }
 * "alle" = kombinierter Sync: alle Typen in EINEM Bridge-Aufruf (eine Anmeldung,
 * gemeinsame Frist). Antwort: hasMore (aktuelle Daten offen → erneut aufrufen),
 * backfillOffen (nur Historien offen), ergebnisse je Typ.
 * "schlaf" = ein Chunk Schlaf-Backfill (Antwort mit fortschritt {erledigt, gesamt}).
 * "gewicht" = neue Wägungen (Garmin Index S2) + ein Chunk Gewichts-Backfill.
 * Nach "health"/"schlaf" werden die gemeldeten Nächte direkt aufbereitet
 * (Epochen + Zeitreihen). "finalize" stösst die Neuberechnung aller
 * abgeleiteten Daten an.
 */
export async function POST(req: Request) {
  const startMs = Date.now();
  const nichtAuth = await requireSession();
  if (nichtAuth) return nichtAuth;

  // Garmin schonen: grosszügig genug für den Chunk-Backfill, blockt Runaway
  const limit = await rateLimit("sync", { max: 240, windowSec: 600 });
  if (!limit.ok) return tooManyRequests(limit.retryAfterS);

  const { data, error } = await parseBody(req, SyncSchema);
  if (error) return error;
  const { typ } = data;
  // Smart Weight Tracking nur für Athleten mit features.gewicht
  if (typ === "gewicht" && !feature("gewicht")) {
    return NextResponse.json({ error: "Gewichts-Sync ist für diese Instanz nicht aktiv." }, { status: 404 });
  }

  if (typ === "finalize") {
    await recomputeAll();
    // Neue Daten können den Wochenplan überholt haben (spontane Einheit,
    // Ermüdungssprung, Readiness, verpasste Einheit) — Restwoche neu
    // bewerten und danach die laufende Anpassung nachziehen.
    const neuBewertet = await bewerteWocheNeu().catch(() => false);
    const anpassungen = await passePlanAn().catch(() => []);
    return NextResponse.json({
      ok: true,
      typ: "finalize",
      anpassungen: anpassungen.length,
      neuBewertet,
    });
  }

  try {
    const result = await bridgeFetch<{ schlafDaten?: unknown }>("/api/bridge/sync", {
      method: "POST",
      body: typ === "alle" ? { typen: alleSyncTypen() } : { typ },
      ...(typ === "alle" ? { timeoutMs: 57_000 } : {}),
    });
    let schlafAufbereitet = 0;
    const daten = Array.isArray(result.schlafDaten)
      ? result.schlafDaten.filter((d): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d))
      : [];
    if (daten.length && Date.now() - startMs < AUFBEREITEN_BIS_MS) {
      // Fehler hier dürfen den Sync nicht abbrechen; Reste holt recomputeAll()
      const r = await bereiteSchlafAuf(daten, typ === "alle" ? Math.min(daten.length, 10) : daten.length).catch(() => null);
      schlafAufbereitet = r?.aufbereitet ?? 0;
    }
    return NextResponse.json({ ...result, schlafAufbereitet });
  } catch (e) {
    // Garmin war langsam: die Bridge arbeitet weiter und speichert ihren
    // Fortschritt, nur dieser Aufruf hat nicht mehr auf die Antwort gewartet.
    // Kein Fehler — der Sync-Knopf wartet kurz und macht weiter.
    if (e instanceof Error && (e.name === "AbortError" || e.name === "TimeoutError")) {
      return NextResponse.json({ ok: true, verarbeitet: 0, hasMore: true, langsam: true });
    }
    if (e instanceof BridgeError) {
      return NextResponse.json(
        { error: e.message, code: e.code },
        { status: e.status >= 400 && e.status < 500 ? e.status : 502 }
      );
    }
    return NextResponse.json(
      { error: "Bridge nicht erreichbar. Läuft das Deployment auf Vercel?", code: "bridge_unreachable" },
      { status: 502 }
    );
  }
}
