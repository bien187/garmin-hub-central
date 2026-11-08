"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AppLink as Link } from "@/components/basis-pfad";
import { formatDatum, formatPace } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DatenSeite } from "@/lib/server/daten-service";
import { SPORTARTEN, SPORTART_NAME, type Sportart, type Bestwert, type Trend } from "@/lib/engine/daten";

/** Sportart → Farbe: feste Reihenfolge, folgt der Sportart, nie dem Rang */
const FARBE: Record<Sportart, string> = {
  rad: "var(--chart-1)",
  lauf: "var(--chart-2)",
  kraft: "var(--chart-3)",
  sonstiges: "var(--chart-4)",
};

const TOOLTIP = {
  contentStyle: { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 },
  labelStyle: { color: "var(--foreground)" },
  itemStyle: { color: "var(--foreground)" },
};

function Titel({ children }: { children: React.ReactNode }) {
  return (
    <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{children}</CardTitle>
  );
}

const TREND_INFO: Record<Trend["metrik"], { name: string; einheit: string; gutHoch: boolean | null }> = {
  ruhepuls: { name: "Ruhepuls", einheit: "bpm", gutHoch: false },
  hrvLetzteNacht: { name: "HRV", einheit: "ms", gutHoch: true },
  schlafScore: { name: "Schlafscore", einheit: "", gutHoch: true },
  bodyBatteryMax: { name: "Body Battery max.", einheit: "", gutHoch: true },
  stressAvg: { name: "Stress Ø", einheit: "", gutHoch: false },
  schritte: { name: "Schritte", einheit: "", gutHoch: null },
};

function zahl(n: number | null, nachkomma = 0): string {
  return n == null ? "–" : n.toLocaleString("de-CH", { maximumFractionDigits: nachkomma, minimumFractionDigits: nachkomma });
}

/** Ein Gesundheitswert: grosse Zahl + Verlauf 28 Tage (eine Reihe → keine Legende) */
function TrendKachel({ t }: { t: Trend }) {
  const info = TREND_INFO[t.metrik];
  const diff = t.mittel7 != null && t.mittelVorher != null ? t.mittel7 - t.mittelVorher : null;
  const besser = diff == null || info.gutHoch == null || Math.abs(diff) < 0.5 ? null : info.gutHoch ? diff > 0 : diff < 0;
  return (
    <div className="rounded-lg bg-muted px-3 py-2">
      <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-muted-foreground">{info.name}</div>
      <div className="flex items-baseline gap-1.5">
        <span className="stat-display text-xl">{zahl(t.letzter)}</span>
        {info.einheit && <span className="text-[10px] text-dim-foreground">{info.einheit}</span>}
      </div>
      <div className="text-[10px] text-muted-foreground">
        Ø 7 T {zahl(t.mittel7)}
        {diff != null && (
          <span className={cn("ml-1", besser == null ? "" : besser ? "text-status-green" : "text-status-orange")}>
            ({diff > 0 ? "+" : ""}
            {zahl(diff, Math.abs(diff) < 10 ? 1 : 0)} vs. davor)
          </span>
        )}
      </div>
      <div className="mt-1 h-10 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={t.punkte} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
            <Tooltip
              {...TOOLTIP}
              labelFormatter={(l) => formatDatum(String(l))}
              formatter={(v) => [`${zahl(Number(v))} ${info.einheit}`.trim(), info.name]}
            />
            <Line type="monotone" dataKey="wert" stroke="var(--primary)" strokeWidth={2} dot={false} connectNulls={false} />
            <XAxis dataKey="datum" hide />
            <YAxis hide domain={["dataMin - 2", "dataMax + 2"]} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function BestwertListe({ titel, werte }: { titel: string; werte: Bestwert[] }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <Titel>{titel}</Titel>
      </CardHeader>
      <CardContent>
        {werte.length === 0 ? (
          <p className="text-sm text-muted-foreground">Noch keine Aktivitäten dieser Sportart synchronisiert.</p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {werte.map((b) => {
              const inhalt = (
                <>
                  <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-muted-foreground">{b.label}</div>
                  <div className="stat-display text-lg">{b.wert}</div>
                  <div className="text-[10px] text-dim-foreground">{b.aktivitaetId >= 0 ? formatDatum(b.datum) : "Schätzung, keine Messung"}</div>
                </>
              );
              return b.aktivitaetId >= 0 ? (
                <Link key={b.label} href={`/activities/${b.aktivitaetId}`} className="rounded-lg bg-muted px-3 py-2 transition-colors hover:bg-muted/70">
                  {inhalt}
                </Link>
              ) : (
                <div key={b.label} className="rounded-lg bg-muted px-3 py-2">
                  {inhalt}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** Datenseite: alle Garmin-Daten auf einen Blick — Umfang, Summen, Bestwerte, VO2max, Gesundheit */
export function DatenAnsicht() {
  const [d, setD] = useState<DatenSeite | null>(null);
  const [fehler, setFehler] = useState(false);
  const [zeitraum, setZeitraum] = useState(30);

  useEffect(() => {
    fetch("/api/daten")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setD)
      .catch(() => setFehler(true));
  }, []);

  if (fehler) return <p className="p-6 text-sm text-muted-foreground">Daten nicht verfügbar — bitte später erneut versuchen.</p>;
  if (!d) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 p-4 md:p-6">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-48 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
    );
  }

  const summe = d.summen.find((s) => s.tage === zeitraum) ?? d.summen[0];
  const vorhandeneSportarten = SPORTARTEN.filter((s) => d.umfang.some((w) => w[s] > 0));
  const hatVo2 = d.vo2max.some((p) => p.lauf != null || p.rad != null);

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 md:p-6">
      <div>
        <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-dim-foreground">Garmin-Daten</div>
        <h1 className="stat-display text-[28px] leading-none">Daten</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">
          {d.aktivitaetenGesamt} Aktivitäten synchronisiert · Stand {formatDatum(d.heute)}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Umfang pro Woche — gestapelt je Sportart */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <Titel>Umfang pro Woche · Stunden · 12 Wochen</Titel>
          </CardHeader>
          <CardContent>
            {vorhandeneSportarten.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">Noch keine Aktivitäten in den letzten 12 Wochen.</p>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={d.umfang} margin={{ top: 4, right: 4, bottom: 0, left: -18 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="woche" tickFormatter={(w) => formatDatum(String(w))} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} minTickGap={24} />
                    <YAxis tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
                    <Tooltip
                      {...TOOLTIP}
                      cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                      labelFormatter={(l) => `Woche ab ${formatDatum(String(l))}`}
                      formatter={(v, name) => [`${zahl(Number(v), 1)} h`, SPORTART_NAME[name as Sportart] ?? String(name)]}
                    />
                    <Legend
                      formatter={(v) => <span style={{ color: "var(--muted-foreground)", fontSize: 11 }}>{SPORTART_NAME[v as Sportart]}</span>}
                      iconType="circle"
                      iconSize={8}
                    />
                    {vorhandeneSportarten.map((s, i) => (
                      <Bar
                        key={s}
                        dataKey={s}
                        stackId="u"
                        fill={FARBE[s]}
                        stroke="var(--card)"
                        strokeWidth={2}
                        radius={i === vorhandeneSportarten.length - 1 ? [4, 4, 0, 0] : 0}
                        maxBarSize={28}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Summen je Sportart */}
        <Card>
          <CardHeader className="flex-row items-center justify-between pb-2">
            <Titel>Summen</Titel>
            <div className="flex rounded-lg bg-muted p-0.5" role="group" aria-label="Zeitraum">
              {d.summen.map((s) => (
                <button
                  key={s.tage}
                  type="button"
                  aria-pressed={zeitraum === s.tage}
                  onClick={() => setZeitraum(s.tage)}
                  className={cn("min-h-8 rounded-md px-2 text-xs", zeitraum === s.tage ? "bg-background font-medium" : "text-muted-foreground")}
                >
                  {s.tage === 365 ? "1 Jahr" : `${s.tage} T`}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-1 font-normal" />
                  <th className="py-1 text-right font-normal">Anz.</th>
                  <th className="py-1 text-right font-normal">Std.</th>
                  <th className="py-1 text-right font-normal">km</th>
                  <th className="py-1 text-right font-normal">Hm</th>
                </tr>
              </thead>
              <tbody>
                {SPORTARTEN.map((s) => (
                  <tr key={s} className="border-t border-border/60">
                    <td className="py-1.5">
                      <span className="mr-1.5 inline-block size-2 rounded-full" style={{ background: FARBE[s] }} aria-hidden />
                      {SPORTART_NAME[s]}
                    </td>
                    <td className="stat-mono py-1.5 text-right">{summe.werte[s].anzahl}</td>
                    <td className="stat-mono py-1.5 text-right">{zahl(summe.werte[s].stunden, 1)}</td>
                    <td className="stat-mono py-1.5 text-right text-muted-foreground">{s === "kraft" ? "–" : zahl(summe.werte[s].km)}</td>
                    <td className="stat-mono py-1.5 text-right text-muted-foreground">{s === "kraft" ? "–" : zahl(summe.werte[s].hm)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <BestwertListe titel="Rad · Bestwerte" werte={d.radBestwerte} />
        <BestwertListe
          titel="Lauf · Bestwerte"
          werte={[
            ...d.laufBestwerte,
            ...(d.fuenfKmS != null
              ? [{ label: "5 km (Laufmodell)", wert: `${Math.floor(d.fuenfKmS / 60)}:${String(Math.round(d.fuenfKmS % 60)).padStart(2, "0")} · ${formatPace(d.fuenfKmS / 5)}`, datum: d.heute, aktivitaetId: -1 }]
              : []),
          ]}
        />

        {/* VO2max-Verlauf: eine Achse, zwei Reihen mit Legende */}
        <Card>
          <CardHeader className="pb-2">
            <Titel>VO2max laut Uhr · 26 Wochen</Titel>
          </CardHeader>
          <CardContent>
            {!hatVo2 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">Die Uhr hat noch keinen VO2max-Wert geliefert.</p>
            ) : (
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={d.vo2max} margin={{ top: 4, right: 4, bottom: 0, left: -18 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="woche" tickFormatter={(w) => formatDatum(String(w))} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} minTickGap={30} />
                    <YAxis domain={["dataMin - 2", "dataMax + 2"]} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
                    <Tooltip
                      {...TOOLTIP}
                      labelFormatter={(l) => `Woche ab ${formatDatum(String(l))}`}
                      formatter={(v, name) => [zahl(Number(v)), name === "rad" ? "Rad" : "Lauf"]}
                    />
                    <Legend
                      formatter={(v) => <span style={{ color: "var(--muted-foreground)", fontSize: 11 }}>{v === "rad" ? "Rad" : "Lauf"}</span>}
                      iconType="circle"
                      iconSize={8}
                    />
                    <Line type="monotone" dataKey="rad" stroke={FARBE.rad} strokeWidth={2} dot={{ r: 3 }} connectNulls />
                    <Line type="monotone" dataKey="lauf" stroke={FARBE.lauf} strokeWidth={2} dot={{ r: 3 }} connectNulls />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Gesundheit: kleine Vielfache, je eine Reihe */}
        <Card className="lg:col-span-3">
          <CardHeader className="pb-2">
            <Titel>Gesundheit · 28 Tage</Titel>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {d.trends.map((t) => (
                <TrendKachel key={t.metrik} t={t} />
              ))}
            </div>
            <p className="mt-2 text-[10px] text-muted-foreground">
              Werte der Uhr, kein medizinischer Befund. Vergleich: Ø der letzten 7 Tage gegen die 21 Tage davor. Fehlende Tage bleiben leer.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
