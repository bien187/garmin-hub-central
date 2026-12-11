import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, tables } from "@/lib/db";
import { bridgeFetch, BridgeError } from "@/lib/garmin/bridge";

/** Letzte App-Fehler aus /api/fehler (neueste zuerst); Fehler hier nie weiterreichen */
async function appFehler(): Promise<unknown[]> {
  try {
    const [z] = await getDb()
      .select({ value: tables.syncState.value })
      .from(tables.syncState)
      .where(eq(tables.syncState.key, "client_fehler"));
    return [...((z?.value as { eintraege?: unknown[] } | undefined)?.eintraege ?? [])].reverse().slice(0, 5);
  } catch {
    return [];
  }
}

export async function GET() {
  try {
    const [result, fehler] = await Promise.all([bridgeFetch<Record<string, unknown>>("/api/bridge/status"), appFehler()]);
    return NextResponse.json({ ...result, appFehler: fehler });
  } catch (e) {
    if (e instanceof BridgeError) {
      return NextResponse.json({ error: e.message, code: e.code }, { status: 502 });
    }
    return NextResponse.json(
      { error: "Bridge nicht erreichbar (lokal ohne `vercel dev` normal).", code: "bridge_unreachable" },
      { status: 502 }
    );
  }
}
