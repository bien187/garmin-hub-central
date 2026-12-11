import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, tables } from "@/lib/db";
import { requireSession } from "@/lib/api";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";

const FehlerSchema = z.object({
  nachricht: z.string().min(1).max(500),
  digest: z.string().max(100).optional(),
  ort: z.string().max(40),
  pfad: z.string().max(200),
});

/** So viele App-Fehler bleiben im Protokoll (Einstellungen → Garmin-Verbindung) */
const MAX_EINTRAEGE = 20;

/**
 * POST /api/fehler — App-Fehler aus den Fehlergrenzen (app/error.tsx) ins
 * Protokoll sync_state["client_fehler"]. Nur Fehlertext, Ort und Pfad —
 * keine Trainings- oder Gesundheitswerte.
 */
export async function POST(req: Request) {
  const nichtAuth = await requireSession();
  if (nichtAuth) return nichtAuth;
  const limit = await rateLimit("fehler", { max: 30, windowSec: 600 });
  if (!limit.ok) return tooManyRequests(limit.retryAfterS);

  const roh = await req.json().catch(() => null);
  const geprueft = FehlerSchema.safeParse(roh);
  if (!geprueft.success) return NextResponse.json({ error: "Ungültiger Fehlerbericht" }, { status: 400 });

  const db = getDb();
  const [z] = await db.select({ value: tables.syncState.value }).from(tables.syncState).where(eq(tables.syncState.key, "client_fehler"));
  const bisher = ((z?.value as { eintraege?: unknown[] } | undefined)?.eintraege ?? []).slice(-(MAX_EINTRAEGE - 1));
  const value = { eintraege: [...bisher, { zeit: new Date().toISOString(), ...geprueft.data }] };
  await db
    .insert(tables.syncState)
    .values({ key: "client_fehler", value, aktualisiert: new Date() })
    .onConflictDoUpdate({ target: tables.syncState.key, set: { value, aktualisiert: new Date() } });
  return NextResponse.json({ ok: true });
}
