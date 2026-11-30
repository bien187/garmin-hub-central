import { NextResponse } from "next/server";
import { feature } from "@/config/athlet";
import { ZIELPLAN } from "@/lib/engine/variante";

/**
 * Route nur für Athleten mit eingeschaltetem Feature: sonst 404 (die Route
 * existiert für diese Instanz nicht). Vor der Session-Prüfung aufrufen.
 */
export function nurMitFeature(name: Parameters<typeof feature>[0]): NextResponse | null {
  return feature(name) ? null : NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
}

/** Route nur für die Zielplan-Familie (Jere, Joël): sonst 404 */
export function nurZielplan(): NextResponse | null {
  return ZIELPLAN ? null : NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
}
