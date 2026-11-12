import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, tables } from "@/lib/db";
import { istMigrationsFehler, migrationAusstehend, parseBody, requireSession } from "@/lib/api";
import { antwortenSchema, TagebuchTyp } from "@/lib/engine/tagebuch";

const PatchSchema = z.object({ antworten: z.record(z.string(), z.unknown()) }).strict();

/** PATCH /api/tagebuch/[id] — Antworten nachträglich bearbeiten (z. B. Folgetag nachtragen) */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const nichtAuth = await requireSession();
  if (nichtAuth) return nichtAuth;
  const { id } = await ctx.params;
  const { data, error } = await parseBody(req, PatchSchema);
  if (error) return error;

  const db = getDb();
  const T = tables.trainingsTagebuch;
  try {
    const [eintrag] = await db.select().from(T).where(eq(T.id, id));
    if (!eintrag) return NextResponse.json({ error: "Eintrag nicht gefunden" }, { status: 404 });
    const antworten = antwortenSchema(eintrag.typ as TagebuchTyp).safeParse(data.antworten);
    if (!antworten.success) {
      return NextResponse.json(
        { error: "Bitte alle Pflichtfragen beantworten", details: antworten.error.flatten() },
        { status: 400 }
      );
    }
    await db.update(T).set({ antworten: antworten.data, aktualisiertAm: new Date() }).where(eq(T.id, id));
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (istMigrationsFehler(e)) return migrationAusstehend();
    throw e;
  }
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const nichtAuth = await requireSession();
  if (nichtAuth) return nichtAuth;
  const { id } = await ctx.params;
  const db = getDb();
  try {
    await db.delete(tables.trainingsTagebuch).where(eq(tables.trainingsTagebuch.id, id));
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (istMigrationsFehler(e)) return migrationAusstehend();
    throw e;
  }
}
