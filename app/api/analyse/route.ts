import { NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { nurMitFeature } from "@/lib/feature-route";
import { ladeLeistungsanalyse } from "@/lib/server/analyse-service";

export const dynamic = "force-dynamic";

/** GET /api/analyse — Leistungsanalyse für die EP-Vorbereitung (nur mit Session) */
export async function GET() {
  const aus = nurMitFeature("leistungsanalyse");
  if (aus) return aus;
  const nichtAuth = await requireSession();
  if (nichtAuth) return nichtAuth;
  try {
    return NextResponse.json(await ladeLeistungsanalyse());
  } catch {
    // Gesundheitsdaten sind sensibel: keine Werte in Fehlermeldungen
    return NextResponse.json({ error: "Analyse nicht verfügbar." }, { status: 500 });
  }
}
