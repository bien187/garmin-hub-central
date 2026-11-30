import { feature } from "@/config/athlet";

/** Plan-Tabs der Zielplan-Familie (server- und client-sicher, kein "use client") */
export const ZIELPLAN_TABS: readonly string[] = [
  "woche",
  "generator",
  ...(feature("epModul") ? ["benchmarks", "probe"] : []),
  ...(feature("rsMesswerte") ? ["werte"] : []),
];
