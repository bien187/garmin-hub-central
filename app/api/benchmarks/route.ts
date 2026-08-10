import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb, tables } from "@/lib/db";
import { BENCHMARK_DEFS, BenchmarkTyp, istPlausibel } from "@/lib/benchmarks";
import { heuteIso } from "@/lib/format";

/** GET /api/benchmarks — alle manuell erfassten Messwerte, neueste zuerst */
export async function GET() {
  const db = getDb();
  const rows = await db
    .select()
    .from(tables.benchmarks)
    .orderBy(desc(tables.benchmarks.datum));
  return NextResponse.json({ benchmarks: rows });
}

/** POST /api/benchmarks — Messwert erfassen */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const typ = body?.typ as BenchmarkTyp;
  const wert = Number(body?.wert);

  if (!BENCHMARK_DEFS[typ]) {
    return NextResponse.json({ error: "Unbekannter Messwert-Typ" }, { status: 400 });
  }
  if (!istPlausibel(typ, wert)) {
    return NextResponse.json({ error: "Wert ausserhalb des plausiblen Bereichs" }, { status: 400 });
  }

  const datum =
    typeof body?.datum === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.datum)
      ? body.datum
      : heuteIso();

  const db = getDb();
  await db.insert(tables.benchmarks).values({
    id: randomUUID(),
    datum,
    typ,
    wert,
    notiz: typeof body?.notiz === "string" ? body.notiz.slice(0, 500) : null,
  });

  const rows = await db
    .select()
    .from(tables.benchmarks)
    .orderBy(desc(tables.benchmarks.datum));
  return NextResponse.json({ ok: true, benchmarks: rows });
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id fehlt" }, { status: 400 });
  const db = getDb();
  await db.delete(tables.benchmarks).where(eq(tables.benchmarks.id, id));
  return NextResponse.json({ ok: true });
}
