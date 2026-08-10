"use client";

import { Flame } from "lucide-react";
import { formatDatum } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface KonsistenzWoche {
  woche: string;
  minuten: number;
}

function stunden(min: number): string {
  return `${Math.round(min / 6) / 10} h`;
}

/**
 * Konsistenz statt Intensität: Wochenvolumen der letzten 12 Wochen gegen das
 * Zeitbudget. Zeigt Lücken, ohne sie zu bewerten — Dranbleiben ist bei
 * diesem Ausgangsniveau der eigentliche Hebel.
 */
export function KonsistenzCard({
  wochen,
  budgetMin,
  streakWochen,
}: {
  wochen: KonsistenzWoche[];
  budgetMin: number;
  streakWochen: number;
}) {
  if (wochen.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        Noch keine Aktivitäten — zuerst synchronisieren.
      </p>
    );
  }

  const maxMin = Math.max(budgetMin, ...wochen.map((w) => w.minuten), 1);
  const aktuelle = wochen[wochen.length - 1];
  const budgetAnteil = (budgetMin / maxMin) * 100;

  return (
    <div className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-dim-foreground">
            Diese Woche
          </div>
          <div className="stat-display text-[28px] leading-none">
            {stunden(aktuelle.minuten)}
            <span className="ml-1.5 text-sm font-normal text-muted-foreground">
              von {stunden(budgetMin)}
            </span>
          </div>
        </div>
        {streakWochen > 0 && (
          <span className="flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.06em] text-primary">
            <Flame className="size-3" />
            {streakWochen} {streakWochen === 1 ? "Woche" : "Wochen"} in Folge
          </span>
        )}
      </div>

      <div className="relative">
        {/* Budget-Linie */}
        <div
          className="pointer-events-none absolute inset-x-0 border-t border-dashed border-muted-foreground/50"
          style={{ bottom: `${budgetAnteil}%` }}
          title={`Budget ${stunden(budgetMin)}`}
        />
        <div className="flex h-24 items-end gap-1">
          {wochen.map((w, i) => {
            const hoehe = (w.minuten / maxMin) * 100;
            const istAktuell = i === wochen.length - 1;
            return (
              <div
                key={w.woche}
                className="flex h-full flex-1 items-end"
                title={`Woche ab ${formatDatum(w.woche)}: ${stunden(w.minuten)}`}
              >
                <div
                  className={cn(
                    "w-full rounded-t-sm",
                    w.minuten === 0
                      ? "bg-muted"
                      : istAktuell
                        ? "bg-primary"
                        : "bg-primary/45"
                  )}
                  style={{ height: `${Math.max(hoehe, w.minuten === 0 ? 3 : 6)}%` }}
                />
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex justify-between text-[10px] text-dim-foreground">
        <span>{formatDatum(wochen[0].woche)}</span>
        <span>gestrichelt = Budget</span>
        <span>diese Woche</span>
      </div>
    </div>
  );
}
