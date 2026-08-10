"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TrendingDown, TrendingUp } from "lucide-react";
import { formatDatum, formatPace } from "@/lib/format";

export interface PacePunkt {
  woche: string;
  paceSKm: number;
  laeufe: number;
}

/**
 * Pace bei Referenzpuls über die Wochen. Die Y-Achse ist umgekehrt, damit
 * „Linie steigt" gleichbedeutend mit „schneller bei gleichem Puls" ist.
 */
export function PaceHfChart({
  daten,
  referenzPuls,
  trendSKm,
}: {
  daten: PacePunkt[];
  referenzPuls: number;
  trendSKm: number | null;
}) {
  if (daten.length < 2) {
    return (
      <div className="flex h-48 flex-col items-center justify-center gap-1 px-4 text-center text-sm text-muted-foreground">
        <p>Noch zu wenig Läufe mit Pulsdaten um {referenzPuls} bpm.</p>
        <p className="text-xs">
          Nach ein paar lockeren Läufen zeigt sich hier, ob du bei gleichem Puls
          schneller wirst.
        </p>
      </div>
    );
  }

  const besser = trendSKm != null && trendSKm < 0;

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Median-Pace bei {referenzPuls} bpm · je Woche
        </p>
        {trendSKm != null && Math.abs(trendSKm) >= 2 && (
          <span
            className={`flex items-center gap-1 text-xs font-medium ${
              besser ? "text-status-green" : "text-status-yellow"
            }`}
          >
            {besser ? (
              <TrendingUp className="size-3.5" />
            ) : (
              <TrendingDown className="size-3.5" />
            )}
            {besser ? "−" : "+"}
            {Math.abs(trendSKm)} s/km
          </span>
        )}
      </div>

      <div className="h-48 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={daten} margin={{ top: 4, right: 8, bottom: 0, left: -6 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis
              dataKey="woche"
              tickFormatter={formatDatum}
              tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
              interval="preserveStartEnd"
              minTickGap={32}
            />
            <YAxis
              reversed
              width={54}
              domain={["dataMin - 20", "dataMax + 20"]}
              tickFormatter={(v: number) => formatPace(v).replace("/km", "")}
              tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            />
            <Tooltip
              contentStyle={{
                background: "var(--popover)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                fontSize: 12,
              }}
              labelFormatter={(l) => `Woche ab ${formatDatum(String(l))}`}
              formatter={(value, _name, item) => {
                const laeufe = (item?.payload as PacePunkt | undefined)?.laeufe ?? 0;
                return [
                  `${formatPace(Number(value))} · ${laeufe} ${laeufe === 1 ? "Lauf" : "Läufe"}`,
                  `bei ${referenzPuls} bpm`,
                ];
              }}
            />
            <Line
              type="monotone"
              dataKey="paceSKm"
              stroke="var(--primary)"
              strokeWidth={2}
              dot={{ r: 2.5, fill: "var(--primary)" }}
              activeDot={{ r: 4 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <p className="text-xs text-muted-foreground">
        Linie steigt = bei gleichem Puls schneller unterwegs. Das ist der
        verlässlichste Beleg dafür, dass die Grundlage wächst.
      </p>
    </div>
  );
}
