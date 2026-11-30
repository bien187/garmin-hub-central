/**
 * RS-Trainingssystem (Joël, features.rsTrainingssystem) — übernommen aus
 * bien187/garmin-hub-joel (lib/engine/beschwerden.ts, Stand 2b0cf79), inhaltlich unverändert.
 */
/**
 * Beschwerde-Erfassung — client-sichere Konstanten + Validierung.
 *
 * Joël: beidseitiger Plattfuss (rechts stärker), muskelkaterähnliche
 * Beschwerden seitlich am Schienbein bzw. Fussrücken/Fussgelenk 1–3 Tage
 * nach dem Joggen, 2–4 Tage anhaltend. Gelenke teils überbeweglich.
 */
import { z } from "zod";

export const LOKALISATIONEN = [
  { id: "schienbein_vorne", label: "Schienbein vorne" },
  { id: "schienbein_innen", label: "Schienbein innen" },
  { id: "schienbein_aussen", label: "Schienbein aussen" },
  { id: "fussruecken", label: "Fussrücken" },
  { id: "fusssohle", label: "Fusssohle" },
  { id: "ferse", label: "Ferse" },
  { id: "innenknoechel", label: "Innenknöchel" },
  { id: "aussenknoechel", label: "Aussenknöchel" },
  { id: "knie", label: "Knie" },
  { id: "huefte", label: "Hüfte" },
  { id: "ruecken", label: "Rücken" },
  { id: "sonstiges", label: "Sonstiges" },
] as const;

export type Lokalisation = (typeof LOKALISATIONEN)[number]["id"];

export const SEITEN = [
  { id: "links", label: "Links" },
  { id: "rechts", label: "Rechts" },
  { id: "beide", label: "Beide" },
] as const;

export const ARTEN = [
  { id: "muskelkater", label: "Muskelkaterähnlich" },
  { id: "ziehen", label: "Ziehen" },
  { id: "stechen", label: "Stechen" },
  { id: "druck", label: "Druckschmerz" },
  { id: "steifheit", label: "Steifheit" },
  { id: "sonstiges", label: "Sonstiges" },
] as const;

/**
 * Warnsignale: bei jedem davon keine weitere Lauf-/Marschsteigerung und
 * Hinweis auf medizinische Abklärung (die App stellt keine Diagnose).
 */
export const WARNSIGNALE = [
  { id: "zunehmend", label: "Wird von Tag zu Tag stärker" },
  { id: "gangbild", label: "Verändertes Gangbild / Humpeln" },
  { id: "schwellung", label: "Sichtbare Schwellung" },
  { id: "knochenschmerz", label: "Punktueller Schmerz direkt am Knochen" },
  { id: "nachts", label: "Schmerz in Ruhe oder nachts" },
] as const;

export type Warnsignal = (typeof WARNSIGNALE)[number]["id"];

export const ALLTAG = [
  { wert: 0, label: "Keine" },
  { wert: 1, label: "Leicht spürbar" },
  { wert: 2, label: "Stört im Alltag" },
  { wert: 3, label: "Schränkt stark ein" },
] as const;

export const TRAINING_AUSWIRKUNG = [
  { id: "keine", label: "Keine" },
  { id: "reduziert", label: "Training reduziert" },
  { id: "ausgefallen", label: "Training ausgefallen" },
] as const;

const ids = <T extends readonly { id: string }[]>(liste: T) =>
  liste.map((x) => x.id) as [T[number]["id"], ...T[number]["id"][]];

export const BeschwerdeSchema = z
  .object({
    zeitpunkt: z.string().datetime({ offset: true }),
    intensitaet: z.number().int().min(0).max(10),
    lokalisation: z.enum(ids(LOKALISATIONEN)),
    seite: z.enum(ids(SEITEN)),
    art: z.enum(ids(ARTEN)),
    dauerTage: z.number().min(0).max(60).nullable().optional(),
    alltag: z.number().int().min(0).max(3).default(0),
    trainingAuswirkung: z.enum(ids(TRAINING_AUSWIRKUNG)).default("keine"),
    warnsignale: z.array(z.enum(ids(WARNSIGNALE))).default([]),
    notiz: z.string().max(1000).nullable().optional(),
  })
  .strict();

export type BeschwerdeEingabe = z.infer<typeof BeschwerdeSchema>;

export function lokalisationLabel(id: string): string {
  return LOKALISATIONEN.find((l) => l.id === id)?.label ?? id;
}

export function seiteLabel(id: string): string {
  return SEITEN.find((s) => s.id === id)?.label ?? id;
}

export function artLabel(id: string): string {
  return ARTEN.find((a) => a.id === id)?.label ?? id;
}

export function warnsignalLabel(id: string): string {
  return WARNSIGNALE.find((w) => w.id === id)?.label ?? id;
}

/** Lauf-/Marschbezogene Lokalisationen (Fuss, Schienbein, Knöchel) */
export function istLaufRelevant(lokalisation: string): boolean {
  return (
    lokalisation.startsWith("schienbein") ||
    lokalisation.startsWith("fuss") ||
    lokalisation.endsWith("knoechel") ||
    lokalisation === "ferse" ||
    lokalisation === "knie"
  );
}
