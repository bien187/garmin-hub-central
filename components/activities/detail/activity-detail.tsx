"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DemoDeaktiviert, useAppPfad, useIstDemo } from "@/components/basis-pfad";
import { RefreshCw, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { ConfirmSheet } from "@/components/ui/sheet-confirm";
import { useActivityDelete } from "../use-activity-delete";
import { FlyoverApi, FlyoverMap, FlyoverStreams } from "./flyover-map";
import { hatKoordinaten } from "@/lib/engine/flyover";
import { FlyoverGraph } from "./flyover-graph";
import { RadAbschnitt } from "./rad-abschnitt";
import { SkiAbschnitt } from "./ski-abschnitt";
import { AktivitaetTagebuch } from "@/components/rs/aktivitaet-tagebuch";
import { athlet, feature } from "@/config/athlet";

/** RS-Trainingssystem (Joël): Tagebuch und Beschwerden zur Aktivität */
const RS_SYSTEM = feature("rsTrainingssystem");
import type { RadAnalyse } from "@/lib/engine/rad-analyse";
import type { SkiAnalyse } from "@/lib/engine/ski-analyse";
import { ElevationChart } from "./elevation-chart";
import { BodyMap } from "@/components/body/body-map";
import {
  hatErkannteSaetze,
  kraftSatzAusZeile,
  lastenKrafteinheit,
  MUSKEL_NAME,
  MUSKEL_TEMPLATES,
  MuskelId,
  type Lasten,
  type MuskelQuelle,
  uebungAnzeigeName,
} from "@/lib/engine/muscle";
import { MUSKEL_KALIBRIERUNG } from "@/lib/engine/muskel-athlet";
import type { ZonenSatz } from "@/lib/hr-zonen";
import {
  formatDauer,
  formatDatumLang,
  formatKm,
  formatPace,
  isoDatum,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { SportIcon } from "@/components/sport-icon";
import { sportName } from "@/lib/engine/sport";

interface DetailDaten {
  aktivitaet: {
    id: number;
    typ: string;
    name: string | null;
    startZeit: string;
    dauerS: number;
    distanzM: number | null;
    hmAuf: number | null;
    hmAb: number | null;
    avgHr: number | null;
    maxHr: number | null;
    avgPace: number | null;
    kalorien: number | null;
    trainingseffektAerob: number | null;
    vo2maxWert: number | null;
    syncedAt: string | null;
    manualMuscleTemplate: string | null;
  };
  streams: FlyoverStreams | null;
  saetze: {
    id: string;
    uebungName: string;
    /** genauer Garmin-Übungsname (fehlt in älteren Daten) */
    garminName?: string | null;
    saetze: number;
    wdh: number | null;
    gewichtKg: number | null;
    muskelgruppen: string[];
  }[];
  /** Muskel-Last nach derselben Regel wie die Körperkarte (fehlt in der Demo) */
  muskelLasten?: Lasten | null;
  muskelQuelle?: MuskelQuelle | null;
  metriken: {
    gapPaceSKm: number | null;
    istPaceSKm: number | null;
    entkopplung: number | null;
    effizienzIndex: number | null;
    zonenZeit: { zone: string; sekunden: number }[] | null;
    zonen: ZonenSatz | null;
    splits: { km: number; zeitS: number; paceSKm: number; hmAuf: number }[];
    /** nur bei Radfahrten mit features.radAnalyse (Jere) */
    rad?: RadAnalyse | null;
    /** Skitag (Piste/Skitour): eigene Auswertung statt Laufmetriken; ski = null ohne Zeitreihen */
    istSki?: boolean;
    ski?: SkiAnalyse | null;
  };
}

const ZONEN_FARBEN: Record<string, string> = {
  Z1: "var(--chart-3)",
  Z2: "var(--primary)",
  Z3: "var(--status-yellow)",
  Z4: "var(--coral)",
  Z5: "var(--status-red)",
};

export function ActivityDetail({ id }: { id: string }) {
  const router = useRouter();
  const pfad = useAppPfad();
  const demo = useIstDemo();
  const loeschen = useActivityDelete();
  const toast = useToast();
  const [daten, setDaten] = useState<DetailDaten | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [flyover, setFlyover] = useState<FlyoverApi | null>(null);
  const [loeschenOffen, setLoeschenOffen] = useState(false);
  const [aktualisiert, setAktualisiert] = useState(false);

  const ladeDetail = useCallback(async () => {
    const r = await fetch(`/api/activities/${id}`);
    if (!r.ok) throw new Error((await r.json()).error ?? "Fehler");
    return (await r.json()) as DetailDaten;
  }, [id]);

  useEffect(() => {
    ladeDetail()
      .then(setDaten)
      .catch((e) => setFehler(e.message));
  }, [ladeDetail]);

  async function setzeTemplate(template: string | null) {
    // optimistisch
    setDaten((d) => (d ? { ...d, aktivitaet: { ...d.aktivitaet, manualMuscleTemplate: template } } : d));
    const res = await fetch(`/api/activities/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ manualMuscleTemplate: template }),
    }).catch(() => null);
    if (res && res.ok) {
      setDaten(await ladeDetail());
      toast({ message: template ? "Template zugewiesen." : "Template entfernt." });
    } else {
      toast({ message: "Konnte Template nicht speichern.", variant: "error" });
    }
  }

  async function aktualisieren() {
    setAktualisiert(true);
    try {
      const res = await fetch(`/api/activities/${id}/resync`, { method: "POST" });
      const d = await res.json();
      if (d.code === "not_found_at_garmin") {
        toast({
          message: "Bei Garmin nicht mehr vorhanden.",
          actionLabel: "Aus Hub entfernen",
          onAction: () => {
            loeschen(Number(id));
            router.push(pfad("/activities"));
          },
        });
        return;
      }
      if (!res.ok || !d.ok) throw new Error(d.error ?? "Fehler");
      setDaten(await ladeDetail());
      toast({ message: "Aktivität aktualisiert." });
    } catch {
      toast({ message: "Aktualisieren fehlgeschlagen.", variant: "error" });
    } finally {
      setAktualisiert(false);
    }
  }

  if (fehler) {
    return <p className="p-6 text-sm text-status-red">{fehler}</p>;
  }
  if (!daten) {
    return (
      <div className="space-y-3 p-4 md:p-6">
        <div className="h-8 w-64 animate-pulse rounded bg-muted" />
        <div className="h-80 animate-pulse rounded-xl bg-muted" />
        <div className="h-40 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  const a = daten.aktivitaet;
  const m = daten.metriken;
  const istKraftTyp = a.typ.includes("strength") || a.typ.includes("fitness");
  const zonenGesamt = m.zonenZeit?.reduce((s, z) => s + z.sekunden, 0) ?? 0;
  const hatStrecke = hatKoordinaten(daten.streams);

  /* Muskel-Lasten dieser Einheit für die Mini-Body-Map — vom Server nach
     derselben Regel wie die Körperkarte (Sätze > Vorlage > geplante Einheit).
     Ohne Serverwert (Demo) dieselbe Regel im Browser, ohne Plan. */
  const kraftSaetze = istKraftTyp ? daten.saetze.map(kraftSatzAusZeile) : [];
  const saetzeErkannt = hatErkannteSaetze(kraftSaetze);
  const ausPlan = daten.muskelQuelle === "plan";
  const kraftLasten: Lasten =
    daten.muskelLasten && (istKraftTyp || ausPlan)
      ? daten.muskelLasten
      : !istKraftTyp
        ? {}
        : lastenKrafteinheit({
            saetze: kraftSaetze,
            template: a.manualMuscleTemplate,
            trimp: a.manualMuscleTemplate ? 60 : 55,
            koerpergewichtKg: athlet.profil.gewichtKg,
            referenzSaetze: MUSKEL_KALIBRIERUNG.referenzSaetze,
          });
  const hatMuskelLast = Object.keys(kraftLasten).length > 0;
  const muskelKarte = (
    <Card>
      <CardHeader className="pb-1">
        <CardTitle className="abschnitt-titel">
          Belastete Muskeln
        </CardTitle>
      </CardHeader>
      <CardContent>
        <BodyMap werte={kraftLasten} mini className="h-44" />
        <div className="mt-2 flex flex-wrap gap-x-2 gap-y-1">
          {Object.entries(kraftLasten)
            .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
            .slice(0, 8)
            .map(([id, last]) => (
              <span
                key={id}
                className="text-[11px] text-muted-foreground"
              >
                {MUSKEL_NAME[id as MuskelId]} {Math.round(last ?? 0)}
              </span>
            ))}
        </div>
        {ausPlan && (
          <p className="mt-2 text-[11px] text-muted-foreground">
            Ohne erkannte Sätze geschätzt aus der geplanten Einheit.
          </p>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 pt-5 pb-8 md:px-8 md:pt-8">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2">
          <SportIcon typ={a.typ} groesse="sm" className="mt-1" />
          <div className="min-w-0">
          <div className="text-xs text-muted-foreground">
            {formatDatumLang(isoDatum(new Date(a.startZeit)))} · {sportName(a.typ)}
          </div>
          <h1 className="text-[22px] leading-tight font-medium tracking-tight md:text-[26px]">
            {a.name ?? sportName(a.typ)}
          </h1>
          <div className="stat-mono mt-0.5 text-[10px] text-dim-foreground">
            {a.syncedAt
              ? `zuletzt synchronisiert · ${new Date(a.syncedAt).toLocaleString("de-CH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`
              : "noch nicht einzeln aktualisiert"}
          </div>
          </div>
        </div>
        {/* Aktualisieren/Löschen gibt es in der Demo nicht */}
        {!demo && (
        <div className="flex shrink-0 items-center gap-1">
          <button
            aria-label="Von Garmin aktualisieren"
            disabled={aktualisiert}
            onClick={aktualisieren}
            className="flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
          >
            <RefreshCw className={cn("size-4.5", aktualisiert && "gh-spin")} />
          </button>
          <button
            aria-label="Aktivität löschen"
            onClick={() => setLoeschenOffen(true)}
            className="flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface hover:text-status-red"
          >
            <Trash2 className="size-4.5" />
          </button>
        </div>
        )}
      </div>

      <ConfirmSheet
        open={loeschenOffen}
        onClose={() => setLoeschenOffen(false)}
        title="Aktivität aus dem Hub entfernen?"
        description={
          <>
            «{a.name ?? a.typ}» wird nur hier ausgeblendet. Bei Garmin Connect
            bleibt sie bestehen. Rückgängig direkt danach möglich.
          </>
        }
        confirmLabel="Entfernen"
        danger
        onConfirm={() => {
          loeschen(a.id, {
            onRestore: () => router.push(pfad(`/activities/${a.id}`)),
          });
          router.push(pfad("/activities"));
        }}
      />

      {/* Kernmetriken — Skitage mit eigenen Kennzahlen statt Laufmetriken */}
      {m.istSki ? (
        <div className="grid grid-cols-3 gap-x-4 gap-y-4 border-y border-border py-4 sm:grid-cols-5">
          <Stat label="Dauer" wert={formatDauer(a.dauerS)} />
          {m.ski && <Stat label="Abfahrten" wert={`${m.ski.abfahrten.length}`} />}
          {(m.ski != null || a.hmAb != null) && (
            <Stat
              label="Hm abwärts"
              wert={`${Math.round(m.ski?.hmAbfahrt ?? a.hmAb ?? 0).toLocaleString("de-CH")} m`}
            />
          )}
          {m.ski?.pistenKm != null && <Stat label="Pisten-km" wert={`${m.ski.pistenKm.toFixed(1)} km`} />}
          {m.ski?.kmhMax != null && <Stat label="Max" wert={`${m.ski.kmhMax.toFixed(0)} km/h`} hebe />}
          {m.ski?.kmhSchnitt != null && <Stat label="Ø Abfahrt" wert={`${m.ski.kmhSchnitt.toFixed(0)} km/h`} />}
          {a.avgHr != null && <Stat label="Ø HR" wert={`${Math.round(a.avgHr)}`} />}
          {a.kalorien != null && <Stat label="kcal" wert={`${Math.round(a.kalorien)}`} />}
        </div>
      ) : (
      <div className="grid grid-cols-3 gap-x-4 gap-y-4 border-y border-border py-4 sm:grid-cols-5">
        <Stat label="Dauer" wert={formatDauer(a.dauerS)} />
        {a.distanzM != null && a.distanzM > 100 && (
          <Stat label="Distanz" wert={formatKm(a.distanzM)} />
        )}
        {m.istPaceSKm != null && !istKraftTyp && (
          <Stat label="Pace" wert={formatPace(m.istPaceSKm)} />
        )}
        {m.gapPaceSKm != null && <Stat label="GAP" wert={formatPace(m.gapPaceSKm)} hebe />}
        {a.avgHr != null && <Stat label="Ø HR" wert={`${Math.round(a.avgHr)}`} />}
        {a.hmAuf != null && a.hmAuf > 10 && (
          <Stat label="Aufstieg" wert={`${Math.round(a.hmAuf)} m`} />
        )}
        {a.kalorien != null && <Stat label="kcal" wert={`${Math.round(a.kalorien)}`} />}
        {m.effizienzIndex != null && (
          <Stat label="EF" wert={m.effizienzIndex.toFixed(2)} hebe />
        )}
        {m.entkopplung != null && (
          <Stat
            label="Entkopplung"
            wert={`${(m.entkopplung * 100).toFixed(1)} %`}
            farbe={m.entkopplung < 0.05 ? "text-status-green" : "text-status-orange"}
          />
        )}
        {a.vo2maxWert != null && <Stat label="VO₂max" wert={a.vo2maxWert.toFixed(1)} />}
      </div>
      )}

      {RS_SYSTEM && !demo && <AktivitaetTagebuch activityId={a.id} />}

      {/* 3D-Flyover — nur wenn die Aktivität überhaupt eine Strecke hat.
          Halleneinheiten liefern für lat/lng JSON-null statt eines Arrays. */}
      {hatStrecke && (
        <FlyoverMap streams={daten.streams!} typ={a.typ} onBereit={setFlyover} />
      )}

      {/* Verlaufsgraph (Höhe + Herzfrequenz + Pace) unter der Karte.
          Läuft der Flyover, wandert der Indikator synchron mit; scrubben
          steuert die Kamera. Fallback auf das statische Höhenprofil, wenn
          die Flyover-Engine (noch) keinen Track liefert. */}
      {hatStrecke && !istKraftTyp && (
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="abschnitt-titel">
              Verlauf {flyover ? (m.istSki ? "· Höhe · Herzfrequenz · Tempo" : "· Höhe · Herzfrequenz · Pace") : "· Höhenprofil"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {flyover ? (
              <FlyoverGraph
                track={flyover.track}
                daten={flyover.graphDaten}
                tVideoRef={flyover.tVideoRef}
                videoDauerS={flyover.videoDauerS}
                onScrub={flyover.seek}
                heightPx={132}
                tempoKmh={m.rad != null || m.istSki === true}
              />
            ) : (
              <ElevationChart streams={daten.streams!} />
            )}
          </CardContent>
        </Card>
      )}

      {/* Skitag: Zeitaufteilung, Höhen, Abfahrten */}
      {m.istSki && <SkiAbschnitt ski={m.ski ?? null} startZeit={a.startZeit} />}

      {/* HR-Zonen */}
      {m.zonenZeit && zonenGesamt > 0 && (
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="abschnitt-titel">
              Herzfrequenz-Zonen
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            {m.zonenZeit.map((z) => {
              const grenze = m.zonen?.[z.zone.toLowerCase() as "z1"];
              return (
                <div key={z.zone} className="flex items-center gap-2 text-xs">
                  <span className="w-6 font-medium">{z.zone}</span>
                  {grenze && (
                    <span className="stat-mono w-16 text-[10px] text-dim-foreground">
                      {grenze.von}–{grenze.bis}
                    </span>
                  )}
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-border">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${(z.sekunden / zonenGesamt) * 100}%`,
                        background: ZONEN_FARBEN[z.zone],
                      }}
                    />
                  </div>
                  <span className="stat-mono w-14 text-right text-muted-foreground">
                    {formatDauer(z.sekunden)}
                  </span>
                </div>
              );
            })}
            <p className="pt-0.5 text-[10px] text-muted-foreground">
              {m.zonen?.quelle === "garmin"
                ? `Zonengrenzen aus Garmin (${m.zonen.sport}) — identisch mit der Uhr.`
                : "Karvonen-Schätzung — für identische Grenzen wie auf der Uhr die Zonen unter Einstellungen von Garmin holen."}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Radfahrten: radspezifische Auswertung (nur mit features.radAnalyse) */}
      {m.rad && <RadAbschnitt rad={m.rad} />}

      {/* Splits */}
      {m.splits.length > 0 && (
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="abschnitt-titel">
              Splits
            </CardTitle>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-1 font-normal">km</th>
                  <th className="py-1 font-normal">Pace</th>
                  <th className="py-1 text-right font-normal">Hm</th>
                  <th className="w-1/2 py-1 pl-3 font-normal" />
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const schnellste = Math.min(...m.splits.map((s) => s.paceSKm));
                  return m.splits.map((s) => (
                    <tr key={s.km} className="border-t border-border/60">
                      <td className="stat-mono py-1">{s.km}</td>
                      <td className="stat-mono py-1">{formatPace(s.paceSKm)}</td>
                      <td className="stat-mono py-1 text-right text-muted-foreground">
                        {s.hmAuf > 0 ? `+${s.hmAuf}` : "–"}
                      </td>
                      <td className="py-1 pl-3">
                        <div
                          className="h-1.5 rounded-full bg-coral/70"
                          style={{ width: `${Math.max(8, (schnellste / s.paceSKm) * 100)}%` }}
                        />
                      </td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Krafttraining ohne erkannte Übungen: manuelles Muskel-Template.
          Mit erkannten Sätzen zählen immer die Sätze (lastenKrafteinheit). */}
      {istKraftTyp && !saetzeErkannt && (
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="abschnitt-titel">
              Muskel-Template
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-2 text-xs text-muted-foreground">
              {daten.saetze.length > 0
                ? "Garmin hat die Übungen nicht erkannt — weise die Belastung manuell zu."
                : "Keine Übungsdetails von Garmin — weise die Belastung manuell zu."}
            </p>
            <div className="flex flex-wrap gap-1">
              <button
                disabled={demo}
                onClick={() => setzeTemplate(null)}
                className={cn(
                  "min-h-10 rounded-md px-3 text-[13px] transition-colors",
                  a.manualMuscleTemplate == null
                    ? "bg-surface text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Automatisch
              </button>
              {MUSKEL_TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  disabled={demo}
                  onClick={() => setzeTemplate(t.id)}
                  className={cn(
                    "min-h-10 rounded-md px-3 text-[13px] transition-colors",
                    a.manualMuscleTemplate === t.id
                      ? "bg-surface text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {t.name}
                </button>
              ))}
            </div>
            {demo && <DemoDeaktiviert className="mt-2" />}
          </CardContent>
        </Card>
      )}

      {/* Krafttraining: Sätze + belastete Muskeln */}
      {istKraftTyp && daten.saetze.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card>
            <CardHeader className="pb-1">
              <CardTitle className="abschnitt-titel">
                Sätze
              </CardTitle>
            </CardHeader>
            <CardContent>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="py-1 font-normal">Übung</th>
                    <th className="py-1 text-right font-normal">Wdh</th>
                    <th className="py-1 text-right font-normal">kg</th>
                  </tr>
                </thead>
                <tbody>
                  {daten.saetze.map((s) => (
                    <tr key={s.id} className="border-t border-border/60">
                      <td className="py-1.5">
                        {uebungAnzeigeName(s.garminName, s.uebungName)}
                      </td>
                      <td className="stat-mono py-1.5 text-right">{s.wdh ?? "–"}</td>
                      <td className="stat-mono py-1.5 text-right">
                        {s.gewichtKg != null ? s.gewichtKg.toFixed(0) : "KG"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
          {hatMuskelLast && muskelKarte}
        </div>
      )}

      {/* Ohne Sätze, aber mit Schätzung aus der geplanten Einheit (z. B. Rumpf-Tag als „andere Aktivität") */}
      {daten.saetze.length === 0 && ausPlan && hatMuskelLast && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{muskelKarte}</div>
      )}
    </div>
  );
}

function Stat({
  label,
  wert,
  hebe,
  farbe,
}: {
  label: string;
  wert: string;
  hebe?: boolean;
  farbe?: string;
}) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-muted-foreground">
        {label}
        {hebe && <span className="ml-1 text-primary">·</span>}
      </div>
      <div className={`stat-display mt-0.5 text-[17px] leading-tight ${farbe ?? ""}`}>{wert}</div>
    </div>
  );
}
