"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { addTage, formatDatum, formatDatumLang } from "@/lib/format";
import { formatDauer, type SchlafKernwerte, type VergleichsWert } from "@/lib/engine/schlaf";
import { cn } from "@/lib/utils";
import { PHASEN_FARBE } from "./farben";

/** Eine Nacht im Verlauf (Format aus lib/server/sleep-service.ts) */
export interface VerlaufPunkt extends SchlafKernwerte {
  tiefMin: number | null;
  leichtMin: number | null;
  remMin: number | null;
  wachMin: number | null;
}

type MetrikKey = "garminScore" | "dauerS" | "phasen" | "hrvMittel" | "ruhepuls" | "atemMittel" | "spo2Min" | "effizienzProz";

const METRIKEN: { key: MetrikKey; label: string; einheit: string; farbe: string; domain?: [number, number] }[] = [
  { key: "garminScore", label: "Score", einheit: "", farbe: "var(--primary)", domain: [0, 100] },
  { key: "dauerS", label: "Dauer", einheit: "h", farbe: "var(--schlaf-leicht)" },
  { key: "phasen", label: "Phasen", einheit: "min", farbe: "" },
  { key: "hrvMittel", label: "HRV", einheit: "ms", farbe: "var(--primary)" },
  { key: "ruhepuls", label: "Ruhepuls", einheit: "bpm", farbe: "var(--status-red)" },
  { key: "atemMittel", label: "Atmung", einheit: "/min", farbe: "var(--chart-3)" },
  { key: "spo2Min", label: "SpO2 min", einheit: "%", farbe: "var(--chart-2)" },
  { key: "effizienzProz", label: "Effizienz", einheit: "%", farbe: "var(--schlaf-rem)" },
];

const ACHSE = { fontSize: 10, fill: "var(--muted-foreground)" };

type Zeile = {
  datum: string;
  wert: number | null;
  tief: number | null;
  leicht: number | null;
  rem: number | null;
  wach: number | null;
};

function wertText(key: MetrikKey, v: number | null, einheit: string): string {
  if (v == null) return "nicht verfügbar";
  if (key === "dauerS") return formatDauer(v * 3600);
  return `${Math.round(v * 10) / 10}${einheit ? ` ${einheit}` : ""}`;
}

/**
 * Verlauf der letzten 30 Nächte. Fehlende Nächte bleiben leere Lücken (keine
 * Interpolation). Referenzlinien = 7- und 30-Tage-Mittel ohne die gewählte
 * Nacht (dieselben Werte wie in der Vergleichskarte). Klick öffnet die Nacht.
 */
export function SchlafVerlauf({
  punkte,
  datum,
  vergleich,
}: {
  punkte: VerlaufPunkt[];
  datum: string;
  vergleich: VergleichsWert[];
}) {
  const router = useRouter();
  const [metrik, setMetrik] = useState<MetrikKey>("garminScore");
  const def = METRIKEN.find((m) => m.key === metrik)!;

  const zeilen = useMemo<Zeile[]>(() => {
    const nachDatum = new Map(punkte.map((p) => [p.datum, p]));
    return Array.from({ length: 30 }, (_, i) => {
      const d = addTage(datum, i - 29);
      const p = nachDatum.get(d);
      const roh = p && metrik !== "phasen" ? p[metrik] : null;
      return {
        datum: d,
        wert: roh == null ? null : metrik === "dauerS" ? Math.round((roh / 3600) * 100) / 100 : roh,
        tief: p?.tiefMin ?? null,
        leicht: p?.leichtMin ?? null,
        rem: p?.remMin ?? null,
        wach: p?.wachMin ?? null,
      };
    });
  }, [punkte, datum, metrik]);

  const v = metrik === "phasen" ? null : vergleich.find((x) => x.metrik === metrik);
  const skal = (x: number | null | undefined) => (x == null ? null : metrik === "dauerS" ? x / 3600 : x);
  const m7 = skal(v?.mittel7);
  const m30 = skal(v?.mittel30);
  const anzahl = zeilen.filter((z) => (metrik === "phasen" ? z.tief ?? z.leicht ?? z.rem : z.wert) != null).length;

  const oeffne = (z?: Zeile) => {
    if (z && z.datum !== datum) router.push(`/schlaf/${z.datum}`);
  };

  return (
    <div className="space-y-3">
      <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Metrik wählen">
        {METRIKEN.map((m) => (
          <button
            key={m.key}
            type="button"
            role="tab"
            aria-selected={metrik === m.key}
            onClick={() => setMetrik(m.key)}
            className={cn(
              "min-h-9 shrink-0 rounded-lg px-3 text-xs font-medium transition-colors",
              metrik === m.key ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"
            )}
          >
            {m.label}
          </button>
        ))}
      </div>

      {anzahl === 0 ? (
        <p className="rounded-lg bg-muted px-3 py-4 text-sm text-muted-foreground">
          Für diese Metrik liegen in den letzten 30 Nächten keine Messwerte vor.
        </p>
      ) : (
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={zeilen}
              margin={{ top: 8, right: 8, bottom: 0, left: -14 }}
              onClick={(e) => {
                const i = typeof e?.activeTooltipIndex === "number" ? e.activeTooltipIndex : Number(e?.activeTooltipIndex);
                if (Number.isFinite(i)) oeffne(zeilen[i]);
              }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="datum" tick={ACHSE} tickFormatter={formatDatum} interval="preserveStartEnd" minTickGap={28} />
              <YAxis
                tick={ACHSE}
                width={44}
                domain={def.domain ?? ["auto", "auto"]}
                tickFormatter={(x: number) => (metrik === "dauerS" ? `${x} h` : String(x))}
              />
              <Tooltip
                cursor={{ fill: "var(--muted)", opacity: 0.5 }}
                content={({ active, payload }) => {
                  const z = payload?.[0]?.payload as Zeile | undefined;
                  if (!active || !z) return null;
                  return (
                    <div className="rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs shadow-sm">
                      <div className="text-muted-foreground">Nacht auf {formatDatumLang(z.datum)}</div>
                      {metrik === "phasen" ? (
                        z.tief == null && z.leicht == null && z.rem == null ? (
                          <div>keine Phasendaten</div>
                        ) : (
                          <div className="stat-mono">
                            Tief {z.tief ?? "–"} · Leicht {z.leicht ?? "–"} · REM {z.rem ?? "–"} · Wach {z.wach ?? "–"} min
                          </div>
                        )
                      ) : (
                        <div className="stat-mono">
                          {def.label}: {wertText(metrik, z.wert, def.einheit)}
                        </div>
                      )}
                      {z.datum !== datum && <div className="mt-0.5 text-[10px] text-dim-foreground">Antippen öffnet die Nacht</div>}
                    </div>
                  );
                }}
              />
              {metrik === "phasen" ? (
                (["tief", "leicht", "rem", "wach"] as const).map((p) => (
                  <Bar key={p} dataKey={p} stackId="phasen" fill={PHASEN_FARBE[p]} isAnimationActive={false} className="cursor-pointer" />
                ))
              ) : (
                <Bar dataKey="wert" radius={[3, 3, 0, 0]} isAnimationActive={false} className="cursor-pointer">
                  {zeilen.map((z) => (
                    <Cell key={z.datum} fill={def.farbe} fillOpacity={z.datum === datum ? 1 : 0.45} />
                  ))}
                </Bar>
              )}
              {m30 != null && <ReferenceLine y={m30} stroke="var(--muted-foreground)" strokeDasharray="4 3" />}
              {m7 != null && <ReferenceLine y={m7} stroke="var(--foreground)" strokeDasharray="2 2" strokeOpacity={0.7} />}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {metrik === "phasen" ? (
        <p className="text-[11px] text-muted-foreground">Phasenminuten je Nacht laut Garmin. Leere Stellen = keine Daten.</p>
      ) : (
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-lg bg-muted p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Diese Nacht</div>
            <div className="stat-mono">{wertText(metrik, skal(v?.heute), def.einheit)}</div>
          </div>
          <div className="rounded-lg bg-muted p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Ø 7 T. {v?.n7 ? `(${v.n7})` : ""}</div>
            <div className="stat-mono">{wertText(metrik, m7, def.einheit)}</div>
          </div>
          <div className="rounded-lg bg-muted p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Ø 30 T. {v?.n30 ? `(${v.n30})` : ""}</div>
            <div className="stat-mono">{wertText(metrik, m30, def.einheit)}</div>
          </div>
        </div>
      )}
      <p className="text-[11px] text-muted-foreground">
        Hervorgehoben = gewählte Nacht. Linien: Ø 7 Tage (fein) und Ø 30 Tage (grob), jeweils ohne die gewählte Nacht und nur aus
        Nächten mit Messwert.
      </p>
    </div>
  );
}
