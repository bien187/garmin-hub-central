import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, tables } from "@/lib/db";
import { istMigrationsFehler, migrationAusstehend, parseBody, requireSession } from "@/lib/api";
import { BeschwerdeSchema } from "@/lib/engine/beschwerden";

/** PATCH /api/beschwerden/[id] — Beschwerde bearbeiten (z. B. Dauer nachtragen) */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const nichtAuth = await requireSession();
  if (nichtAuth) return nichtAuth;
  const { id } = await ctx.params;
  const { data, error } = await parseBody(req, BeschwerdeSchema);
  if (error) return error;
  const db = getDb();
  try {
    const r = await db
      .update(tables.beschwerden)
      .set({
        zeitpunkt: new Date(data.zeitpunkt),
        intensitaet: data.intensitaet,
        lokalisation: data.lokalisation,
        seite: data.seite,
        art: data.art,
        dauerTage: data.dauerTage ?? null,
        alltag: data.alltag,
        trainingAuswirkung: data.trainingAuswirkung,
        warnsignale: data.warnsignale,
        notiz: data.notiz?.trim() || null,
      })
      .where(eq(tables.beschwerden.id, id))
      .returning({ id: tables.beschwerden.id });
    if (r.length === 0) return NextResponse.json({ error: "Beschwerde nicht gefunden" }, { status: 404 });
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
    await db.delete(tables.beschwerden).where(eq(tables.beschwerden.id, id));
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (istMigrationsFehler(e)) return migrationAusstehend();
    throw e;
  }
}
