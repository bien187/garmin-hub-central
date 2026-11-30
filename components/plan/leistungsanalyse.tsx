"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useIstDemo } from "@/components/basis-pfad";
import type { Bewertung, Leistungsanalyse as Analyse } from "@/lib/engine/leistungsanalyse";
import { benchmarkWertAlsText } from "@/lib/ep/disziplinen";
import { formatPace } from "@/lib/format";
import { formatNote } from "@/lib/ep/disziplinen";
import { cn } from "@/lib/utils";

const PUNKT: Record<Bewertung, string> = {
  gut: "bg-status-green",
  mittel: "bg-status-yellow",
  kritisch: "bg-status-red",
  unbekannt: "bg-muted-foreground/40",
};

const BEDARF_FARBE: Record<string, string> = {
  hoch: "text-status-red",
  mittel: "text-status-yellow",
  gering: "text-status-green",
  unbekannt: "text-muted-foreground",
};

function Abschnitt({ titel, bewertung, children }: { titel: string; bewertung: Bewertung; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2 text-sm font-medium">
        <span className={cn("size-2 shrink-0 rounded-full", PUNKT[bewertung])} aria-hidden />
        {titel}
        <span className="sr-only">: {bewertung}</span>
      </div>
      <div className="pl-4 text-xs text-muted-foreground">{children}</div>
    </div>
  );
}

const wert = (v: number | null | undefined, einheit = "") => (v == null ? "nicht verfügbar" : `${v}${einheit}`);

/**
 * Leistungsanalyse aus Garmin-Daten + Benchmarks (Benchmarks-Tab). Alle
 * Werte stammen aus der eigenen DB; Schätzungen sind gekennzeichnet.
 */
export function Leistungsanalyse() {
  const demo = useIstDemo();
  const [a, setA] = useState<Analyse | null>(null);
  const [fehler, setFehler] = useState(false);

  useEffect(() => {
    if (demo) return;
    fetch("/api/analyse")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setA)
      .catch(() => setFehler(true));
  }, [demo]);

  if (demo) return null;
  if (fehler) return <p className="text-xs text-muted-foreground">Leistungsanalyse nicht verfügbar.</p>;
  if (!a) return <div className="h-40 animate-pulse rounded-xl bg-muted" />;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Leistungsanalyse · EP-Vorbereitung
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3.5">
        <Abschnitt titel="Ausdauer" bewertung={a.ausdauer.bewertung}>
          {a.ausdauer.text}
          {a.ausdauer.laeufeProWoche != null && <div className="stat-mono mt-0.5">
            {wert(a.ausdauer.laeufeProWoche)} Läufe/Woche · {wert(a.ausdauer.kmProWoche, " km")}/Woche · längster{" "}
            {wert(a.ausdauer.laengsterLaufMin, " Min")}
            {a.ausdauer.fuenfKmS != null && <> · Pace {formatPace(a.ausdauer.fuenfKmS / 5)}</>}
          </div>}
        </Abschnitt>
        <Abschnitt titel="Belastungsverträglichkeit" bewertung={a.belastung.bewertung}>
          {a.belastung.text}
        </Abschnitt>
        <Abschnitt titel="Erholung" bewertung={a.erholung.bewertung}>
          {a.erholung.text}
          {a.erholung.bewertung !== "unbekannt" && <div className="stat-mono mt-0.5">
            HRV {wert(a.erholung.hrvMittel7)} (4 Wo {wert(a.erholung.hrvMittel28)}) · Ruhepuls {wert(a.erholung.ruhepulsMittel7)} ·
            Schlaf {wert(a.erholung.schlafScore7)} / {wert(a.erholung.schlafDauer7H, " h")} · Body Battery{" "}
            {wert(a.erholung.bodyBattery7)} · Stress {wert(a.erholung.stress7)} · Readiness {wert(a.erholung.readiness7)}
          </div>}
          <div className="mt-0.5">
            Trainingsstatus: {a.erholung.trainingsstatus ?? "nicht verfügbar"} · Erholungszeit:{" "}
            {a.erholung.erholungszeitH != null ? `${a.erholung.erholungszeitH} h` : "nicht verfügbar"}
          </div>
        </Abschnitt>
        <Abschnitt titel="Rumpfstabilität" bewertung={a.rumpf.bewertung}>
          {a.rumpf.text}
        </Abschnitt>
        {(a.ausdauerSchwaechen.length > 0 || a.kraftSchwaechen.length > 0) && (
          <div className="space-y-1">
            <div className="text-sm font-medium">EP-Schwächen</div>
            <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
              {[...a.ausdauerSchwaechen, ...a.kraftSchwaechen].map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="space-y-1.5">
          <div className="text-sm font-medium">Trainingsbedarf & realistische Steigerung bis zur EP</div>
          <div className="space-y-1.5">
            {a.disziplinen.map((d) => (
              <div key={d.id} className="rounded-lg bg-muted px-3 py-2 text-xs">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium">{d.name}</span>
                  <span className={cn("text-[10px] font-medium uppercase tracking-[0.06em]", BEDARF_FARBE[d.bedarf])}>
                    Bedarf {d.bedarf}
                  </span>
                </div>
                <div className="text-muted-foreground">
                  {d.messwert != null ? (
                    <span className="stat-mono">
                      {benchmarkWertAlsText({ disziplin: d.id, wert: d.messwert })} · Note {formatNote(d.note)} ·{" "}
                    </span>
                  ) : null}
                  {d.einordnung}
                </div>
                {d.steigerung && <div className="text-dim-foreground">Richtwert bis zur EP: {d.steigerung.text}</div>}
              </div>
            ))}
          </div>
          <p className="text-[10px] text-dim-foreground">
            Richtwerte sind Heuristiken für gut trainierte Athleten, keine Prognose. Die EP-Noten im Dashboard zeigen nur
            echte Messungen. Trainingsstatus und Erholungszeit stammen aus Garmin-Rohdaten und fehlen, wenn Garmin sie
            nicht liefert.
          </p>
        </div>
        {a.prioritaeten.length > 0 && (
          <div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs">
            <span className="font-medium">Prioritäten im Plan:</span> {a.prioritaeten.join(" · ")}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
