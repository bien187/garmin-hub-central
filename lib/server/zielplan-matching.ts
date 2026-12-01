/**
 * Zuordnung geplanter Einheiten zu Garmin-Aktivitäten — Regeln der
 * Zielplan-Familie (Jere ep-bodyweight, Joël rs-gym). Bens fitness-block
 * nutzt die Regeln in ./compute.ts (matcheGeplanteEinheiten).
 */
import { BODYWEIGHT, GENERATOR } from "@/lib/engine/variante";
import { einheitDauerS } from "@/lib/engine/dauer";
import type { WorkoutStruktur } from "@/lib/garmin/workout-types";

/** Plan-Typen, die einen Lauf erwarten (Struktur ohne `sport`) */
const LAUF_PLAN_TYPEN = ["lauf_z2", "intervalle", "huegel_intervalle", "langer_lauf", "lastlauf", "run_walk", "marsch"];

export interface MatchRegel {
  /**
   * welche Aktivität passt; null = nie automatisch abhaken.
   * gehen/ausdauer/mobility nur im RS-Trainingssystem (rs-gym).
   */
  braucht: "lauf" | "kraft" | "rad" | "gehen" | "ausdauer" | "mobility" | null;
  /** erwartete Dauer für die ±35-%-Toleranz; null = Datum + Sportart genügen */
  erwartetS: number | null;
  /** Aktivitätstag in Schweizer Zeit bestimmen (rs-gym), sonst Serverzeit wie bisher */
  tagZurich?: boolean;
}

/* RS-Trainingssystem (Joël, garmin-hub-joel 83c7852): Plan-Typ → Aktivitätsart */
const RS_LAUF = ["lauf_z2", "run_walk", "langer_lauf", "intervalle"];
const RS_GEHEN = ["wandern", "marsch"];
const RS_AUSDAUER = ["ausdauer_ga", "alternativ"];
const RS_KRAFT = ["kraft_gym", "kraft_core", "beine"];

function rsMatchRegel(p: { typ: string; struktur: unknown }): MatchRegel {
  const braucht: MatchRegel["braucht"] = RS_LAUF.includes(p.typ)
    ? "lauf"
    : RS_GEHEN.includes(p.typ)
      ? "gehen"
      : RS_AUSDAUER.includes(p.typ)
        ? "ausdauer"
        : RS_KRAFT.includes(p.typ)
          ? "kraft"
          : p.typ === "mobility"
            ? "mobility"
            : null;
  if (braucht == null) return { braucht: null, erwartetS: null };
  return { braucht, erwartetS: erwarteteDauerS(p.struktur as WorkoutStruktur | null), tagZurich: true };
}

export function zielplanMatchRegel(p: { typ: string; struktur: unknown }): MatchRegel {
  if (GENERATOR === "rs-gym") return rsMatchRegel(p);
  // EP-Tage, Ruhe und GtG werden nicht automatisch abgehakt oder als verpasst markiert
  if (p.typ === "ruhe" || p.typ === "gtg" || p.typ === "ep") return { braucht: null, erwartetS: null };
  const st = p.struktur as WorkoutStruktur | null;
  const sport = st?.sport;
  // Rennrad: Dauer schwankt naturgemäss stark — Datum + Sportart reichen
  if (sport === "rad") return { braucht: "rad", erwartetS: null };
  // Gym-Variante (rs-gym): Probe-EP enthält den Lastlauf; Bodyweight: Struktur entscheidet
  const lauf = sport ? sport === "laufen" : LAUF_PLAN_TYPEN.includes(p.typ) || (!BODYWEIGHT && p.typ === "probe_ep");
  return { braucht: lauf ? "lauf" : "kraft", erwartetS: erwarteteDauerS(st) };
}

/** Nur Läufe: Bodyweight-Einheiten werden in Garmin oft kürzer/länger aufgezeichnet als geplant */
function erwarteteDauerS(struktur: WorkoutStruktur | null): number | null {
  if (!struktur || !Array.isArray(struktur.schritte)) return null;
  if (BODYWEIGHT) return einheitDauerS(struktur);
  // Gym-Variante: grobe 6:00/km-Annahme für Distanzschritte
  let summe = 0;
  const addiere = (schritte: unknown[]): void => {
    for (const s of schritte as Record<string, unknown>[]) {
      const wdh = typeof s.wiederholungen === "number" ? s.wiederholungen : 1;
      if (Array.isArray(s.schritte)) {
        for (let i = 0; i < wdh; i++) addiere(s.schritte);
      } else if (s.dauerTyp === "zeit" && typeof s.dauerWert === "number") {
        summe += s.dauerWert;
      } else if (s.dauerTyp === "distanz" && typeof s.dauerWert === "number") {
        summe += (s.dauerWert / 1000) * 360;
      }
    }
  };
  addiere(struktur.schritte);
  return summe > 0 ? summe : null;
}
