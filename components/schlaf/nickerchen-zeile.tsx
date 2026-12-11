import { formatDauer, formatKurzDauer } from "@/lib/engine/schlaf";
import { cn } from "@/lib/utils";

/**
 * „+ 25 min Nickerchen · Tagesschlaf 7 h 35 min" unter der Nachtdauer —
 * nur, wenn Garmin für den Tag ein Nickerchen gespeichert hat (Issue #3).
 * Blau = Schlaf/Erholung (Design „Understated Performance").
 */
export function NickerchenZeile({
  nickerchenS,
  tagesschlafS,
  className,
}: {
  nickerchenS: number | null | undefined;
  tagesschlafS: number | null | undefined;
  className?: string;
}) {
  if (nickerchenS == null || nickerchenS < 60) return null;
  return (
    <div className={cn("mt-1 text-xs text-blau", className)}>
      + {formatKurzDauer(nickerchenS)} Nickerchen
      {tagesschlafS != null && <span className="text-muted-foreground"> · Tagesschlaf {formatDauer(tagesschlafS)}</span>}
    </div>
  );
}
