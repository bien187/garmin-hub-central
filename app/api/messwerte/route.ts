import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb, tables } from "@/lib/db";
import { BENCHMARK_DEFS, BenchmarkTyp, istPlausibel } from "@/lib/rs-messwerte";
import { heuteIso } from "@/lib/format";
import { requireSession } from "@/lib/api";
import { nurMitFeature } from "@/lib/feature-route";

/** Nur mit features.rsMesswerte (Joël); Session zusätzlich zur Middleware */
async function zugang() {
  return nurMitFeature("rsMesswerte") ?? (await requireSession());
}

/** GET /api/messwerte — alle manuell erfassten Messwerte, neueste zuerst */
export async function GET() {
  const kein = await zugang();
  if (kein) return kein;
  const db = getDb();
  const rows = await db
    .select()
    .from(tables.rsMesswerte)
    .orderBy(desc(tables.rsMesswerte.datum));
  return NextResponse.json({ benchmarks: rows });
}

/** POST /api/messwerte — Messwert erfassen */
export async function POST(req: NextRequest) {
  const kein = await zugang();
  if (kein) return kein;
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
  await db.insert(tables.rsMesswerte).values({
    id: randomUUID(),
    datum,
    typ,
    wert,
    notiz: typeof body?.notiz === "string" ? body.notiz.slice(0, 500) : null,
  });

  const rows = await db
    .select()
    .from(tables.rsMesswerte)
    .orderBy(desc(tables.rsMesswerte.datum));
  return NextResponse.json({ ok: true, benchmarks: rows });
}

export async function DELETE(req: NextRequest) {
  const kein = await zugang();
  if (kein) return kein;
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id fehlt" }, { status: 400 });
  const db = getDb();
  await db.delete(tables.rsMesswerte).where(eq(tables.rsMesswerte.id, id));
  return NextResponse.json({ ok: true });
}
