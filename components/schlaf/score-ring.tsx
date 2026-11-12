import type { GarminQualifier } from "@/lib/engine/schlaf";
import { cn } from "@/lib/utils";

/** Farbe je Garmin-Qualitätsstufe (Ampelfarben = Status) */
export const QUALIFIER_FARBE: Record<GarminQualifier, string> = {
  EXCELLENT: "var(--status-green)",
  GOOD: "var(--status-green)",
  FAIR: "var(--status-yellow)",
  POOR: "var(--status-red)",
};

/** Garmins Score-Bereiche als Hintergrund-Spur: < 60 · 60–79 · 80–89 · 90–100 */
const BEREICHE: { von: number; bis: number; farbe: string }[] = [
  { von: 0, bis: 60, farbe: "var(--status-red)" },
  { von: 60, bis: 80, farbe: "var(--status-yellow)" },
  { von: 80, bis: 90, farbe: "var(--status-green)" },
  { von: 90, bis: 100, farbe: "var(--status-green)" },
];

/**
 * Fortschrittsring für den Garmin Sleep Score (0–100). Der Wert wird nur
 * angezeigt, nie berechnet; ohne Score bleibt der Ring leer („–").
 * Die Spur zeigt Garmins Qualitätsbereiche abgestuft eingefärbt.
 */
export function ScoreRing({
  score,
  qualifier,
  label,
  groesse = 112,
  className,
}: {
  score: number | null;
  qualifier: GarminQualifier | null;
  label: string | null;
  groesse?: number;
  className?: string;
}) {
  const staerke = groesse * 0.085;
  const r = (groesse - staerke) / 2;
  const umfang = 2 * Math.PI * r;
  // 300°-Bogen, Öffnung unten
  const bogen = umfang * (300 / 360);
  const anteil = score == null ? 0 : Math.max(0, Math.min(100, score)) / 100;
  const farbe = qualifier ? QUALIFIER_FARBE[qualifier] : "var(--muted-foreground)";
  const mitte = groesse / 2;
  const luecke = 1.5; // px zwischen den Bereichen
  return (
    <div
      className={cn("relative shrink-0", className)}
      style={{ width: groesse, height: groesse }}
      role="img"
      aria-label={score == null ? "Kein Garmin Sleep Score verfügbar" : `Garmin Sleep Score ${Math.round(score)} von 100${label ? `, ${label}` : ""}`}
    >
      <svg width={groesse} height={groesse} viewBox={`0 0 ${groesse} ${groesse}`} className="rotate-[120deg]">
        {BEREICHE.map((b) => {
          const start = (b.von / 100) * bogen;
          const laenge = ((b.bis - b.von) / 100) * bogen - luecke;
          return (
            <circle
              key={b.von}
              cx={mitte}
              cy={mitte}
              r={r}
              fill="none"
              stroke={b.farbe}
              strokeOpacity={0.18}
              strokeWidth={staerke}
              strokeDasharray={`${laenge} ${umfang}`}
              strokeDashoffset={-start}
            />
          );
        })}
        {score != null && (
          <circle
            cx={mitte}
            cy={mitte}
            r={r}
            fill="none"
            stroke={farbe}
            strokeWidth={staerke}
            strokeLinecap="round"
            strokeDasharray={`${Math.max(0.01, anteil * bogen)} ${umfang}`}
            style={{ transition: "stroke-dasharray var(--dur-emphasis) var(--ease-emphasis)" }}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="stat-display leading-none" style={{ fontSize: groesse * 0.32 }}>
          {score != null ? Math.round(score) : "–"}
        </span>
        <span
          className="mt-0.5 text-center text-[10px] font-medium uppercase leading-tight tracking-wider"
          style={{ color: score != null ? farbe : undefined }}
        >
          {score != null ? (label ?? "") : "kein Score"}
        </span>
      </div>
    </div>
  );
}
