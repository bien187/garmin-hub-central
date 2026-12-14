/**
 * RS-Trainingssystem (Joël): geplante Einheiten → Übungen für die Body-Map.
 *
 * Wird genutzt, wenn eine Garmin-Aktivität einer geplanten Einheit
 * zugeordnet ist: als Ersatz, wenn Garmin keine brauchbaren Sätze liefert,
 * und als Profil für Sätze ohne erkannte Übung. Bestehende Übungen zählen
 * mit Joëls gewohnten Arbeitssätzen (im Plan steht „wie gewohnt", 0 Sätze);
 * abgesetzte Übungen aus älteren Plänen zählen als ihr Nachfolger.
 */
import type { PlanUebung } from "../muscle";
import type { WorkoutStruktur } from "@/lib/garmin/workout-types";
import { uebung } from "./uebungen";

/** Halteübungen im Mobility-/Rumpf-Block: halber harter Satz */
const HALTE_FAKTOR = 0.5;

/**
 * Abgesetzte Übungen in bereits gespeicherten Plänen → was Joël heute
 * stattdessen macht (Fragebogen 14.12.2026: Latzug statt Klimmzüge,
 * Rudern eng/breit statt Reverse Fly).
 */
const NACHFOLGER: Record<string, string[]> = {
  klimmzuege_band: ["latzug_kabel"],
  reverse_fly_maschine: ["rudern_eng", "rudern_breit"],
};

export function planUebungenRs(struktur: Pick<WorkoutStruktur, "uebungen"> | null | undefined): PlanUebung[] {
  const ergebnis: PlanUebung[] = [];
  const geplant = (struktur?.uebungen ?? []).map((u) => u.uebungId).filter((id): id is string => !!id);
  const liste = (struktur?.uebungen ?? []).flatMap((u) => {
    const nachfolger = u.uebungId ? NACHFOLGER[u.uebungId] : undefined;
    if (!nachfolger) return [u];
    // Nachfolger nur, wenn der Plan sie nicht schon enthält
    return nachfolger.filter((id) => !geplant.includes(id)).map((id) => ({ ...u, uebungId: id, saetze: 0 }));
  });
  for (const u of liste) {
    const def = u.uebungId ? uebung(u.uebungId) : undefined;
    if (!def || def.abgesetzt) continue;
    if (def.muskeln) {
      const saetze = def.kategorie === "bestehend" ? (def.gewohnteSaetze ?? 2) : u.saetze || def.dosis?.saetze || 1;
      ergebnis.push({ saetze, haupt: def.muskeln.haupt, neben: def.muskeln.neben });
    } else if (def.kategorie === "rumpf" && def.muskelgruppen.length > 0) {
      const [haupt, ...neben] = def.muskelgruppen;
      ergebnis.push({ saetze: u.saetze || def.dosis?.saetze || 1, haupt: [haupt], neben, faktor: HALTE_FAKTOR });
    }
  }
  return ergebnis;
}
