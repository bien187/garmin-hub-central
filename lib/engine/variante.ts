/**
 * Welche Trainingslogik diese Instanz nutzt — aus der Athletenkonfiguration.
 * Client-sicher. Engine-Code verzweigt NUR über diese Helfer, nie über die
 * Athleten-ID: so bleibt jede Variante für jeden Athleten wählbar.
 */
import { athlet } from "@/config/athlet";

export const GENERATOR = athlet.training.generator;
/** Zielplan-Familie (EP/RS mit Zieltermin: Jere, Joël) statt Bens fitness-block */
export const ZIELPLAN = GENERATOR !== "fitness-block";
/** RS-Trainingssystem (rs-gym, Joël): eigene Planung über lib/server/rs-plan-service.ts */
export const RS_PLAN = GENERATOR === "rs-gym";
/** Körpergewichts-Variante (flexible Tage, ≤ maxEinheitMin, keine Geräte) */
export const BODYWEIGHT = GENERATOR === "ep-bodyweight";
/** Höchstdauer einer Einheit (Minuten), null = unbegrenzt */
export const MAX_EINHEIT = athlet.training.maxEinheitMin;

/** Wert je Zielplan-Variante: Gym (rs-gym) bzw. Bodyweight (ep-bodyweight) */
export function jeVariante<T>(gym: T, bodyweight: T): T {
  return BODYWEIGHT ? bodyweight : gym;
}
