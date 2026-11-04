import { NextResponse } from "next/server";
import { ladeSchlafAnalyse } from "@/lib/server/sleep-service";

export const dynamic = "force-dynamic";

/** GET /api/sleep — Analyse der letzten Nacht + 7/30-Tage-Vergleich */
export async function GET() {
  try {
    const analyse = await ladeSchlafAnalyse();
    return NextResponse.json({ analyse, aktualisiert: new Date().toISOString() });
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof Error
            ? e.message
            : "Schlafdaten konnten nicht geladen werden.",
      },
      { status: 500 }
    );
  }
}
