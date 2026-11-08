import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { generiereUndSpeichereWoche } from '@/lib/server/plan-service';
import { addTage, heuteIso, montagVon } from '@/lib/format';
import { istEpTag } from '@/lib/ep/konstanten';
import { istGymTag } from '@/lib/engine/verfuegbarkeit';
import { requireSession } from '@/lib/api';

export const maxDuration = 60;
const schema = z.object({
  wochenstart: z.iso.date().optional(),
  /** ältere API: gesperrte Tage (= 0 Min) */
  nichtVerfuegbar: z.array(z.iso.date()).max(7).optional(),
  /** verfügbare Minuten je Tag der Woche (0 = keine Zeit) */
  zeitfenster: z.record(z.iso.date(), z.number().int().min(0).max(240)).optional(),
});
export async function POST(req: NextRequest) {
  const nichtAuth = await requireSession();
  if (nichtAuth) return nichtAuth;
  const body = schema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({error:'Ungültige Planungsdaten.'},{status:400});
  const montag = montagVon(body.data.wochenstart ?? heuteIso());
  const ausserhalb = (d: string) => d < montag || d > addTage(montag, 6);
  const sperren = body.data.nichtVerfuegbar;
  const fenster = body.data.zeitfenster;
  // Feste Gym-Tage (falls konfiguriert) und EP-Tage lassen sich nicht sperren
  const fix = (d: string) => ausserhalb(d) || istEpTag(d) || istGymTag(d);
  if (sperren?.some(fix) || (fenster && Object.keys(fenster).some(fix))) {
    return NextResponse.json({error: istGymTag(montag) || sperren?.some(istGymTag) ? 'Nur freie Tage dieser Woche können gesperrt werden.' : 'Nur Tage dieser Woche (ohne EP-Tage) können angepasst werden.'},{status:400});
  }
  try {
    const plan = await generiereUndSpeichereWoche(montag, sperren, fenster);
    return NextResponse.json({ok:true, plan});
  } catch (e) {
    const bekannt = e instanceof Error && e.message.startsWith('Bitte die Einheiten');
    return NextResponse.json({error: bekannt ? (e as Error).message : 'Plan konnte nicht gespeichert werden. Bitte erneut versuchen.'},{status:bekannt ? 409 : 500});
  }
}
