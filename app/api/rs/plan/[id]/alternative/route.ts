import { NextRequest, NextResponse } from "next/server";
import { rsZugang } from "@/lib/feature-route";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, tables } from "@/lib/db";
import { parseBody } from "@/lib/api";
import { hrZonen, ladeProfil } from "@/lib/profile";
import { alternativeFuer } from "@/lib/engine/generatoren/rs-gym";
import { WorkoutStruktur } from "@/lib/garmin/workout-types";
import { ersetzeEinheit } from "@/lib/server/rs-plan-service";

const Schema = z.object({ art: z.enum(["reduziert", "alternativ", "ruhe"]) }).strict();

/**
 * POST /api/rs/plan/[id]/alternative — eine vom Benutzer gewählte Alternative
 * übernehmen. Das Original bleibt als „ersetzt" in der Historie.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const kein = await rsZugang();
  if (kein) return kein;
  const { id } = await ctx.params;
  const { data, error } = await parseBody(req, Schema);
  if (error) return error;

  const db = getDb();
  const [e] = await db.select().from(tables.plannedWorkouts).where(eq(tables.plannedWorkouts.id, id));
  if (!e) return NextResponse.json({ error: "Einheit nicht gefunden" }, { status: 404 });

  const profil = await ladeProfil();
  const z = hrZonen(profil);
  const ersatz = alternativeFuer(
    {
      datum: e.datum,
      typ: e.typ,
      titel: e.titel,
      dauerMin: e.dauerMin,
      fest: e.fest,
      struktur: e.struktur as WorkoutStruktur | null,
    },
    data.art,
    { z1: z.z1, z2: z.z2, z3: z.z3 }
  );
  if (!ersatz) return NextResponse.json({ error: "Für diese Einheit gibt es keine Alternative" }, { status: 400 });

  try {
    const r = await ersetzeEinheit(id, ersatz);
    return NextResponse.json({ ok: true, neuId: r.neuId });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Ersetzen fehlgeschlagen" }, { status: 409 });
  }
}
