"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Droplets,
  Heart,
  Minus,
  Moon,
  RefreshCw,
  Wind,
} from "lucide-react";
import {
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDauer } from "@/lib/format";
import type { SchlafAnalyse, SchlafPhaseId, SchlafVergleich } from "@/lib/engine/schlaf";
import { cn } from "@/lib/utils";

const PHASE_FARBE: Record<SchlafPhaseId, string> = {
  tief: "var(--chart-2)",
  leicht: "var(--chart-1)",
  rem: "var(--chart-3)",
  wach: "var(--dim-foreground)",
};

const PHASE_ZEILE: Record<SchlafPhaseId, number> = {
  wach: 2,
  rem: 10,
  leicht: 18,
  tief: 26,
};

function uhrzeit(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "—";
  return d.toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" });
}

function dauerText(s: number | null): string {
  if (s == null) return "—";
  return formatDauer(s);
}

function wertText(v: SchlafVergleich, wert: number | null): string {
  if (wert == null) return "—";
  if (v.key === "dauer") return dauerText(wert);
  if (v.key === "score") return `${Math.round(wert)}`;
  if (v.key === "hrv") return `${Math.round(wert)} ms`;
  return `${Math.round(wert)} bpm`;
}

function deltaText(v: SchlafVergleich, delta: number | null): string {
  if (delta == null) return "—";
  const vorzeichen = delta > 0 ? "+" : "";
  if (v.key === "dauer") {
    const min = Math.round(delta / 60);
    return `${vorzeichen}${min} min`;
  }
  if (v.key === "score") return `${vorzeichen}${Math.round(delta)} Pkt.`;
  if (v.key === "hrv") return `${vorzeichen}${Math.round(delta)} ms`;
  return `${vorzeichen}${Math.round(delta)} bpm`;
}

/** Positive/negative Richtung: bei Ruhe-HF ist weniger besser. */
function deltaRichtung(v: SchlafVergleich, delta: number | null): "gut" | "schlecht" | "neutral" {
  if (delta == null || Math.abs(delta) < 0.5) return "neutral";
  const besser = v.key === "ruheHr" ? delta < 0 : delta > 0;
  return besser ? "gut" : "schlecht";
}

function DeltaPfeil({ richtung }: { richtung: "gut" | "schlecht" | "neutral" }) {
  if (richtung === "neutral") return <Minus className="size-3" />;
  return richtung === "gut" ? (
    <ArrowUpRight className="size-3 text-status-green" />
  ) : (
    <ArrowDownRight className="size-3 text-status-orange" />
  );
}

function Hypnogramm({ analyse }: { analyse: SchlafAnalyse }) {
  const segmente = analyse.hypnogramm;
  if (segmente.length === 0) {
    return (
      <div className="flex h-32 items-center justify-center rounded-lg border border-dashed border-border px-4 text-center text-xs text-muted-foreground">
        Kein Hypnogramm in der Datenquelle — die Uhr hat keine Schlafphasen
        übertragen.
      </div>
    );
  }
  const start = segmente[0].von;
  const ende = segmente[segmente.length - 1].bis;
  const spanne = Math.max(1, ende - start);
  const labels: { id: SchlafPhaseId; text: string }[] = [
    { id: "wach", text: "Wach" },
    { id: "rem", text: "REM" },
    { id: "leicht", text: "Leicht" },
    { id: "tief", text: "Tief" },
  ];

  return (
    <div>
      <div className="grid grid-cols-[3.2rem_1fr] gap-x-2">
        <div className="relative h-36">
          {labels.map((l) => (
            <div
              key={l.id}
              className="absolute right-0 text-[9px] text-dim-foreground"
              style={{ top: `${(PHASE_ZEILE[l.id] / 34) * 100}%` }}
            >
              {l.text}
            </div>
          ))}
        </div>
        <div className="h-36 rounded-lg bg-muted/40 p-1.5">
          <svg
            viewBox="0 0 100 34"
            preserveAspectRatio="none"
            className="h-full w-full"
            role="img"
            aria-label="Schlafphasen-Verlauf der letzten Nacht"
          >
            {[2, 10, 18, 26].map((y) => (
              <line
                key={y}
                x1="0"
                x2="100"
                y1={y + 6}
                y2={y + 6}
                stroke="var(--border)"
                strokeWidth="0.3"
              />
            ))}
            {segmente.map((s, i) => {
              const x = ((s.von - start) / spanne) * 100;
              const breite = Math.max(0.25, ((s.bis - s.von) / spanne) * 100);
              return (
                <rect
                  key={i}
                  x={x}
                  y={PHASE_ZEILE[s.phase]}
                  width={breite}
                  height={6}
                  rx={0.6}
                  fill={PHASE_FARBE[s.phase]}
                />
              );
            })}
          </svg>
        </div>
      </div>
      <div className="mt-1 flex justify-between pl-[3.8rem] text-[10px] text-dim-foreground">
        <span>{uhrzeit(new Date(start).toISOString())}</span>
        <span>{uhrzeit(new Date(ende).toISOString())}</span>
      </div>
    </div>
  );
}

function PhasenDonut({ analyse }: { analyse: SchlafAnalyse }) {
  const daten = analyse.phasen.filter((p) => p.dauerS != null && p.dauerS > 0);
  if (daten.length === 0) {
    return (
      <div className="flex h-36 items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
        Keine Phasendauern verfügbar
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <div className="h-36">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={daten}
              dataKey="dauerS"
              nameKey="label"
              innerRadius="58%"
              outerRadius="88%"
              paddingAngle={2}
              stroke="var(--card)"
              strokeWidth={2}
            >
              {daten.map((p) => (
                <Cell key={p.id} fill={PHASE_FARBE[p.id]} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                background: "var(--popover)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                fontSize: 12,
              }}
              formatter={(value, name) => [formatDauer(Number(value)), String(name)]}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="space-y-1">
        {analyse.phasen.map((p) => (
          <div key={p.id} className="flex items-center gap-2 text-[11px]">
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ background: PHASE_FARBE[p.id] }}
            />
            <span className="flex-1">{p.label}</span>
            <span className="stat-mono text-muted-foreground">{dauerText(p.dauerS)}</span>
            <span className="stat-mono w-10 text-right">
              {p.prozent != null ? `${p.prozent.toFixed(0)} %` : "—"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function HrVerlauf({ analyse }: { analyse: SchlafAnalyse }) {
  if (analyse.hrVerlauf.length < 2) {
    return (
      <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-border px-4 text-center text-xs text-muted-foreground">
        Kein HF-Verlauf in der Nacht übertragen. Ruhe-HF{" "}
        {analyse.ruheHr != null ? `${Math.round(analyse.ruheHr)} bpm` : "nicht verfügbar"}.
      </div>
    );
  }
  const daten = analyse.hrVerlauf.map((p) => ({
    ...p,
    label: new Date(p.t).toLocaleTimeString("de-CH", {
      hour: "2-digit",
      minute: "2-digit",
    }),
  }));
  return (
    <div className="h-40 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={daten} margin={{ top: 6, right: 6, bottom: 0, left: -18 }}>
          <XAxis
            dataKey="label"
            tick={{ fontSize: 9, fill: "var(--muted-foreground)" }}
            minTickGap={30}
            interval="preserveStartEnd"
          />
          <YAxis
            domain={["dataMin - 5", "dataMax + 5"]}
            tick={{ fontSize: 9, fill: "var(--muted-foreground)" }}
            width={36}
          />
          <Tooltip
            contentStyle={{
              background: "var(--popover)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              fontSize: 12,
            }}
            formatter={(value) => [`${Math.round(Number(value))} bpm`, "Herzfrequenz"]}
          />
          <Line
            type="monotone"
            dataKey="hr"
            stroke="var(--status-red)"
            strokeWidth={1.8}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SleepCard() {
  const [analyse, setAnalyse] = useState<SchlafAnalyse | null>(null);
  const [laedt, setLaedt] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);

  const lade = useCallback(async () => {
    setLaedt(true);
    setFehler(null);
    try {
      const res = await fetch("/api/sleep", { cache: "no-store" });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "Schlafdaten konnten nicht geladen werden.");
      setAnalyse(d.analyse ?? null);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : "Unbekannter Fehler");
    } finally {
      setLaedt(false);
    }
  }, []);

  useEffect(() => {
    lade();
    const onSync = () => lade();
    window.addEventListener("ghq:sync", onSync);
    return () => window.removeEventListener("ghq:sync", onSync);
  }, [lade]);

  return (
    <Card className="lg:col-span-3">
      <CardHeader className="flex-row items-start justify-between pb-2">
        <div>
          <CardTitle className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            <Moon className="size-3.5 text-chart-2" />
            Schlafanalyse · letzte Nacht
          </CardTitle>
          {analyse && (
            <p className="text-[10px] text-dim-foreground">
              {new Date(analyse.datum + "T12:00:00").toLocaleDateString("de-CH", {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
              {analyse.epTage != null && ` · noch ${analyse.epTage} Tage bis EP`}
            </p>
          )}
        </div>
        <button
          onClick={lade}
          disabled={laedt}
          aria-label="Schlafdaten aktualisieren"
          className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground"
        >
          <RefreshCw className={cn("size-3.5", laedt && "gh-spin")} />
        </button>
      </CardHeader>

      <CardContent className="space-y-4">
        {!analyse && laedt && (
          <div className="space-y-2">
            <div className="h-24 animate-pulse rounded-lg bg-muted" />
            <div className="h-40 animate-pulse rounded-lg bg-muted" />
          </div>
        )}

        {!analyse && !laedt && (
          <div className="space-y-2 rounded-lg border border-dashed border-border px-4 py-6 text-center">
            <p className="text-sm text-muted-foreground">
              {fehler ?? "Noch keine Schlafdaten für die letzte Nacht."}
            </p>
            <p className="text-xs text-dim-foreground">
              Sobald die Uhr die Nacht synchronisiert hat, erscheint die Analyse hier.
            </p>
            <button
              onClick={lade}
              className="mx-auto flex min-h-9 items-center gap-2 rounded-lg bg-muted px-3 text-sm"
            >
              <RefreshCw className="size-4" /> Erneut laden
            </button>
          </div>
        )}

        {analyse && (
          <>
            {/* Kennzahlen */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Kennzahl
                label="Gesamtschlaf"
                wert={dauerText(analyse.dauerS)}
                detail={analyse.score != null ? `${analyse.score} ${analyse.scoreQuelle === "garmin" ? "Garmin-Score" : "eigene Bewertung"}` : "kein Score"}
              />
              <Kennzahl label="Eingeschlafen" wert={uhrzeit(analyse.einschlafZeit)} detail="laut Uhr" />
              <Kennzahl label="Aufgewacht" wert={uhrzeit(analyse.aufwachZeit)} detail="laut Uhr" />
              <Kennzahl
                label="Effizienz"
                wert={analyse.effizienz != null ? `${Math.round(analyse.effizienz)} %` : "—"}
                detail={analyse.bettzeitS != null ? `Bettzeit ${dauerText(analyse.bettzeitS)}` : "nicht verfügbar"}
              />
            </div>

            <div className="grid gap-4 md:grid-cols-[1.25fr_1fr]">
              <div>
                <div className="mb-1.5 flex items-baseline justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                    Hypnogramm
                  </h3>
                  <span className="text-[10px] text-dim-foreground">Phasenverlauf</span>
                </div>
                <Hypnogramm analyse={analyse} />
              </div>
              <div>
                <div className="mb-1.5 flex items-baseline justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                    Phasenanteile
                  </h3>
                  <span className="text-[10px] text-dim-foreground">Dauer / Anteil</span>
                </div>
                <PhasenDonut analyse={analyse} />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
              <div>
                <div className="mb-1.5 flex items-baseline justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                    Herzfrequenz in der Nacht
                  </h3>
                  <span className="text-[10px] text-dim-foreground">
                    {analyse.hrVerlauf.length > 0 ? `${analyse.hrVerlauf.length} Messpunkte` : "keine Messpunkte"}
                  </span>
                </div>
                <HrVerlauf analyse={analyse} />
              </div>
              <div className="grid grid-cols-2 gap-2 self-start">
                <Nebenwert icon={<Heart className="size-3.5" />} label="Ruhe-HF" wert={analyse.ruheHr != null ? `${Math.round(analyse.ruheHr)} bpm` : "—"} />
                <Nebenwert icon={<Heart className="size-3.5" />} label="HRV" wert={analyse.hrv != null ? `${Math.round(analyse.hrv)} ms` : "—"} />
                <Nebenwert icon={<Wind className="size-3.5" />} label="Atemfrequenz" wert={analyse.atemfrequenz != null ? `${analyse.atemfrequenz.toFixed(1)} /min` : "—"} />
                <Nebenwert icon={<Droplets className="size-3.5" />} label="SpO₂" wert={analyse.spo2 != null ? `${Math.round(analyse.spo2)} %` : "—"} />
              </div>
            </div>

            {/* 7/30-Tage-Vergleich */}
            <div>
              <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                Vergleich mit deinem Durchschnitt
              </h3>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {analyse.vergleiche.map((v) => {
                  const richtung = deltaRichtung(v, v.delta7);
                  return (
                    <div key={v.key} className="rounded-lg bg-muted p-2.5">
                      <div className="flex items-baseline justify-between">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                          {v.label}
                        </span>
                        <span className="stat-mono text-sm font-medium">{wertText(v, v.aktuell)}</span>
                      </div>
                      <div className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
                        <DeltaPfeil richtung={richtung} />
                        <span>7 T: {deltaText(v, v.delta7)}</span>
                        <span className="text-dim-foreground">·</span>
                        <span>30 T: {deltaText(v, v.delta30)}</span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-dim-foreground">
                        Ø7 {wertText(v, v.avg7)} · Ø30 {wertText(v, v.avg30)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Fazit + Empfehlungen */}
            <div className="grid gap-3 rounded-lg border border-primary/20 bg-primary/5 p-3 md:grid-cols-[1fr_1.1fr]">
              <div>
                <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-primary">
                  <Moon className="size-3.5" /> Fazit
                </div>
                <p className="text-sm text-muted-foreground">{analyse.fazit}</p>
              </div>
              <div>
                <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-primary">
                  <AlertCircle className="size-3.5" /> Empfehlungen
                </div>
                <ol className="list-inside list-decimal space-y-1 text-sm text-muted-foreground">
                  {analyse.empfehlungen.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ol>
              </div>
            </div>

            {analyse.fehlendeFelder.length > 0 && (
              <p className="text-[10px] text-dim-foreground">
                Nicht in der Quelle verfügbar: {analyse.fehlendeFelder.join(", ")}. Fehlende
                Werte werden bewusst nicht geschätzt.
              </p>
            )}

            {fehler && (
              <p className="text-xs text-status-red">
                Aktualisierung fehlgeschlagen ({fehler}) — angezeigt werden die letzten Daten.
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Kennzahl({ label, wert, detail }: { label: string; wert: string; detail: string }) {
  return (
    <div className="rounded-lg bg-muted p-2.5">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="stat-display text-xl leading-tight">{wert}</div>
      <div className="text-[10px] text-dim-foreground">{detail}</div>
    </div>
  );
}

function Nebenwert({
  icon,
  label,
  wert,
}: {
  icon: React.ReactNode;
  label: string;
  wert: string;
}) {
  return (
    <div className="rounded-lg bg-muted p-2.5">
      <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className="stat-display mt-0.5 text-lg leading-tight">{wert}</div>
    </div>
  );
}
