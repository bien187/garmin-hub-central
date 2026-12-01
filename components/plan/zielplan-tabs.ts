import { feature } from "@/config/athlet";

/**
 * Plan-Tabs der Zielplan-Familie (server- und client-sicher, kein "use client").
 * EP-Modul: ein Tab „EP" mit Leistungsanalyse, Benchmarks und Probe-EP
 * (ältere Links ?tab=benchmarks bzw. ?tab=probe landen dort).
 */
export const ZIELPLAN_TABS: readonly string[] = [
  "woche",
  "generator",
  ...(feature("epModul") ? ["ep"] : []),
  ...(feature("rsMesswerte") ? ["werte"] : []),
];

export function zielplanStartTab(tab: string | undefined): string {
  if (tab === "benchmarks" || tab === "probe") tab = "ep";
  return tab && ZIELPLAN_TABS.includes(tab) ? tab : "woche";
}
