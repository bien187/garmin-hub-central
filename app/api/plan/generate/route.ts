import { NextRequest, NextResponse } from "next/server";
import { istMigrationsFehler, migrationAusstehend } from "@/lib/api";
import { generiereUndSpeichereWoche } from "@/lib/server/plan-service";

export const maxDuration = 60;

/** POST /api/plan/generate — Woche (neu) generieren */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  try {
    const plan = await generiereUndSpeichereWoche(body?.wochenstart);
    return NextResponse.json({ ok: true, plan });
  } catch (e) {
    if (istMigrationsFehler(e)) return migrationAusstehend();
    throw e;
  }
}
