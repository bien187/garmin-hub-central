import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getDb, tables } from "@/lib/db";
import { istMigrationsFehler, migrationAusstehend, parseBody, requireSession } from "@/lib/api";
import { BENCHMARK_DEFS, BenchmarkTyp, istPlausibel, TAGESWERT_TYPEN } from "@/lib/benchmarks";
import { heuteIso, lokalDatum } from "@/lib/format";

type Zeile = typeof tables.benchmarks.$inferSelect;

/**
 * Alle Messwerte, neueste zuerst. Vor der Migration fehlt `erfasst_am` —
 * dann werden die alten Spalten gelesen, damit die Seite nutzbar bleibt.
 */
async function ladeZeilen(typen?: string[]): Promise<Zeile[]> {
  const db = getDb();
  const filter = typen?.length ? inArray(tables.benchmarks.typ, typen) : undefined;
  try {
    const rows = await db.select().from(tables.benchmarks).where(filter).orderBy(desc(tables.benchmarks.datum));
    return rows.sort(
      (a, b) =>
        b.datum.localeCompare(a.datum) || (b.erfasstAm?.getTime() ?? 0) - (a.erfasstAm?.getTime() ?? 0)
    );
  } catch (e) {
    if (!istMigrationsFehler(e)) throw e;
    const rows = await db
      .select({
        id: tables.benchmarks.id,
        datum: tables.benchmarks.datum,
        typ: tables.benchmarks.typ,
        wert: tables.benchmarks.wert,
        notiz: tables.benchmarks.notiz,
      })
      .from(tables.benchmarks)
      .where(filter)
      .orderBy(desc(tables.benchmarks.datum));
    return rows.map((r) => ({ ...r, erfasstAm: null }));
  }
}

function typenAus(req: NextRequest): string[] | undefined {
  const typ = req.nextUrl.searchParams.get("typ");
  return typ ? typ.split(",").filter((t) => t in BENCHMARK_DEFS) : undefined;
}

/** GET /api/benchmarks[?typ=gewicht,kalorien] — manuell erfasste Messwerte, neueste zuerst */
export async function GET(req: NextRequest) {
  const unauth = await requireSession();
  if (unauth) return unauth;
  return NextResponse.json({ benchmarks: await ladeZeilen(typenAus(req)) });
}

const ZeitSchema = z.string().datetime({ offset: true });

/** POST /api/benchmarks — Messwert erfassen (optional mit Zeitpunkt) */
export async function POST(req: NextRequest) {
  const unauth = await requireSession();
  if (unauth) return unauth;

  const body = await req.json().catch(() => null);
  const typ = body?.typ as BenchmarkTyp;
  const wert = Number(body?.wert);

  if (!BENCHMARK_DEFS[typ]) {
    return NextResponse.json({ error: "Unbekannter Messwert-Typ" }, { status: 400 });
  }
  if (!istPlausibel(typ, wert)) {
    return NextResponse.json({ error: "Wert ausserhalb des plausiblen Bereichs" }, { status: 400 });
  }

  // Zeitpunkt der Messung: der Kalendertag richtet sich nach Schweizer Zeit
  let erfasstAm: Date | null = null;
  if (body?.erfasstAm != null) {
    const zeit = ZeitSchema.safeParse(body.erfasstAm);
    if (!zeit.success) return NextResponse.json({ error: "Ungültiger Zeitpunkt" }, { status: 400 });
    erfasstAm = new Date(zeit.data);
    if (erfasstAm.getTime() > Date.now() + 5 * 60_000) {
      return NextResponse.json({ error: "Der Zeitpunkt liegt in der Zukunft" }, { status: 400 });
    }
  }
  const datum = erfasstAm
    ? lokalDatum(erfasstAm)
    : typeof body?.datum === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.datum)
      ? body.datum
      : heuteIso();
  if (datum > heuteIso()) {
    return NextResponse.json({ error: "Das Datum liegt in der Zukunft" }, { status: 400 });
  }

  const db = getDb();
  try {
    // Tageswerte (Kalorien, Protein): ein Wert pro Tag — erneutes Erfassen ersetzt
    if (TAGESWERT_TYPEN.includes(typ)) {
      await db
        .delete(tables.benchmarks)
        .where(and(eq(tables.benchmarks.typ, typ), eq(tables.benchmarks.datum, datum)));
    }
    await db.insert(tables.benchmarks).values({
      id: randomUUID(),
      datum,
      typ,
      wert,
      notiz: typeof body?.notiz === "string" && body.notiz.trim() ? body.notiz.trim().slice(0, 500) : null,
      erfasstAm,
    });
  } catch (e) {
    if (istMigrationsFehler(e)) return migrationAusstehend();
    throw e;
  }

  return NextResponse.json({ ok: true, benchmarks: await ladeZeilen(typenAus(req)) });
}

const PatchSchema = z.object({
  id: z.string().min(1),
  wert: z.number().optional(),
  erfasstAm: ZeitSchema.optional(),
  notiz: z.string().max(500).nullable().optional(),
});

/** PATCH /api/benchmarks — Messwert korrigieren (Wert, Zeitpunkt, Notiz) */
export async function PATCH(req: NextRequest) {
  const unauth = await requireSession();
  if (unauth) return unauth;
  const { data, error } = await parseBody(req, PatchSchema);
  if (error) return error;

  const db = getDb();
  try {
    const [zeile] = await db
      .select({ typ: tables.benchmarks.typ })
      .from(tables.benchmarks)
      .where(eq(tables.benchmarks.id, data.id));
    if (!zeile) return NextResponse.json({ error: "Eintrag nicht gefunden" }, { status: 404 });

    const set: Partial<typeof tables.benchmarks.$inferInsert> = {};
    if (data.wert != null) {
      if (!istPlausibel(zeile.typ as BenchmarkTyp, data.wert)) {
        return NextResponse.json({ error: "Wert ausserhalb des plausiblen Bereichs" }, { status: 400 });
      }
      set.wert = data.wert;
    }
    if (data.erfasstAm) {
      const zeit = new Date(data.erfasstAm);
      if (zeit.getTime() > Date.now() + 5 * 60_000) {
        return NextResponse.json({ error: "Der Zeitpunkt liegt in der Zukunft" }, { status: 400 });
      }
      set.erfasstAm = zeit;
      set.datum = lokalDatum(zeit);
    }
    if (data.notiz !== undefined) set.notiz = data.notiz?.trim() || null;
    if (Object.keys(set).length === 0) {
      return NextResponse.json({ error: "Nichts zu ändern" }, { status: 400 });
    }
    await db.update(tables.benchmarks).set(set).where(eq(tables.benchmarks.id, data.id));
  } catch (e) {
    if (istMigrationsFehler(e)) return migrationAusstehend();
    throw e;
  }
  return NextResponse.json({ ok: true, benchmarks: await ladeZeilen(typenAus(req)) });
}

export async function DELETE(req: NextRequest) {
  const unauth = await requireSession();
  if (unauth) return unauth;
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id fehlt" }, { status: 400 });
  const db = getDb();
  await db.delete(tables.benchmarks).where(eq(tables.benchmarks.id, id));
  return NextResponse.json({ ok: true });
}
