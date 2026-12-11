import { NextResponse } from "next/server";
import { athlet } from "@/config/athlet";
import { istMigrationsFehler, migrationAusstehend, requireSession } from "@/lib/api";
import { nurMitFeature } from "@/lib/feature-route";
import { heuteIso } from "@/lib/format";
import { wrappedJahr } from "@/lib/engine/wrapped/jahr";
import { baueStory } from "@/lib/engine/wrapped/story";
import { ladeStatus, ladeWrapped } from "@/lib/server/wrapped-service";
import { ladeVergleich } from "@/lib/server/wrapped-vergleich";

// Erste Berechnung eines Jahres (Laufbestzeiten aus den Zeitreihen) kann dauern
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * GET /api/wrapped?jahr=JJJJ — die Story des eigenen Jahresrückblicks
 * (privat: enthält die Gesundheitskarten). Wird erst beim Öffnen des Players
 * geladen, nie mit dem Dashboard.
 */
export async function GET(req: Request) {
  const zugang = nurMitFeature("wrapped") ?? (await requireSession());
  if (zugang) return zugang;
  const jahr = wrappedJahr(new URL(req.url).searchParams.get("jahr"), heuteIso());
  if (jahr == null) return NextResponse.json({ error: "Ungültiges Jahr." }, { status: 400 });
  try {
    const w = await ladeWrapped(jahr);
    if (!w) {
      return NextResponse.json({ error: "Für dieses Jahr gibt es noch zu wenige Aktivitäten." }, { status: 404 });
    }
    const status = await ladeStatus(jahr);
    const vergleich = await ladeVergleich(jahr, w.vergleichExport, status.vergleichFreigegebenAm != null).catch(() => null);
    return NextResponse.json(
      {
        jahr,
        vorlaeufig: w.vorlaeufig,
        bis: w.daten.bis,
        berechnetAm: w.berechnetAm,
        geaendertAm: w.geaendertAm,
        karten: baueStory(w.daten, w.gesundheit, vergleich, athlet.anzeigename),
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (e) {
    if (istMigrationsFehler(e)) return migrationAusstehend();
    // keine Werte in der Meldung (Gesundheitsdaten sind sensibel)
    return NextResponse.json({ error: "Der Jahresrückblick konnte nicht berechnet werden." }, { status: 500 });
  }
}
