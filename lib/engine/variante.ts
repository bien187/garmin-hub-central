/**
 * Welche Trainingslogik diese Instanz nutzt — aus der Athletenkonfiguration.
 * Client-sicher. Engine-Code verzweigt NUR über diese Helfer, nie über die
 * Athleten-ID: so bleibt jede Variante für jeden Athleten wählbar.
 */
import { athlet } from "@/config/athlet";

export const GENERATOR = athlet.training.generator;
/** Körpergewichts-Variante (flexible Tage, ≤ maxEinheitMin, keine Geräte) */
export const BODYWEIGHT = GENERATOR === "ep-bodyweight";
/** Höchstdauer einer Einheit (Minuten), null = unbegrenzt */
export const MAX_EINHEIT = athlet.training.maxEinheitMin;

/** Wert je Variante: Gym-Generatoren (ep-gym, rs-gym) bzw. Bodyweight */
export function jeVariante<T>(gym: T, bodyweight: T): T {
  return BODYWEIGHT ? bodyweight : gym;
}
