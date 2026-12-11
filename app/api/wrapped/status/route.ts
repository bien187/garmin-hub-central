import { NextResponse } from "next/server";
import { z } from "zod";
import { istMigrationsFehler, migrationAusstehend, parseBody, requireSession } from "@/lib/api";
import { nurMitFeature } from "@/lib/feature-route";
import { markiereGeoeffnet } from "@/lib/server/wrapped-service";

const Schema = z.object({ jahr: z.number().int().min(2000).max(2100) });

/**
 * POST /api/wrapped/status { jahr } — erster Klick auf „Jetzt starten".
 * Idempotent: erneutes Ansehen ändert den gespeicherten Zeitpunkt nie.
 */
export async function POST(req: Request) {
  const zugang = nurMitFeature("wrapped") ?? (await requireSession());
  if (zugang) return zugang;
  const { data, error } = await parseBody(req, Schema);
  if (error) return error;
  try {
    const neu = await markiereGeoeffnet(data.jahr);
    return NextResponse.json({ ok: true, neu });
  } catch (e) {
    if (istMigrationsFehler(e)) return migrationAusstehend();
    return NextResponse.json({ error: "Status konnte nicht gespeichert werden." }, { status: 500 });
  }
}
