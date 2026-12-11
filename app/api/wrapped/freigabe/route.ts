import { NextResponse } from "next/server";
import { z } from "zod";
import { istMigrationsFehler, migrationAusstehend, parseBody, requireSession } from "@/lib/api";
import { nurMitFeature } from "@/lib/feature-route";
import { setzeFreigabe } from "@/lib/server/wrapped-service";

const Schema = z.object({ jahr: z.number().int().min(2000).max(2100), freigegeben: z.boolean() });

/**
 * POST /api/wrapped/freigabe { jahr, freigegeben } — eigene Jahreswerte
 * (nur freigegebene Sport-Aggregate, nie Gesundheitsdaten) für den Vergleich
 * mit den anderen Athleten freigeben oder zurückziehen.
 */
export async function POST(req: Request) {
  const zugang = nurMitFeature("wrapped") ?? (await requireSession());
  if (zugang) return zugang;
  const { data, error } = await parseBody(req, Schema);
  if (error) return error;
  try {
    await setzeFreigabe(data.jahr, data.freigegeben);
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (istMigrationsFehler(e)) return migrationAusstehend();
    return NextResponse.json({ error: "Freigabe konnte nicht gespeichert werden." }, { status: 500 });
  }
}
