import { NextResponse } from "next/server";
import { feature } from "@/config/athlet";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { heuteIso } from "@/lib/format";
import { wrappedJahr } from "@/lib/engine/wrapped/jahr";
import { ladeStatus, ladeWrapped } from "@/lib/server/wrapped-service";
import { exportFuerPartner } from "@/lib/server/wrapped-vergleich";

export const dynamic = "force-dynamic";

const KEINE_SPEICHERUNG = { "Cache-Control": "no-store" };

/**
 * GET /api/wrapped/export?jahr=JJJJ — Server-zu-Server für die anderen
 * Garmin-Hub-Instanzen. Ohne Session (öffentlicher Pfad in der Middleware),
 * geschützt durch den gemeinsamen Schlüssel WRAPPED_VERGLEICH_SCHLUESSEL.
 * Liefert ausschliesslich den Vergleichsexport (Whitelist) und nur, wenn der
 * Athlet die Werte dieses Jahres freigegeben hat. Gesundheitsdaten,
 * Aktivitätsdetails, GPS und Zugangsdaten sind darin nie enthalten.
 */
export async function GET(req: Request) {
  if (!feature("wrapped")) return NextResponse.json({ error: "Nicht gefunden." }, { status: 404, headers: KEINE_SPEICHERUNG });
  // ohne ?jahr= gibt es keinen Standard: Partner fragen immer ein bestimmtes Jahr an
  const param = new URL(req.url).searchParams.get("jahr") ?? "";
  const jahr = wrappedJahr(param, heuteIso());
  if (jahr == null) {
    return NextResponse.json({ error: "Ungültiges Jahr." }, { status: 400, headers: KEINE_SPEICHERUNG });
  }
  // Schutz gegen Durchprobieren des Schlüssels
  const limit = await rateLimit("wrapped_export", { max: 60, windowSec: 600 }).catch(() => ({ ok: true, retryAfterS: 0 }));
  if (!limit.ok) return tooManyRequests(limit.retryAfterS);

  try {
    const a = await exportFuerPartner(jahr, req.headers.get("authorization"), req.headers.get("if-none-match"), {
      freigabe: async (j) => (await ladeStatus(j)).vergleichFreigegebenAm != null,
      wrapped: (j) => ladeWrapped(j),
    });
    if (a.status === 200) {
      return NextResponse.json(a.daten, { headers: { ...KEINE_SPEICHERUNG, ETag: `"${a.etag}"` } });
    }
    if (a.status === 304) return new NextResponse(null, { status: 304, headers: { ...KEINE_SPEICHERUNG, ETag: `"${a.etag}"` } });
    const text = { 401: "Nicht autorisiert", 403: "Nicht freigegeben", 404: "Nicht gefunden." }[a.status];
    return NextResponse.json({ error: text }, { status: a.status, headers: KEINE_SPEICHERUNG });
  } catch {
    return NextResponse.json({ error: "Export nicht verfügbar." }, { status: 503, headers: KEINE_SPEICHERUNG });
  }
}
