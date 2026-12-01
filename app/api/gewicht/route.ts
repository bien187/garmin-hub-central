import { nurMitFeature } from "@/lib/feature-route";
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { ladeGewicht } from "@/lib/server/gewicht-service";

export const dynamic = "force-dynamic";

/** GET /api/gewicht — Messungen mit Messqualität, Trend und Körperzusammensetzung */
export async function GET() {
  const aus = nurMitFeature("gewicht");
  if (aus) return aus;
  const nichtAuth = await requireSession();
  if (nichtAuth) return nichtAuth;
  return NextResponse.json(await ladeGewicht());
}
