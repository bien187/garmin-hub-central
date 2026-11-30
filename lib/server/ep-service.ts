import { eq } from "drizzle-orm";
import { getDb, tables } from "@/lib/db";
import { ladeProfil, Profil } from "@/lib/profile";
import { aktuellerEpStand, EpPrognose } from "@/lib/ep/prognose";
import { DisziplinId } from "@/lib/ep/disziplinen";

export interface LaufModell {
  fuenfKmS: number | null;
  anzahlEfforts: number;
  berechnetAm: string;
}

export async function ladeLaufModell(): Promise<LaufModell | null> {
  const db = getDb();
  const rows = await db
    .select()
    .from(tables.appSettings)
    .where(eq(tables.appSettings.key, "lauf_modell"));
  return (rows[0]?.value as LaufModell | undefined) ?? null;
}

/** Lastlauf-Modellwert (20 kg + Stiefel) aus dem aktuellen Lauf-Modell */
export function lastlaufModellSekunden(
  modell: LaufModell | null,
  profil: Profil
): number | null {
  if (!modell?.fuenfKmS) return null;
  return lastlaufPrognose({
    fuenfKmFlachS: modell.fuenfKmS,
    zusatzlastKg: 20,
    mitStiefeln: true,
    zuschlagSproKmPro10kg: profil.lastZuschlagSproKmPro10kg,
    stiefelMalusSproKm: profil.stiefelMalusSproKm,
  });
}

export async function ladeEpPrognose(): Promise<{
  prognose: EpPrognose;
  profil: Profil;
  laufModell: LaufModell | null;
}> {
  const db = getDb();
  const profil = await ladeProfil();
  const benchmarks = await db.select().from(tables.epBenchmarks);
  const laufModell = await ladeLaufModell();
  // Notenanzeige nur mit selbst erfassten Werten: kein Trend, kein Lauf-Modell
  const prognose = aktuellerEpStand(
    benchmarks.map((b) => ({
      datum: b.datum,
      disziplin: b.disziplin as DisziplinId,
      wert: b.wert,
    }))
  );
  return { prognose, profil, laufModell };
}

/**
 * Lastmarsch-Prognose (5 km mit Zusatzlast): Flach-Pace + Zuschlag
 * ~7–10 s/km pro 10 kg + Stiefel-Malus. EP-Modul (Jere).
 */
function lastlaufPrognose(inp: {
  fuenfKmFlachS: number;
  zusatzlastKg: number;
  mitStiefeln: boolean;
  zuschlagSproKmPro10kg: number;
  stiefelMalusSproKm: number;
}): number {
  const basisPace = inp.fuenfKmFlachS / 5;
  const zuschlag =
    (inp.zusatzlastKg / 10) * inp.zuschlagSproKmPro10kg + (inp.mitStiefeln ? inp.stiefelMalusSproKm : 0);
  return (basisPace + zuschlag) * 5;
}
