import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, tables } from "@/lib/db";
import { parseBody, requireSession } from "@/lib/api";
import { verschiebeEinheit } from "@/lib/server/plan-service";

const PatchSchema = z
  .object({
    status: z.enum(["geplant", "gepusht", "absolviert", "verpasst", "ersetzt"]).optional(),
    syncToGarmin: z.boolean().optional(),
    /** Einheit auf ein anderes Datum verschieben (ISO) */
    datum: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

/**
 * PATCH /api/plan/[id] — Status ändern, Garmin-Sync-Flag umschalten oder
 * die Einheit verschieben (liefert ggf. eine Kollisionswarnung).
 */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const nichtAuth = await requireSession();
  if (nichtAuth) return nichtAuth;

  const { id } = await ctx.params;
  const { data, error } = await parseBody(req, PatchSchema);
  if (error) return error;

  const patch: { status?: string; syncToGarmin?: boolean } = {};
  if (data.status !== undefined) patch.status = data.status;
  if (typeof data.syncToGarmin === "boolean") patch.syncToGarmin = data.syncToGarmin;
  if (Object.keys(patch).length === 0 && !data.datum) {
    return NextResponse.json({ error: "Nichts zu ändern" }, { status: 400 });
  }

  const db = getDb();
  if (Object.keys(patch).length > 0) {
    await db.update(tables.plannedWorkouts).set(patch).where(eq(tables.plannedWorkouts.id, id));
  }
  let warnung: string | null = null;
  if (data.datum) {
    try {
      warnung = (await verschiebeEinheit(id, data.datum)).warnung;
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : "Verschieben fehlgeschlagen" }, { status: 404 });
    }
  }
  return NextResponse.json({ ok: true, warnung });
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const nichtAuth = await requireSession();
  if (nichtAuth) return nichtAuth;

  const { id } = await ctx.params;
  const db = getDb();
  await db.delete(tables.plannedWorkouts).where(eq(tables.plannedWorkouts.id, id));
  return NextResponse.json({ ok: true });
}
