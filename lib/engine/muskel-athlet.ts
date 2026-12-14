/**
 * Kalibrierung der Body-Map für den Athleten dieser Instanz (config `koerper`).
 * Client-sicher; die Engine-Funktionen bekommen sie als Parameter.
 */
import { athlet } from "@/config/athlet";
import { kalibrierungAus } from "./muscle";

export const MUSKEL_KALIBRIERUNG = kalibrierungAus(athlet.koerper);
