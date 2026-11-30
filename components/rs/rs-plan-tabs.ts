/** Plan-Tabs des RS-Trainingssystems (server- und client-sicher, kein "use client") */
export const RS_PLAN_TABS = ["woche", "gewicht", "werte", "generator"] as const;

export function rsPlanStartTab(tab: string | undefined): string {
  return tab && (RS_PLAN_TABS as readonly string[]).includes(tab) ? tab : "woche";
}
