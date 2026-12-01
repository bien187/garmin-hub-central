import { NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { nurMitFeature } from "@/lib/feature-route";
import { ladeDatenSeite } from "@/lib/server/daten-service";

export const dynamic = "force-dynamic";

/** GET /api/daten — Statistiken der Datenseite (nur mit Session) */
export async function GET() {
  const aus = nurMitFeature("datenSeite");
  if (aus) return aus;
  const nichtAuth = await requireSession();
  if (nichtAuth) return nichtAuth;
  try {
    return NextResponse.json(await ladeDatenSeite());
  } catch {
    // Gesundheitsdaten sind sensibel: keine Werte in Fehlermeldungen
    return NextResponse.json({ error: "Daten nicht verfügbar." }, { status: 500 });
  }
}
