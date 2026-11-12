"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import {
  BENCHMARK_DEFS,
  BENCHMARK_REIHENFOLGE,
  BenchmarkTyp,
  formatBenchmarkWert,
  istPlausibel,
  REKRUTIERUNG,
} from "@/lib/benchmarks";
import { formatDatum, heuteIso } from "@/lib/format";
import { cn } from "@/lib/utils";

interface BenchmarkZeile {
  id: string;
  datum: string;
  typ: string;
  wert: number;
  notiz: string | null;
}

const EINHEIT_LABEL: Record<string, string> = {
  sekunden: "Sekunden",
  wiederholungen: "Wiederholungen",
  kg: "kg",
  skala: "1–5",
  kcal: "kcal",
  gramm: "g",
};

/** Gewicht, Kalorien und Protein leben im Gewicht-Tab */
function nurWerte(zeilen: BenchmarkZeile[]): BenchmarkZeile[] {
  return zeilen.filter((z) => (BENCHMARK_REIHENFOLGE as string[]).includes(z.typ));
}

export function Messwerte() {
  const toast = useToast();
  const [typ, setTyp] = useState<BenchmarkTyp>("plank");
  const [wert, setWert] = useState("");
  const [datum, setDatum] = useState(() => heuteIso());
  const [zeilen, setZeilen] = useState<BenchmarkZeile[] | null>(null);
  const [speichert, setSpeichert] = useState(false);

  const lade = useCallback(async () => {
    const res = await fetch("/api/benchmarks");
    if (res.ok) setZeilen(nurWerte((await res.json()).benchmarks));
    else setZeilen([]);
  }, []);

  useEffect(() => {
    lade();
  }, [lade]);

  const def = BENCHMARK_DEFS[typ];
  const zahl = Number(wert.replace(",", "."));
  const gueltig = wert.trim() !== "" && istPlausibel(typ, zahl);

  async function speichern() {
    if (!gueltig) return;
    setSpeichert(true);
    const res = await fetch("/api/benchmarks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ typ, wert: zahl, datum }),
    });
    setSpeichert(false);
    if (res.ok) {
      setZeilen(nurWerte((await res.json()).benchmarks));
      setWert("");
      toast({ message: `${def.kurzname} erfasst.` });
    } else {
      toast({ message: "Speichern fehlgeschlagen.", variant: "error" });
    }
  }

  async function loeschen(id: string) {
    setZeilen((z) => z?.filter((e) => e.id !== id) ?? null);
    await fetch(`/api/benchmarks?id=${id}`, { method: "DELETE" }).catch(() => {});
  }

  /** Letzter und vorletzter Wert je Typ — für die Veränderung */
  function verlauf(t: BenchmarkTyp) {
    const eintraege = (zeilen ?? [])
      .filter((z) => z.typ === t)
      .sort((a, b) => b.datum.localeCompare(a.datum));
    return { letzter: eintraege[0], vorheriger: eintraege[1] };
  }

  return (
    <div className="space-y-4">
      {/* Erfassung */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Wert erfassen
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {BENCHMARK_REIHENFOLGE.map((t) => (
              <button
                key={t}
                onClick={() => {
                  setTyp(t);
                  setWert("");
                }}
                className={cn(
                  "min-h-9 rounded-lg px-3 text-sm transition-colors",
                  typ === t
                    ? "bg-primary font-medium text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                )}
              >
                {BENCHMARK_DEFS[t].kurzname}
              </button>
            ))}
          </div>

          <p className="text-xs text-muted-foreground">{def.hinweis}</p>

          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="text-xs text-muted-foreground">
                {EINHEIT_LABEL[def.einheit]}
              </label>
              <Input
                type="number"
                inputMode="decimal"
                value={wert}
                onChange={(e) => setWert(e.target.value)}
                className="mt-1 w-32"
                placeholder="—"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Datum</label>
              <Input
                type="date"
                value={datum}
                max={heuteIso()}
                onChange={(e) => setDatum(e.target.value)}
                className="mt-1 w-40"
              />
            </div>
            <Button onClick={speichern} disabled={!gueltig || speichert}>
              {speichert ? <Check className="size-4" /> : <Plus className="size-4" />}
              Speichern
            </Button>
          </div>
          {wert.trim() !== "" && !gueltig && (
            <p className="text-xs text-status-orange">
              Der Wert liegt ausserhalb des plausiblen Bereichs.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Aktueller Stand je Messwert */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Aktueller Stand
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2">
          {BENCHMARK_REIHENFOLGE.map((t) => {
            const { letzter, vorheriger } = verlauf(t);
            const d = BENCHMARK_DEFS[t];
            const delta =
              letzter && vorheriger ? letzter.wert - vorheriger.wert : null;
            const besser =
              delta == null || delta === 0
                ? null
                : d.hoeherIstBesser
                  ? delta > 0
                  : delta < 0;
            return (
              <div key={t} className="rounded-lg bg-muted p-3">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  {d.kurzname}
                </div>
                <div className="stat-display text-xl">
                  {letzter ? formatBenchmarkWert(t, letzter.wert) : "—"}
                </div>
                {letzter && (
                  <div className="text-[11px] text-muted-foreground">
                    {formatDatum(letzter.datum)}
                    {besser != null && (
                      <span
                        className={cn(
                          "ml-2 font-medium",
                          besser ? "text-status-green" : "text-status-yellow"
                        )}
                      >
                        {(delta as number) > 0 ? "+" : ""}
                        {Math.round((delta as number) * 10) / 10}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Ausgangslage Rekrutierung */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Ausgangslage · Rekrutierung {formatDatum(REKRUTIERUNG.datum)}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="space-y-1">
            {REKRUTIERUNG.disziplinen.map((d) => (
              <div
                key={d.name}
                className="flex items-baseline justify-between gap-2 text-sm"
              >
                <span className="text-muted-foreground">{d.name}</span>
                <span className="stat-mono">
                  {d.resultat}
                  <span className="ml-2 text-muted-foreground">{d.punkte} Pkt</span>
                </span>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Referenzpunkt, kein Zielwert — es steht keine benotete Prüfung an.
            Rumpfkraft und Ausdauer waren hier die schwächsten Werte, genau
            darauf zielt der Plan.
          </p>
        </CardContent>
      </Card>

      {/* Verlauf */}
      {zeilen && zeilen.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Verlauf
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {zeilen.map((z) => (
              <div
                key={z.id}
                className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm odd:bg-muted/50"
              >
                <span className="w-16 shrink-0 text-xs text-muted-foreground">
                  {formatDatum(z.datum)}
                </span>
                <span className="flex-1 truncate">
                  {BENCHMARK_DEFS[z.typ as BenchmarkTyp]?.kurzname ?? z.typ}
                </span>
                <span className="stat-mono">
                  {formatBenchmarkWert(z.typ as BenchmarkTyp, z.wert)}
                </span>
                <button
                  onClick={() => loeschen(z.id)}
                  aria-label="Eintrag löschen"
                  className="rounded p-1 text-muted-foreground hover:text-status-red"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
