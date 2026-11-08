import { NextResponse } from "next/server";
import { feature } from "@/config/athlet";

/**
 * Route nur für Athleten mit eingeschaltetem Feature: sonst 404 (die Route
 * existiert für diese Instanz nicht). Vor der Session-Prüfung aufrufen.
 */
export function nurMitFeature(name: Parameters<typeof feature>[0]): NextResponse | null {
  return feature(name) ? null : NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
}
