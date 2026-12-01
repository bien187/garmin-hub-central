import { NextResponse } from "next/server";
import { feature } from "@/config/athlet";
import { requireSession } from "@/lib/api";
import { RS_PLAN, ZIELPLAN } from "@/lib/engine/variante";

/**
 * Route nur für Athleten mit eingeschaltetem Feature: sonst 404 (die Route
 * existiert für diese Instanz nicht). Vor der Session-Prüfung aufrufen.
 */
export function nurMitFeature(name: Parameters<typeof feature>[0]): NextResponse | null {
  return feature(name) ? null : NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
}

/** Route nur für die Zielplan-Planung (ep-bodyweight, Jere): sonst 404 — rs-gym plant über /api/rs/ */
export function nurZielplan(): NextResponse | null {
  return ZIELPLAN && !RS_PLAN ? null : NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
}

/**
 * RS-Trainingssystem (Joël): Routen unter /api/rs/ nur mit
 * features.rsTrainingssystem (sonst 404), Session zusätzlich zur Middleware.
 */
export async function rsZugang(): Promise<NextResponse | null> {
  return nurMitFeature("rsTrainingssystem") ?? (await requireSession());
}
