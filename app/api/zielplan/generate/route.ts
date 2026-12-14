import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generiereUndSpeichereWoche } from "@/lib/server/plan-service";
import { addTage, heuteIso, montagVon } from "@/lib/format";
import { istEpTag } from "@/lib/ep/konstanten";
import { istGymTag } from "@/lib/engine/generatoren/zielplan-verfuegbarkeit";
import { requireSession } from "@/lib/api";
import { nurZielplan } from "@/lib/feature-route";

export const maxDuration = 60;

const schema = z.object({
  wochenstart: z.iso.date().optional(),
  /** gesperrte Tage (= 0 Min) — Gym-Varianten (Joël) */
  nichtVerfuegbar: z.array(z.iso.date()).max(7).optional(),
  /** verfügbare Minuten je Tag der Woche (0 = keine Zeit) — Bodyweight (Jere) */
  zeitfenster: z.record(z.iso.date(), z.number().int().min(0).max(240)).optional(),
});

/** POST /api/zielplan/generate — Woche (neu) planen, Zielplan-Familie */
export async function POST(req: NextRequest) {
  const aus = nurZielplan();
  if (aus) return aus;
  const nichtAuth = await requireSession();
  if (nichtAuth) return nichtAuth;
  const body = schema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Ungültige Planungsdaten." }, { status: 400 });
  const montag = montagVon(body.data.wochenstart ?? heuteIso());
  const ausserhalb = (d: string) => d < montag || d > addTage(montag, 6);
  // Feste Gym-Tage (falls konfiguriert) und EP-Tage lassen sich nicht sperren
  const fix = (d: string) => ausserhalb(d) || istEpTag(d) || istGymTag(d);
  const sperren = body.data.nichtVerfuegbar;
  const fenster = body.data.zeitfenster;
  if (sperren?.some(fix) || (fenster && Object.keys(fenster).some(fix))) {
    return NextResponse.json(
      { error: "Nur freie Tage dieser Woche (ohne Gym- und EP-Tage) können angepasst werden." },
      { status: 400 }
    );
  }
  try {
    const plan = await generiereUndSpeichereWoche(montag, sperren, fenster);
    return NextResponse.json({ ok: true, plan });
  } catch (e) {
    const bekannt = e instanceof Error && e.message.startsWith("Bitte die Einheiten");
    if (!bekannt) console.error("Woche planen fehlgeschlagen:", e instanceof Error ? e.message : e);
    return NextResponse.json(
      { error: bekannt ? (e as Error).message : "Plan konnte nicht gespeichert werden. Bitte erneut versuchen." },
      { status: bekannt ? 409 : 500 }
    );
  }
}
