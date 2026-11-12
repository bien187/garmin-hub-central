"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  Info,
  Lock,
  NotebookPen,
  RefreshCw,
  Send,
  Watch,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SheetShell } from "@/components/ui/sheet-confirm";
import { useToast } from "@/components/ui/toast";
import { TagebuchKontext, TagebuchSheet } from "@/components/tagebuch/tagebuch-sheet";
import { tagebuchTypFuerPlan } from "@/lib/engine/tagebuch";
import { addTage, formatDatum, heuteIso, montagVon, tageDiff } from "@/lib/format";
import { cn } from "@/lib/utils";
import { fehlerText } from "@/lib/fehler";
import { EinheitDetail } from "./einheit-detail";
import { istErsatz, istPushbar, istVerschoben, PlanEinheitDto, TYP_FARBEN, TYP_LABEL, ZonenDto } from "./typen";

interface PhaseDto {
  nr: number;
  name: string;
  von: string;
  bis: string;
}

interface PlanDaten {
  montag: string;
  phase: PhaseDto & { fokus: string };
  phasen: PhaseDto[];
  einheiten: PlanEinheitDto[];
  hinweise: string[];
  geplanteMin: number;
  budgetMin: number;
  zonen: ZonenDto;
}

const WOCHENTAGE = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

function stunden(min: number): string {
  return `${Math.round(min / 6) / 10} h`;
}

/** Fünf Phasen als Balken — Breite nach Dauer, aktuelle Phase hervorgehoben */
function PhasenLeiste({ phasen, aktuell, heute }: { phasen: PhaseDto[]; aktuell: number; heute: string }) {
  return (
    <div className="flex gap-1" role="img" aria-label={`Phase ${aktuell} von ${phasen.length}`}>
      {phasen.map((p) => {
        const tage = tageDiff(p.von, p.bis) + 1;
        const anteil =
          heute > p.bis ? 1 : heute < p.von ? 0 : Math.min(1, (tageDiff(p.von, heute) + 1) / tage);
        return (
          <div
            key={p.nr}
            style={{ flexGrow: tage }}
            className={cn(
              "h-1.5 basis-0 overflow-hidden rounded-full bg-border",
              p.nr === aktuell && "ring-1 ring-primary/60 ring-offset-1 ring-offset-card"
            )}
          >
            <div className="h-full bg-primary" style={{ width: `${anteil * 100}%` }} />
          </div>
        );
      })}
    </div>
  );
}

export function WeekView() {
  const toast = useToast();
  const [woche, setWoche] = useState(() => montagVon(heuteIso()));
  const [daten, setDaten] = useState<PlanDaten | null>(null);
  const [ladeFehler, setLadeFehler] = useState<string | null>(null);
  const [laedt, setLaedt] = useState(false);
  const [generiert, setGeneriert] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [tagebuch, setTagebuch] = useState<TagebuchKontext | null>(null);
  const [vorschau, setVorschau] = useState(false);
  const [pushProgress, setPushProgress] = useState<{ done: number; total: number } | null>(null);
  const [fehlgeschlagen, setFehlgeschlagen] = useState<string[]>([]);

  const lade = useCallback(async () => {
    try {
      const res = await fetch(`/api/plan?woche=${woche}`);
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setLadeFehler(fehlerText(data, "Der Plan konnte nicht geladen werden."));
        return;
      }
      setLadeFehler(null);
      setDaten(data);
    } catch {
      setLadeFehler("Der Plan konnte nicht geladen werden — keine Verbindung?");
    }
  }, [woche]);

  useEffect(() => {
    setDaten(null);
    setLadeFehler(null);
    lade();
  }, [lade]);

  async function generiere() {
    setLaedt(true);
    setGeneriert(false);
    const res = await fetch("/api/plan/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wochenstart: woche }),
    }).catch(() => null);
    setLaedt(false);
    if (res?.ok) {
      setGeneriert(true);
      lade();
    } else {
      toast({
        message: "Generierung fehlgeschlagen — ist die Datenbank erreichbar?",
        variant: "error",
      });
    }
  }

  async function pushe(id: string) {
    const res = await fetch(`/api/plan/${id}/push`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    toast({
      message: res.ok
        ? (data.hinweis ?? "An Garmin gesendet.")
        : fehlerText(data, "Push fehlgeschlagen"),
      variant: res.ok ? "default" : "error",
    });
    lade();
  }

  /** Garmin-Sync-Flag pro Einheit umschalten */
  async function toggleSync(id: string, syncToGarmin: boolean) {
    setDaten((d) =>
      d
        ? { ...d, einheiten: d.einheiten.map((e) => (e.id === id ? { ...e, syncToGarmin } : e)) }
        : d
    );
    await fetch(`/api/plan/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ syncToGarmin }),
    }).catch(() => {});
  }

  /** Übertragung einer Einheit rückgängig machen */
  async function entfernenVonUhr(id: string) {
    const res = await fetch(`/api/plan/${id}/unpush`, { method: "POST" });
    if (res.ok) toast({ message: "Von der Uhr entfernt." });
    else toast({ message: "Entfernen fehlgeschlagen.", variant: "error" });
    lade();
  }

  /**
   * Ersetzte Einheit wiederherstellen. Gibt es am selben Tag genau eine
   * offene Ersatz-Einheit, wird sie mit entfernt — sonst bleibt alles stehen.
   */
  async function stelleWiederHer(e: PlanEinheitDto) {
    const res = await fetch(`/api/plan/${e.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "geplant" }),
    }).catch(() => null);
    if (!res?.ok) {
      toast({ message: "Wiederherstellen fehlgeschlagen.", variant: "error" });
      return;
    }
    const tag = daten?.einheiten.filter((x) => x.datum === e.datum) ?? [];
    const ersatz = tag.filter((x) => istErsatz(x) && x.status === "geplant");
    const ersetzte = tag.filter((x) => x.status === "ersetzt");
    if (ersatz.length === 1 && ersetzte.length === 1) {
      await fetch(`/api/plan/${ersatz[0].id}`, { method: "DELETE" }).catch(() => null);
    }
    toast({ message: "Ursprüngliche Einheit wiederhergestellt." });
    setDetailId(null);
    lade();
  }

  function oeffneTagebuch(e: PlanEinheitDto) {
    setTagebuch({
      plannedWorkoutId: e.id,
      activityId: e.matchedActivityId,
      datum: e.datum,
      typ: tagebuchTypFuerPlan(e.typ),
      titel: e.titel,
    });
  }

  /** Einheiten, die beim Sammel-Senden übertragen bzw. übersprungen werden */
  function partition(einheiten: PlanEinheitDto[]) {
    const aktive = einheiten.filter((e) => e.status !== "ersetzt");
    const zuSenden = aktive.filter((e) => e.syncToGarmin && istPushbar(e) && !e.garminWorkoutId);
    const bereits = aktive.filter((e) => e.garminWorkoutId != null);
    const uebersprungen = aktive.filter((e) => istPushbar(e) && !e.syncToGarmin);
    return { zuSenden, bereits, uebersprungen };
  }

  /** Sammel-Übertragung: sequenziell, mit Fortschritt + Teilfehler-Bericht */
  async function sendeAlle(ids: string[]) {
    setVorschau(false);
    setPushProgress({ done: 0, total: ids.length });
    const neuFehlgeschlagen: string[] = [];
    for (let i = 0; i < ids.length; i++) {
      const res = await fetch(`/api/plan/${ids[i]}/push`, { method: "POST" }).catch(
        () => null
      );
      const ok = res?.ok && (await res.json().catch(() => ({})))?.ok;
      if (!ok) neuFehlgeschlagen.push(ids[i]);
      setPushProgress({ done: i + 1, total: ids.length });
      await new Promise((r) => setTimeout(r, 400)); // Garmin schonen
    }
    setPushProgress(null);
    setFehlgeschlagen(neuFehlgeschlagen);
    await lade();
    const erfolg = ids.length - neuFehlgeschlagen.length;
    toast({
      message:
        neuFehlgeschlagen.length === 0
          ? `${erfolg} Einheiten an Garmin gesendet. Uhr synchronisieren.`
          : `${erfolg} gesendet, ${neuFehlgeschlagen.length} fehlgeschlagen.`,
      variant: neuFehlgeschlagen.length === 0 ? "default" : "error",
      actionLabel: neuFehlgeschlagen.length ? "Fehlgeschlagene erneut" : undefined,
      onAction: neuFehlgeschlagen.length
        ? () => sendeAlle(neuFehlgeschlagen)
        : undefined,
    });
  }

  const heute = heuteIso();
  const teile = daten ? partition(daten.einheiten) : null;
  const detail = daten?.einheiten.find((e) => e.id === detailId) ?? null;

  return (
    <div className="space-y-3">
      {/* Wochen-Navigation */}
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={() => setWoche(addTage(woche, -7))} aria-label="Vorherige Woche">
          <ChevronLeft className="size-4" />
        </Button>
        <div className="text-center">
          <div className="stat-display text-[17px]">
            {formatDatum(woche)} – {formatDatum(addTage(woche, 6))}
          </div>
          {woche !== montagVon(heute) && (
            <button
              type="button"
              onClick={() => setWoche(montagVon(heute))}
              className="text-[10px] font-medium uppercase tracking-[0.06em] text-primary"
            >
              Zur aktuellen Woche
            </button>
          )}
        </div>
        <Button variant="ghost" size="sm" onClick={() => setWoche(addTage(woche, 7))} aria-label="Nächste Woche">
          <ChevronRight className="size-4" />
        </Button>
      </div>

      {/* Phase + Zeitbudget der Woche */}
      {daten && (
        <div className="space-y-2 rounded-xl border border-border bg-card px-3 py-2.5">
          <div className="flex items-baseline justify-between gap-3">
            <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-primary">
              Phase {daten.phase.nr} von {daten.phasen.length} · {daten.phase.name}
            </div>
            <div className="stat-mono shrink-0 text-[10px] text-muted-foreground">
              {formatDatum(daten.phase.von)} – {formatDatum(daten.phase.bis)}
            </div>
          </div>
          <PhasenLeiste phasen={daten.phasen} aktuell={daten.phase.nr} heute={heute} />
          <p className="text-sm leading-snug">{daten.phase.fokus}</p>
          <p className="text-xs text-muted-foreground">
            Geplant {stunden(daten.geplanteMin)} von {stunden(daten.budgetMin)} Wochenbudget
          </p>
        </div>
      )}

      {/* Hinweise der Adaptionslogik (bleiben inline, §11.3) */}
      {daten && daten.hinweise.length > 0 && (
        <div className="space-y-1.5">
          {daten.hinweise.map((h, i) => (
            <div
              key={i}
              className="flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs"
            >
              <Info className="mt-0.5 size-3.5 shrink-0 text-primary" />
              {h}
            </div>
          ))}
        </div>
      )}

      {ladeFehler && !daten ? (
        <div className="rounded-xl border border-status-red/40 bg-status-red/10 px-4 py-6 text-center">
          <p className="mb-3 text-sm">{ladeFehler}</p>
          <Button variant="secondary" onClick={lade}>
            <RefreshCw className="size-4" /> Erneut versuchen
          </Button>
        </div>
      ) : !daten ? (
        <div className="space-y-2">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : daten.einheiten.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border py-10 text-center">
          <p className="mb-3 px-4 text-sm text-muted-foreground">
            Für diese Woche sind keine Einheiten geplant. Einzelne Workouts
            baust du im Generator-Tab.
          </p>
          <Button onClick={generiere} disabled={laedt}>
            <RefreshCw className={cn("size-4", laedt && "animate-spin")} />
            Woche generieren
          </Button>
        </div>
      ) : (
        <>
          {/* Sammel-Aktion: der einzige gefüllte Akzentbutton dieser Seite.
              Während des Sendens ist der Button die Fortschrittsanzeige
              (Füllung von links + „x von y"). */}
          {teile && (teile.zuSenden.length > 0 || pushProgress) && (
            <button
              disabled={pushProgress != null}
              onClick={() => setVorschau(true)}
              className="relative flex min-h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-lg bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-90"
            >
              {pushProgress && (
                <span
                  className="absolute inset-y-0 left-0 bg-white/20"
                  style={{
                    width: `${(pushProgress.done / pushProgress.total) * 100}%`,
                    transition: "width var(--dur-base) var(--ease-base)",
                  }}
                />
              )}
              <span className="relative flex items-center gap-2">
                {pushProgress ? (
                  <>
                    <RefreshCw className="size-4 gh-spin" />
                    {pushProgress.done} von {pushProgress.total}
                  </>
                ) : (
                  <>
                    <Send className="size-4" />
                    Alle an Garmin senden ({teile.zuSenden.length})
                  </>
                )}
              </span>
            </button>
          )}

          <div className="space-y-3">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => {
              const datum = addTage(woche, i);
              const einheiten = daten.einheiten
                .filter((e) => e.datum === datum)
                // ersetzte Originale ans Ende des Tages
                .sort((a, b) => Number(a.status === "ersetzt") - Number(b.status === "ersetzt"));
              if (einheiten.length === 0) return null;
              return (
                <div key={datum}>
                  <div
                    className={cn(
                      "mb-1 flex items-baseline gap-2 text-xs",
                      datum === heute ? "text-primary" : "text-muted-foreground"
                    )}
                  >
                    <span className="stat-display text-sm">{WOCHENTAGE[i]}</span>
                    {formatDatum(datum)}
                    {datum === heute && <span className="font-medium">· heute</span>}
                  </div>
                  <div className="space-y-1.5">
                    {einheiten.map((e) => {
                      const ersetzt = e.status === "ersetzt";
                      const tagebuchOffen = e.status === "absolviert" && !e.tagebuch && e.typ !== "ruhe";
                      const uebungen = e.struktur?.uebungen?.length ?? 0;
                      return (
                        <button
                          key={e.id}
                          type="button"
                          onClick={() => setDetailId(e.id)}
                          className={cn(
                            "flex w-full items-center gap-2.5 rounded-xl border border-border border-l-4 bg-card p-3 text-left",
                            TYP_FARBEN[e.typ] ?? "border-l-muted",
                            (e.status === "absolviert" || ersetzt) && "opacity-60"
                          )}
                        >
                          {e.status === "absolviert" ? (
                            <Check className="size-4 shrink-0 text-status-green" />
                          ) : e.status === "verpasst" ? (
                            <X className="size-4 shrink-0 text-status-red" />
                          ) : e.status === "gepusht" ? (
                            <Watch className="size-4 shrink-0 text-primary" />
                          ) : (
                            <CircleDashed className="size-4 shrink-0 text-muted-foreground" />
                          )}
                          <span className="min-w-0 flex-1">
                            <span
                              className={cn(
                                "block text-sm font-medium leading-snug",
                                (e.status === "absolviert" || ersetzt) && "line-through"
                              )}
                            >
                              {e.titel}
                            </span>
                            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                              <span>{TYP_LABEL[e.typ] ?? e.typ}</span>
                              {e.fest && (
                                <span className="flex items-center gap-1">
                                  <Lock className="size-2.5" /> bestehend
                                </span>
                              )}
                              {!e.fest && uebungen > 0 && <span>{uebungen} Übungen</span>}
                              {ersetzt && <span>ersetzt</span>}
                              {!ersetzt && istErsatz(e) && <span>Ersatz</span>}
                              {istVerschoben(e) && <span>verschoben</span>}
                              {e.status === "verpasst" && <span className="text-status-red">verpasst</span>}
                              {tagebuchOffen && (
                                <span className="flex items-center gap-1 text-primary">
                                  <NotebookPen className="size-2.5" /> Tagebuch offen
                                </span>
                              )}
                            </span>
                          </span>
                          {e.dauerMin > 0 && (
                            <span className="stat-mono shrink-0 text-[11px] text-muted-foreground">
                              {e.dauerMin} Min
                            </span>
                          )}
                          <ChevronRight className="size-4 shrink-0 text-dim-foreground" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={generiere} disabled={laedt}>
              <RefreshCw className={cn("size-4", laedt && "animate-spin")} />
              {generiert ? "Neu generiert" : "Woche neu generieren"}
            </Button>
          </div>
          <p className="text-[11px] leading-snug text-dim-foreground">
            Neu generieren ersetzt nur offene Einheiten. Erledigte, verschobene und ersetzte Einheiten sowie
            alle Tagebucheinträge bleiben erhalten.
          </p>
        </>
      )}

      {/* Detail einer Einheit */}
      <EinheitDetail
        einheit={detail}
        zonen={daten?.zonen ?? null}
        pushFehler={detail ? fehlgeschlagen.includes(detail.id) : false}
        onClose={() => setDetailId(null)}
        onGeaendert={lade}
        onTagebuch={oeffneTagebuch}
        onPush={pushe}
        onUnpush={entfernenVonUhr}
        onToggleSync={toggleSync}
        onWiederherstellen={stelleWiederHer}
      />

      {/* Tagebuch zur Einheit */}
      <TagebuchSheet kontext={tagebuch} onClose={() => setTagebuch(null)} onGespeichert={lade} />

      {/* Vorschau vor dem Sammel-Senden (Bottom-Sheet) */}
      <SheetShell open={vorschau} onClose={() => setVorschau(false)}>
        <div className="px-5 pt-1.5">
          <h2 className="text-base font-semibold">An Garmin senden</h2>
          {teile && (
            <div className="mt-3 space-y-3 text-sm">
              <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-dim-foreground">
                Diese {teile.zuSenden.length} Einheiten werden übertragen
              </div>
              <ul className="max-h-56 space-y-1 overflow-y-auto">
                {teile.zuSenden.map((e) => (
                  <li key={e.id} className="flex items-center gap-2">
                    <Watch className="size-3.5 shrink-0 text-primary" />
                    <span className="flex-1 truncate">{e.titel}</span>
                    <span className="stat-mono text-[10px] text-dim-foreground">
                      {formatDatum(e.datum)}
                    </span>
                  </li>
                ))}
              </ul>
              {teile.uebersprungen.length > 0 && (
                <p className="text-[13px] text-dim-foreground">
                  {teile.uebersprungen.length} Einheit(en) übersprungen (nicht für
                  Garmin markiert, z.B. Gym).
                </p>
              )}
              {teile.bereits.length > 0 && (
                <p className="text-[13px] text-dim-foreground">
                  {teile.bereits.length} bereits übertragen — werden nicht doppelt
                  angelegt.
                </p>
              )}
            </div>
          )}
          <div className="mt-4 flex gap-2.5">
            <button
              onClick={() => setVorschau(false)}
              className="min-h-11 flex-1 rounded-lg bg-muted text-sm font-medium"
            >
              Abbrechen
            </button>
            <button
              disabled={!teile || teile.zuSenden.length === 0}
              onClick={() => teile && sendeAlle(teile.zuSenden.map((e) => e.id))}
              className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              <Send className="size-4" />
              Senden
            </button>
          </div>
        </div>
      </SheetShell>
    </div>
  );
}
