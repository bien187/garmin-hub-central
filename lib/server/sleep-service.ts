import { asc, gte } from "drizzle-orm";
import { getDb, tables } from "@/lib/db";
import { ladeProfil } from "@/lib/profile";
import { addTage, heuteIso } from "@/lib/format";
import {
  analysiereSchlaf,
  type SchlafAnalyse,
  type SchlafHistorieZeile,
  type SchlafPhaseId,
  type SchlafRoh,
} from "@/lib/engine/schlaf";

/**
 * Liest die letzte Nacht + die letzten 30 Tage und übergibt sie an die
 * reine Analyse-Engine. Fehlende Quellfelder bleiben null.
 */
export async function ladeSchlafAnalyse(): Promise<SchlafAnalyse | null> {
  const db = getDb();
  const heute = heuteIso();
  const [profil, rows] = await Promise.all([
    ladeProfil(),
    db
      .select()
      .from(tables.dailyHealth)
      .where(gte(tables.dailyHealth.datum, addTage(heute, -31)))
      .orderBy(asc(tables.dailyHealth.datum)),
  ]);

  const mitSchlaf = rows.filter(
    (r) =>
      r.schlafDauerS != null ||
      r.schlafScore != null ||
      r.tiefschlafS != null ||
      r.remS != null ||
      r.leichtschlafS != null ||
      (r.schlafPhasen?.length ?? 0) > 0
  );
  const letzte = mitSchlaf[mitSchlaf.length - 1];
  if (!letzte) return null;

  const phasen = (letzte.schlafPhasen ?? [])
    .filter(
      (p): p is { von: string; bis: string; phase: SchlafPhaseId } =>
        !!p &&
        typeof p.von === "string" &&
        typeof p.bis === "string" &&
        ["tief", "leicht", "rem", "wach"].includes(p.phase)
    )
    .map((p) => ({ von: p.von, bis: p.bis, phase: p.phase }));

  const roh: SchlafRoh = {
    datum: letzte.datum,
    dauerS: letzte.schlafDauerS ?? null,
    tiefS: letzte.tiefschlafS ?? null,
    leichtS: letzte.leichtschlafS ?? null,
    remS: letzte.remS ?? null,
    wachS: letzte.wachS ?? null,
    einschlafZeit: letzte.schlafStart?.toISOString() ?? null,
    aufwachZeit: letzte.schlafEnde?.toISOString() ?? null,
    score: letzte.schlafScore ?? null,
    hrv: letzte.hrvLetzteNacht ?? null,
    ruheHr: letzte.ruhepuls ?? null,
    atemfrequenz: letzte.atemfrequenz ?? null,
    spo2: letzte.spo2 ?? null,
    phasenSegmente: phasen,
    hrVerlauf: (letzte.schlafHr ?? []).map((p) => ({ t: p.t, hr: p.hr })),
  };

  const historie: SchlafHistorieZeile[] = mitSchlaf.map((r) => ({
    datum: r.datum,
    dauerS: r.schlafDauerS ?? null,
    score: r.schlafScore ?? null,
    hrv: r.hrvLetzteNacht ?? null,
    ruheHr: r.ruhepuls ?? null,
  }));

  return analysiereSchlaf(roh, historie, profil.epDatum, heute);
}
