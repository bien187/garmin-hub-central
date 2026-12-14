"use client";
import { feature } from "@/config/athlet";

import { useEffect, useMemo, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Card } from "@/components/ui/card";
import { KachelKopf } from "@/components/ui/kachel";
import { BodyMap } from "./body-map";
import { GewichtBereich } from "./gewicht-bereich";
import { MiniSparkline } from "@/components/dashboard/fitness-chart";
import {
  BELASTBAR_PROZENT,
  erschoepfungFarbe,
  erschoepfungsStufe,
  ERSCHOEPFUNGS_STUFEN,
  MUSKEL_NAME,
  MUSKELGRUPPEN,
  MuskelId,
} from "@/lib/engine/muscle";
import { acwrZone, tsbZone } from "@/lib/engine/fitness";
import { formatDatumLang, isoDatum } from "@/lib/format";
import { cn } from "@/lib/utils";

interface BodyDaten {
  heute: Record<string, number>;
  belastbarInH: Record<string, number>;
  sparklines: Record<string, { datum: string; wert: number }[]>;
  beitraege: {
    activityId: number;
    name: string | null;
    typ: string;
    startZeit: string;
    lasten: Partial<Record<MuskelId, number>>;
  }[];
  systemisch: {
    tsb: number | null;
    acwr: number | null;
    hrvTrend: { datum: string; hrv: number | null }[];
  };
}

/** Smart Weight Tracking (Waage) nur mit features.gewicht (Ben) */
const GEWICHT = feature("gewicht");

/** „in ~14 h" bzw. ab anderthalb Tagen „in ~2 Tagen" */
function belastbarText(stunden: number | undefined): string {
  if (stunden == null) return "Erholung nicht verfügbar";
  if (stunden <= 0) return "voll belastbar";
  if (stunden < 36) return `voll belastbar in ~${stunden} h`;
  return `voll belastbar in ~${Math.round((stunden / 24) * 2) / 2} Tagen`;
}

export function BodyTab() {
  const [daten, setDaten] = useState<BodyDaten | null>(null);
  const [ausgewaehlt, setAusgewaehlt] = useState<MuskelId | null>(null);

  useEffect(() => {
    fetch("/api/body")
      .then((r) => r.json())
      .then(setDaten)
      .catch(() => setDaten(null));
  }, []);

  const beitraegeFuer = useMemo(() => {
    if (!daten || !ausgewaehlt) return [];
    return daten.beitraege
      .filter((b) => (b.lasten[ausgewaehlt] ?? 0) > 1)
      .sort((a, b) => (b.lasten[ausgewaehlt] ?? 0) - (a.lasten[ausgewaehlt] ?? 0));
  }, [daten, ausgewaehlt]);

  const kopf = (
    <header className="space-y-1">
      <h1 className="text-[24px] leading-tight font-medium tracking-tight md:text-[28px]">Körper</h1>
      <nav aria-label="Bereiche" className="flex gap-4 text-[13px] text-muted-foreground">
        <a href="#muskeln" className="flex min-h-9 items-center hover:text-foreground">
          Muskeln &amp; Erholung
        </a>
        {GEWICHT && (
          <a href="#gewicht" className="flex min-h-9 items-center hover:text-foreground">
            Gewicht
          </a>
        )}
      </nav>
    </header>
  );

  /* Reihenfolge: Muskeln & Erholung oben, darunter das Gewicht (zugeklappt).
     Ein gemeinsamer Aufbau für Laden und fertig, damit die Gewichtskarte an
     derselben Stelle bleibt und ihren Auf-/Zu-Zustand behält. */
  return (
    <div className="space-y-4">
      {kopf}
      {daten ? (
        <MuskelnUndErholung daten={daten} ausgewaehlt={ausgewaehlt} onSelect={setAusgewaehlt} />
      ) : (
        <div className="h-105 animate-pulse rounded-xl bg-card" />
      )}
      {GEWICHT && <GewichtBereich />}
      {daten && (
        <MuskelSheet daten={daten} ausgewaehlt={ausgewaehlt} beitraege={beitraegeFuer} onClose={() => setAusgewaehlt(null)} />
      )}
    </div>
  );
}

function MuskelnUndErholung({
  daten,
  ausgewaehlt,
  onSelect,
}: {
  daten: BodyDaten;
  ausgewaehlt: MuskelId | null;
  onSelect: (m: MuskelId | null) => void;
}) {
  /* Detailansicht: alle noch nicht voll belastbaren Muskeln, stärkste zuerst */
  const belastet = MUSKELGRUPPEN.map((g) => ({ id: g.id, wert: daten.heute[g.id] ?? 0 }))
    .filter((m) => m.wert > BELASTBAR_PROZENT)
    .sort((a, b) => b.wert - a.wert);
  const tsbInfo = daten.systemisch.tsb != null ? tsbZone(daten.systemisch.tsb) : null;
  const acwrInfo = acwrZone(daten.systemisch.acwr);
  const hrvWerte = daten.systemisch.hrvTrend.filter((h) => h.hrv != null);

  return (
    <>
      {/* Muskelstatus: Body-Map als Hero der Karte */}
      <Card id="muskeln" className="scroll-mt-4">
        <KachelKopf titel="Muskelstatus" untertitel="Rest-Erschöpfung · tippe auf einen Muskel" />
        <div className="px-(--card-spacing)">
        <BodyMap
          werte={daten.heute as Partial<Record<MuskelId, number>>}
          onSelect={onSelect}
          ausgewaehlt={ausgewaehlt}
        />
        {/* Legende: vier Stufen mit Grenzwerten; Farbe und Text zusammen */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
          {ERSCHOEPFUNGS_STUFEN.map((s, i) => (
            <span key={s.id} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ background: s.farbe }} />
              {s.label}
              <span className="text-dim-foreground">
                {i === ERSCHOEPFUNGS_STUFEN.length - 1 ? `> ${ERSCHOEPFUNGS_STUFEN[i - 1].bis} %` : `≤ ${s.bis} %`}
              </span>
            </span>
          ))}
        </div>
        <div className="mt-4 border-t border-border/60 pt-3">
          <div className="mb-1 text-xs text-muted-foreground">Noch nicht voll belastbar</div>
          {belastet.length === 0 ? (
            <p className="py-2 text-sm text-muted-foreground">Alle Muskeln sind voll belastbar.</p>
          ) : (
            <ul>
              {belastet.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(m.id)}
                    className="flex min-h-11 w-full items-center gap-2.5 text-left text-sm"
                  >
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: erschoepfungFarbe(m.wert) }} />
                    <span className="min-w-0 flex-1 truncate">{MUSKEL_NAME[m.id]}</span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {belastbarText(daten.belastbarInH[m.id]).replace("voll belastbar ", "")}
                    </span>
                    <span className="stat-mono w-10 shrink-0 text-right text-xs">{Math.round(m.wert)} %</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="mt-2 text-center text-[10px] text-dim-foreground">
          Modellbasierte Schätzung aus Kraft- und Ausdauereinheiten — kein Messwert.
        </p>
        </div>
      </Card>

      {/* Systemische Ermüdung */}
      <Card>
        <KachelKopf titel="Systemische Ermüdung" untertitel="Form, Belastungsverhältnis und HRV" />
        <div className="grid grid-cols-3 gap-4 px-(--card-spacing)">
          <div className="min-w-0">
            <div className="text-xs text-muted-foreground">TSB</div>
            <div
              className={cn(
                "stat-display text-xl",
                tsbInfo === "warnung" && "text-status-red",
                tsbInfo === "frisch" && "text-status-green"
              )}
            >
              {daten.systemisch.tsb != null
                ? `${daten.systemisch.tsb > 0 ? "+" : ""}${Math.round(daten.systemisch.tsb)}`
                : "–"}
            </div>
            <div className="text-[10px] text-muted-foreground">
              {tsbInfo === "warnung"
                ? "< −20: Erholung!"
                : tsbInfo === "frisch"
                  ? "frisch"
                  : tsbInfo === "produktiv"
                    ? "produktiv"
                    : "ermüdet"}
            </div>
          </div>
          <div className="min-w-0">
            <div className="text-xs text-muted-foreground">ACWR</div>
            <div
              className={cn(
                "stat-display text-xl",
                acwrInfo === "gefahr" && "text-status-red",
                acwrInfo === "erhoeht" && "text-status-orange",
                acwrInfo === "sweetspot" && "text-status-green"
              )}
            >
              {daten.systemisch.acwr?.toFixed(2) ?? "–"}
            </div>
            <div className="text-[10px] text-muted-foreground">
              {acwrInfo === "gefahr"
                ? "> 1.5 Verletzungswarnung!"
                : acwrInfo === "erhoeht"
                  ? "erhöht"
                  : acwrInfo === "sweetspot"
                    ? "Sweet Spot"
                    : acwrInfo === "unter"
                      ? "unterfordert"
                      : "zu wenig Daten"}
            </div>
          </div>
          <div className="min-w-0">
            <div className="text-xs text-muted-foreground">HRV 7 Tage</div>
            {hrvWerte.length >= 2 ? (
              <MiniSparkline
                daten={hrvWerte as unknown as Record<string, unknown>[]}
                dataKey="hrv"
              />
            ) : (
              <div className="stat-display text-xl">–</div>
            )}
          </div>
        </div>
      </Card>

    </>
  );
}

/** Bottom-Sheet pro Muskel — nicht-modal, damit der Körper sichtbar
    und klickbar bleibt (Muskel-Wechsel ohne Schliessen) */
function MuskelSheet({
  daten,
  ausgewaehlt,
  beitraege: beitraegeFuer,
  onClose,
}: {
  daten: BodyDaten;
  ausgewaehlt: MuskelId | null;
  beitraege: BodyDaten["beitraege"];
  onClose: () => void;
}) {
  const wert = ausgewaehlt ? (daten.heute[ausgewaehlt] ?? 0) : 0;
  return (
    <Sheet
      modal={false}
      open={ausgewaehlt != null}
      onOpenChange={(o) => !o && onClose()}
    >
      <SheetContent
        side="bottom"
        overlay={false}
        className="max-h-[55dvh] overflow-y-auto border-t-2 border-primary/30 pb-safe"
        onInteractOutside={(e) => {
          // Klick auf die Body-Map: Muskel wechseln statt schliessen
          if ((e.target as HTMLElement | null)?.closest("svg")) e.preventDefault();
        }}
      >
        {ausgewaehlt && (
          <>
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2.5">
                <span
                  className="size-3.5 rounded-full"
                  style={{ background: erschoepfungFarbe(wert) }}
                />
                {MUSKEL_NAME[ausgewaehlt]}
              </SheetTitle>
              <SheetDescription>
                Rest-Erschöpfung {Math.round(wert)} % ({erschoepfungsStufe(wert).label}) ·{" "}
                {wert <= BELASTBAR_PROZENT ? "voll belastbar" : belastbarText(daten.belastbarInH[ausgewaehlt])}
              </SheetDescription>
            </SheetHeader>
            <div className="space-y-4 px-4 pb-6">
              {(daten.sparklines[ausgewaehlt]?.length ?? 0) >= 2 && (
                <div>
                  <div className="mb-1 text-xs text-muted-foreground">Verlauf 14 Tage</div>
                  <MiniSparkline
                    daten={
                      daten.sparklines[ausgewaehlt] as unknown as Record<string, unknown>[]
                    }
                    dataKey="wert"
                    farbe={erschoepfungFarbe(wert)}
                  />
                </div>
              )}
              <div>
                <div className="mb-1.5 text-xs text-muted-foreground">
                  Beiträge der letzten 7 Tage
                </div>
                {beitraegeFuer.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    Keine nennenswerte Belastung in den letzten 7 Tagen.
                  </p>
                )}
                <div className="space-y-1.5">
                  {beitraegeFuer.map((b) => (
                    <div
                      key={b.activityId}
                      className="flex items-center justify-between rounded-xl bg-surface px-3 py-2 text-sm"
                    >
                      <div className="min-w-0">
                        <div className="truncate">{b.name ?? b.typ}</div>
                        <div className="text-[10px] text-muted-foreground">
                          {formatDatumLang(isoDatum(new Date(b.startZeit)))}
                        </div>
                      </div>
                      <span className="stat-mono ml-3 shrink-0 text-xs">
                        +{Math.round(b.lasten[ausgewaehlt] ?? 0)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
