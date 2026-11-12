import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, tables } from "@/lib/db";
import { istMigrationsFehler, migrationAusstehend, parseBody, requireSession } from "@/lib/api";
import { PlanEinheit } from "@/lib/engine/plan";
import { ersetzeEinheit } from "@/lib/server/plan-service";

const Schema = z.object({ entscheidung: z.enum(["annehmen", "ablehnen"]) }).strict();

/**
 * POST /api/vorschlaege/[id] — Vorschlag annehmen oder ablehnen.
 * Nur hier (und über die manuell gewählte Alternative) wird eine geplante
 * Einheit ersetzt: immer durch eine ausdrückliche Entscheidung des Benutzers.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const unauth = await requireSession();
  if (unauth) return unauth;
  const { id } = await ctx.params;
  const { data, error } = await parseBody(req, Schema);
  if (error) return error;

  const db = getDb();
  try {
    const [v] = await db.select().from(tables.planVorschlaege).where(eq(tables.planVorschlaege.id, id));
    if (!v) return NextResponse.json({ error: "Vorschlag nicht gefunden" }, { status: 404 });
    if (v.status !== "offen") {
      return NextResponse.json({ error: "Über diesen Vorschlag wurde bereits entschieden" }, { status: 409 });
    }

    if (data.entscheidung === "ablehnen") {
      await db
        .update(tables.planVorschlaege)
        .set({ status: "abgelehnt", entschiedenAm: new Date() })
        .where(eq(tables.planVorschlaege.id, id));
      return NextResponse.json({ ok: true, status: "abgelehnt" });
    }

    let neuId: string;
    try {
      neuId = (await ersetzeEinheit(v.plannedWorkoutId, v.ersatz as PlanEinheit)).neuId;
    } catch (err) {
      if (istMigrationsFehler(err)) throw err;
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Die Einheit konnte nicht ersetzt werden" },
        { status: 409 }
      );
    }
    await db
      .update(tables.planVorschlaege)
      .set({ status: "angenommen", entschiedenAm: new Date() })
      .where(eq(tables.planVorschlaege.id, id));
    return NextResponse.json({ ok: true, status: "angenommen", neuId });
  } catch (e) {
    if (istMigrationsFehler(e)) return migrationAusstehend();
    throw e;
  }
}
