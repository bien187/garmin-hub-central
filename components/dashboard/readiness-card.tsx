import { cn } from "@/lib/utils";

import { bewerteReadiness, type Ampel, type ReadinessDaten } from "@/lib/engine/readiness";

export type { ReadinessDaten } from "@/lib/engine/readiness";

function ampelFarbe(a: Ampel): string {
  switch (a) {
    case "gruen":
      return "bg-status-green";
    case "gelb":
      return "bg-status-yellow";
    case "rot":
      return "bg-status-red";
    default:
      return "bg-muted-foreground/40";
  }
}

export function ReadinessCard({ daten }: { daten: ReadinessDaten }) {
  const { gesamt, satz, einzel } = bewerteReadiness(daten);
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2.5">
        <span className={cn("size-3 shrink-0 rounded-full", ampelFarbe(gesamt))} />
        <p className="text-sm">{satz}</p>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {einzel.map((e) => (
          <div
            key={e.label}
            className="flex flex-col items-center gap-1 rounded-lg bg-muted px-1 py-2"
          >
            <span className={cn("size-1.5 rounded-full", ampelFarbe(e.ampel))} />
            <span className="stat-display text-lg leading-none">{e.wert}</span>
            <span className="text-center text-[9px] leading-tight text-muted-foreground">
              {e.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
