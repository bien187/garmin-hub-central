/**
 * Muskel-Last EINER Aktivität — eine Regel für Muskelstatus, Neuberechnung
 * und Detailseite (rein, client-sicher).
 *
 *  - Krafttraining: Garmin-Sätze, sonst manuelle Vorlage, sonst die
 *    zugeordnete geplante Einheit, sonst (nur echte Krafttrainings) eine
 *    Ganzkörper-Schätzung aus TRIMP. Cardio-/Fitness-Aufzeichnungen ohne
 *    Details bekommen keine erfundene Last.
 *  - Andere Aktivität mit zugeordneter Plan-Einheit mit Übungen (z. B.
 *    Rumpf-Block, als „andere Aktivität" aufgezeichnet): die geplanten Übungen.
 *  - Ausdauer: Profil je Sportart (Laufen, Gehen, Velo, Ski, Schwimmen …).
 *    Unbekannte Sportarten: keine Last (früher galt alles über 500 m als Lauf).
 */
import {
  ausdauerArt,
  lastenAusAusdauer,
  lastenAusPlan,
  lastenKrafteinheit,
  quelleKrafteinheit,
  type KrafteinheitInput,
  type KraftSatz,
  type Lasten,
  type MuskelKalibrierung,
  type MuskelQuelle,
  type PlanUebung,
} from "./muscle";
import { istKraft } from "./sport";

export interface AktivitaetFuerMuskeln {
  typ: string;
  name: string | null;
  distanzM: number | null;
  hmAuf: number | null;
  hmAb: number | null;
  manualMuscleTemplate: string | null;
  trimp: number;
  /** Garmin-Sätze (nur Krafttraining) */
  saetze: KraftSatz[];
  /** Übungen der zugeordneten geplanten Einheit(en) */
  plan: PlanUebung[] | null;
}

/** Lauf/Wanderung mit Zusatzlast (Rucksack/Weste) — erkennbar am Aktivitätsnamen */
export function istMitZusatzlast(name: string | null): boolean {
  const n = (name ?? "").toLowerCase();
  return n.includes("lastlauf") || n.includes("ruck") || n.includes("weste");
}

/** Echtes Krafttraining (nicht Cardio/Fitnessgerät): ohne Details Ganzkörper-Schätzung */
function istEchtesKrafttraining(typ: string): boolean {
  return typ.includes("strength") || typ === "hiit";
}

export function muskelLastenAktivitaet(
  a: AktivitaetFuerMuskeln,
  opts: { koerpergewichtKg: number; kal: MuskelKalibrierung }
): { lasten: Lasten; quelle: MuskelQuelle } {
  const plan = a.plan && a.plan.length > 0 ? a.plan : null;
  if (istKraft(a.typ)) {
    const e: KrafteinheitInput = {
      saetze: a.saetze,
      template: a.manualMuscleTemplate,
      trimp: a.trimp,
      koerpergewichtKg: opts.koerpergewichtKg,
      referenzSaetze: opts.kal.referenzSaetze,
      plan,
      ganzkoerperErsatz: istEchtesKrafttraining(a.typ),
    };
    return { lasten: lastenKrafteinheit(e), quelle: quelleKrafteinheit(e) };
  }
  if (plan) return { lasten: lastenAusPlan(plan, opts.kal.referenzSaetze), quelle: "plan" };
  const art = ausdauerArt(a.typ);
  if (!art) return { lasten: {}, quelle: "keine" };
  const lasten = lastenAusAusdauer(art, {
    trimp: a.trimp,
    hmAuf: a.hmAuf ?? 0,
    hmAb: a.hmAb ?? 0,
    distanzM: a.distanzM ?? 0,
    mitZusatzlast: istMitZusatzlast(a.name),
  });
  return { lasten, quelle: "ausdauer" };
}
