/**
 * Body-Map-Einstellungen für den Athleten dieser Instanz.
 * Client-sicher; die Engine-Funktionen bekommen sie als Parameter.
 */
import { athlet } from "@/config/athlet";
import { kalibrierungAus } from "./muscle";
import { BODYWEIGHT } from "./variante";

/** Kalibrierung aus der Konfiguration (`koerper`) */
export const MUSKEL_KALIBRIERUNG = kalibrierungAus(athlet.koerper);

/**
 * Darf die geplante Einheit einspringen, wenn Garmin keine brauchbaren Sätze
 * liefert? Nur im Bodyweight-Plan (Jere: Plan-Übungen statt Garmin-Übungen).
 * Sonst zählt allein, was Garmin aufzeichnet — die Übungen, wie sie in Garmin
 * Connect eingetragen sind, bzw. die Sportart; Planvorgaben nie (RS-Plan, Joël).
 */
export const MUSKELN_AUS_PLAN = BODYWEIGHT;
