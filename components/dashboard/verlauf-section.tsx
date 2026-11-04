"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FitnessChart, type FitnessPunkt } from "./fitness-chart";
import { PaceHrChart, type PaceWochePunkt } from "./pace-hr-chart";
import { tsbZone } from "@/lib/engine/fitness";
import { cn } from "@/lib/utils";

interface VerlaufsDaten {
  fitness: FitnessPunkt[];
  pace: PaceWochePunkt[];
  refHr: number | null;
  toleranzBpm: number;
  quelle: "auto" | "manuell";
  start: string | null;
  heute: string;
  zuletztAktualisiert: string | null;
}

function aktualisiertLabel(iso: string | null): string {
  if (!iso) return "noch kein Sync";
  return new Date(iso).toLocaleString("de-CH", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Beide Verlaufs-Graphen in einer Client-Sektion: Sie liest bei jedem
 * Laden und nach jedem Sync frisch aus der DB. Lade-/Fehlerzustand und
 * Zeitstempel sind damit ehrlich sichtbar statt aus einem Server-Snapshot.
 */
export function VerlaufSection({
  acwrHeute,
}: {
  acwrHeute?: number | null;
}) {
  const [daten, setDaten] = useState<VerlaufsDaten | null>(null);
  const [laedt, setLaedt] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);

  const lade = useCallback(async () => {
    setLaedt(true);
    setFehler(null);
    try {
      const res = await fetch("/api/progress", { cache: "no-store" });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "Verlaufsdaten konnten nicht geladen werden.");
      setDaten(d);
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

  if (!daten && laedt) {
    return (
      <>
        <Card className="lg:col-span-2">
          <CardContent className="space-y-2 py-4">
            <div className="h-3 w-40 animate-pulse rounded bg-muted" />
            <div className="h-56 animate-pulse rounded-lg bg-muted" />
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardContent className="space-y-2 py-4">
            <div className="h-3 w-48 animate-pulse rounded bg-muted" />
            <div className="h-44 animate-pulse rounded-lg bg-muted" />
          </CardContent>
        </Card>
      </>
    );
  }

  if (!daten) {
    return (
      <Card className="lg:col-span-2 border-status-red/40">
        <CardContent className="space-y-3 py-4">
          <p className="text-sm text-status-red">
            {fehler ?? "Verlaufsdaten konnten nicht geladen werden."}
          </p>
          <button
            onClick={lade}
            className="flex min-h-9 items-center gap-2 rounded-lg bg-muted px-3 text-sm"
          >
            <RefreshCw className="size-4" /> Erneut versuchen
          </button>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      {/* Ausdauer / Form über den kompletten Zeitraum */}
      <Card className="lg:col-span-2">
        <CardHeader className="flex-row items-center justify-between pb-2">
          <div>
            <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Ausdauer & Form · seit Trainingsstart
            </CardTitle>
            {daten.start && (
              <p className="text-[10px] text-dim-foreground">
                ab {new Date(daten.start + "T12:00:00").toLocaleDateString("de-CH")} · CTL/ATL/TSB
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 text-right">
            {daten.fitness.length > 0 && (() => {
              const tsb = daten.fitness[daten.fitness.length - 1].tsb;
              const zone = tsbZone(tsb);
              const info = {
                frisch: { text: "frisch", farbe: "text-status-green" },
                produktiv: { text: "produktiv", farbe: "text-primary" },
                neutral: { text: "ermüdet", farbe: "text-status-yellow" },
                warnung: { text: "Warnung", farbe: "text-status-red" },
              }[zone];
              return (
                <div className="flex items-baseline gap-1.5">
                  <span className="stat-display text-xl">
                    {tsb > 0 ? "+" : ""}
                    {Math.round(tsb)}
                  </span>
                  <span
                    className={cn(
                      "text-[10px] font-medium uppercase tracking-[0.06em]",
                      info.farbe
                    )}
                  >
                    TSB · {info.text}
                  </span>
                </div>
              );
            })()}
            <span className="text-[10px] text-dim-foreground">
              {laedt ? "aktualisiert…" : `Stand ${aktualisiertLabel(daten.zuletztAktualisiert)}`}
            </span>
            <button
              onClick={lade}
              disabled={laedt}
              aria-label="Verlaufsdaten aktualisieren"
              className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground"
            >
              <RefreshCw className={cn("size-3.5", laedt && "gh-spin")} />
            </button>
          </div>
        </CardHeader>
        <CardContent>
          <FitnessChart daten={daten.fitness} />
          {acwrHeute != null && (
            <p className="mt-1 text-xs text-muted-foreground">
              ACWR {acwrHeute.toFixed(2)}{" "}
              {acwrHeute > 1.5
                ? "— rote Zone, Verletzungsrisiko!"
                : acwrHeute > 1.3
                  ? "— erhöht, Umfang beobachten"
                  : "— im Sweet Spot (0.8–1.3)"}
            </p>
          )}
          {fehler && (
            <p className="mt-1 text-xs text-status-red">
              Aktualisierung fehlgeschlagen ({fehler}) — angezeigt werden die letzten Daten.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Pace bei gleichem Puls */}
      <Card className="lg:col-span-2">
        <CardHeader className="pb-2">
          <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Fortschritt · Pace bei gleichem Puls
          </CardTitle>
          <p className="text-[10px] text-dim-foreground">
            Median-Pace bei {daten.refHr ?? "–"} bpm · HF-Band ±{daten.toleranzBpm} bpm ·{" "}
            {daten.quelle === "manuell" ? "manuell" : "aus deinen Daten abgeleitet"} ·
            höhenkorrigiert
          </p>
        </CardHeader>
        <CardContent>
          <PaceHrChart
            wochen={daten.pace}
            refHr={daten.refHr}
            toleranzBpm={daten.toleranzBpm}
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Linie steigt = bei gleichem Puls schneller unterwegs. Das ist der
            verlässlichste Beleg dafür, dass die Grundlage wächst.
          </p>
        </CardContent>
      </Card>
    </>
  );
}
