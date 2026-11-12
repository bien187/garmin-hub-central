"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  CalendarDays,
  Check,
  CircleDashed,
  Info,
  Lock,
  NotebookPen,
  RotateCcw,
  Trash2,
  Watch,
  X,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { SheetShell } from "@/components/ui/sheet-confirm";
import { useToast } from "@/components/ui/toast";
import { UebungKarte } from "@/components/uebungen/uebung-karte";
import { AlternativArt, alternativeFuer, PlanEinheit } from "@/lib/engine/plan";
import { WorkoutSchritt } from "@/lib/garmin/workout-types";
import { addTage, formatDatum, formatDatumLang, formatPace, montagVon } from "@/lib/format";
import { fehlerText } from "@/lib/fehler";
import { cn } from "@/lib/utils";
import { istErsatz, istPushbar, istVerschoben, PlanEinheitDto, TYP_LABEL, ZonenDto } from "./typen";

const LABEL = "text-[10px] font-semibold uppercase tracking-[0.08em] text-dim-foreground";
const AKTION =
  "flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-border bg-background/40 px-3 text-[13px] font-medium disabled:opacity-50";
const WOCHENTAGE = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

const SCHRITT_NAME: Record<string, string> = {
  aufwaermen: "Aufwärmen",
  intervall: "Belastung",
  erholung: "Erholung",
  auslaufen: "Ausklang",
};

function dauerText(s: WorkoutSchritt): string {
  if (s.dauerTyp === "zeit" && s.dauerWert) {
    const min = s.dauerWert / 60;
    return min >= 1 ? `${Number.isInteger(min) ? min : min.toFixed(1)} Min` : `${s.dauerWert} s`;
  }
  if (s.dauerTyp === "distanz" && s.dauerWert) {
    return s.dauerWert >= 1000 ? `${(s.dauerWert / 1000).toFixed(1)} km` : `${s.dauerWert} m`;
  }
  return "frei";
}

function zielText(s: WorkoutSchritt): string | null {
  if (s.ziel?.typ === "hr") return `${s.ziel.vonBpm}–${s.ziel.bisBpm} bpm`;
  if (s.ziel?.typ === "pace") return `${formatPace(s.ziel.vonSproKm)}–${formatPace(s.ziel.bisSproKm)} /km`;
  return null;
}

function SchrittZeile({ s }: { s: WorkoutSchritt }) {
  if (s.art === "wiederholung") {
    return (
      <li>
        <div className="stat-mono px-3 pt-2 text-[11px] text-primary">{s.wiederholungen ?? 1}× wiederholen</div>
        <ul className="mb-2 ml-3 mt-1 divide-y divide-border/50 border-l-2 border-primary/40">
          {(s.schritte ?? []).map((k, i) => (
            <SchrittZeile key={i} s={k} />
          ))}
        </ul>
      </li>
    );
  }
  const ziel = zielText(s);
  return (
    <li className="flex items-start gap-3 px-3 py-2">
      <span className="stat-mono w-14 shrink-0 pt-px text-[12px] text-foreground">{dauerText(s)}</span>
      <span className="min-w-0 flex-1 text-[13px] leading-snug">
        <span className="font-medium">{SCHRITT_NAME[s.art] ?? s.art}</span>
        {ziel && <span className="stat-mono ml-2 text-[11px] text-primary">{ziel}</span>}
        {s.notiz && <span className="block text-muted-foreground">{s.notiz}</span>}
      </span>
    </li>
  );
}

const ALT_LABEL: Record<AlternativArt, string> = {
  reduziert: "Reduzierte Intensität",
  alternativ: "Gelenkschonende Alternative",
  ruhe: "Regeneration",
};

/**
 * Detailansicht einer geplanten Einheit (Bottom-Sheet): Beschreibung,
 * Zielbereiche, Ablauf, Übungen mit Animation — plus Aktionen (erledigt,
 * verschieben, Alternative, Uhr). Änderungen passieren nur auf Tipp des
 * Benutzers; das Original einer ersetzten Einheit bleibt erhalten.
 */
export function EinheitDetail({
  einheit,
  zonen,
  pushFehler,
  onClose,
  onGeaendert,
  onTagebuch,
  onPush,
  onUnpush,
  onToggleSync,
  onWiederherstellen,
}: {
  einheit: PlanEinheitDto | null;
  zonen: ZonenDto | null;
  pushFehler: boolean;
  onClose: () => void;
  onGeaendert: () => void;
  onTagebuch: (e: PlanEinheitDto) => void;
  onPush: (id: string) => void;
  onUnpush: (id: string) => void;
  onToggleSync: (id: string, v: boolean) => void;
  onWiederherstellen: (e: PlanEinheitDto) => void;
}) {
  const toast = useToast();
  const [panel, setPanel] = useState<"verschieben" | "alternative" | null>(null);
  const [arbeitet, setArbeitet] = useState(false);
  useEffect(() => {
    setPanel(null);
  }, [einheit?.id]);
  const e = einheit;

  const alternativen = useMemo(() => {
    if (!e || !zonen || e.typ === "ruhe") return [];
    const basis = { datum: e.datum, typ: e.typ, titel: e.titel, dauerMin: e.dauerMin, fest: e.fest, struktur: e.struktur };
    const gesehen = new Set<string>();
    const liste: { art: AlternativArt; ersatz: PlanEinheit }[] = [];
    for (const art of ["reduziert", "alternativ", "ruhe"] as AlternativArt[]) {
      const ersatz = alternativeFuer(basis, art, zonen);
      if (!ersatz || gesehen.has(ersatz.titel)) continue;
      gesehen.add(ersatz.titel);
      liste.push({ art, ersatz });
    }
    return liste;
  }, [e, zonen]);

  async function patch(body: Record<string, unknown>): Promise<{ ok: boolean; warnung?: string | null }> {
    if (!e) return { ok: false };
    setArbeitet(true);
    try {
      const res = await fetch(`/api/plan/${e.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ message: fehlerText(data, "Änderung fehlgeschlagen"), variant: "error" });
        return { ok: false };
      }
      return { ok: true, warnung: data.warnung };
    } catch {
      toast({ message: "Änderung fehlgeschlagen — keine Verbindung?", variant: "error" });
      return { ok: false };
    } finally {
      setArbeitet(false);
    }
  }

  async function erledigt() {
    if (!e) return;
    const r = await patch({ status: "absolviert" });
    if (!r.ok) return;
    onGeaendert();
    onClose();
    if (e.typ !== "ruhe") onTagebuch(e);
  }

  async function zuruecksetzen() {
    const r = await patch({ status: "geplant" });
    if (r.ok) onGeaendert();
  }

  async function verschiebe(datum: string) {
    if (!e || datum === e.datum) return;
    const r = await patch({ datum });
    if (!r.ok) return;
    toast({
      message: r.warnung ?? `Verschoben auf ${formatDatumLang(datum)}.`,
      variant: "default",
      durationMs: r.warnung ? 9000 : undefined,
    });
    onGeaendert();
    onClose();
  }

  async function uebernehme(art: AlternativArt) {
    if (!e) return;
    setArbeitet(true);
    try {
      const res = await fetch(`/api/plan/${e.id}/alternative`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ art }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ message: fehlerText(data, "Übernehmen fehlgeschlagen"), variant: "error" });
        return;
      }
      toast({ message: "Alternative übernommen — das Original bleibt im Verlauf." });
      onGeaendert();
      onClose();
    } catch {
      toast({ message: "Übernehmen fehlgeschlagen — keine Verbindung?", variant: "error" });
    } finally {
      setArbeitet(false);
    }
  }

  async function entferne() {
    if (!e) return;
    setArbeitet(true);
    const res = await fetch(`/api/plan/${e.id}`, { method: "DELETE" }).catch(() => null);
    setArbeitet(false);
    if (!res?.ok) return toast({ message: "Entfernen fehlgeschlagen.", variant: "error" });
    toast({ message: "Ersatz-Einheit entfernt." });
    onGeaendert();
    onClose();
  }

  const ersetzt = e?.status === "ersetzt";
  const absolviert = e?.status === "absolviert";
  const kannPushen = e ? istPushbar(e) : false;
  const montag = e ? montagVon(e.datum) : "";

  return (
    <SheetShell open={einheit != null} onClose={onClose} labelledBy="einheit-titel">
      {e && (
        <div className="flex max-h-[88dvh] flex-col">
          {/* Kopf */}
          <div className="px-5 pt-1.5 pb-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-primary">
                {TYP_LABEL[e.typ] ?? e.typ}
              </span>
              {e.fest && (
                <span className="flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                  <Lock className="size-2.5" /> Bestehend
                </span>
              )}
              {istErsatz(e) && (
                <span className="rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                  Ersatz
                </span>
              )}
              {istVerschoben(e) && e.verschobenVon && (
                <span className="rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                  verschoben vom {formatDatum(e.verschobenVon)}
                </span>
              )}
            </div>
            <h2 id="einheit-titel" className={cn("mt-0.5 text-[17px] font-semibold leading-snug", ersetzt && "line-through opacity-70")}>
              {e.titel}
            </h2>
            <p className="stat-mono mt-0.5 text-[11px] text-muted-foreground">
              {formatDatumLang(e.datum)}
              {e.dauerMin > 0 && ` · ${e.dauerMin} Min`}
              {e.erwarteterTrimp != null && ` · ~${Math.round(e.erwarteterTrimp)} TRIMP`}
            </p>
          </div>

          {/* Inhalt */}
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 pb-4">
            {ersetzt && (
              <div className="flex items-start gap-2 rounded-lg border border-border bg-muted px-3 py-2.5 text-[13px]">
                <Info className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                <span>
                  Diese Einheit wurde durch eine Alternative ersetzt. Sie bleibt im Verlauf und kann jederzeit
                  wiederhergestellt werden.
                </span>
              </div>
            )}
            {e.fest && (
              <div className="flex items-start gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2.5 text-[13px]">
                <Lock className="mt-0.5 size-3.5 shrink-0 text-primary" />
                <span>
                  Dein bestehendes Training — bleibt unverändert. Übungen, Reihenfolge, Gewichte, Sätze und
                  Wiederholungen wie gewohnt.
                </span>
              </div>
            )}

            {e.beschreibung && <p className="text-sm leading-relaxed text-muted-foreground">{e.beschreibung}</p>}

            {e.struktur?.ziele && e.struktur.ziele.length > 0 && (
              <div>
                <div className={LABEL}>Zielbereiche</div>
                <dl className="mt-1 divide-y divide-border/50 rounded-lg border border-border/70">
                  {e.struktur.ziele.map((z, i) => (
                    <div key={i} className="flex items-baseline gap-3 px-3 py-2">
                      <dt className="w-24 shrink-0 text-[12px] text-muted-foreground">{z.label}</dt>
                      <dd className="min-w-0 flex-1 text-[13px] leading-snug">{z.wert}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            {e.struktur?.schritte && e.struktur.schritte.length > 0 && (
              <div>
                <div className={LABEL}>Ablauf</div>
                <ul className="mt-1 divide-y divide-border/50 rounded-lg border border-border/70">
                  {e.struktur.schritte.map((s, i) => (
                    <SchrittZeile key={i} s={s} />
                  ))}
                </ul>
              </div>
            )}

            {e.struktur?.uebungen && e.struktur.uebungen.length > 0 && (
              <div>
                <div className="flex items-baseline justify-between">
                  <div className={LABEL}>Übungen</div>
                  {!e.fest && (
                    <span className="text-[11px] text-dim-foreground">Antippen für Anleitung</span>
                  )}
                </div>
                <div className="mt-1 space-y-1.5">
                  {e.struktur.uebungen.map((u, i) => (
                    <UebungKarte key={`${e.id}-${i}`} eintrag={u} nummer={i + 1} />
                  ))}
                </div>
              </div>
            )}

            {/* Garmin */}
            {kannPushen && (
              <div className="rounded-lg bg-muted px-3 py-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5 text-sm">
                    <span>An Garmin senden</span>
                    {e.garminWorkoutId != null ? (
                      <span className="flex items-center gap-1 text-[10px] text-status-green">
                        <Check className="size-3" /> übertragen
                      </span>
                    ) : pushFehler ? (
                      <span className="flex items-center gap-1 text-[10px] text-status-red">
                        <X className="size-3" /> Fehler
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-[10px] text-dim-foreground">
                        <CircleDashed className="size-3" /> offen
                      </span>
                    )}
                  </div>
                  <Switch checked={e.syncToGarmin} onCheckedChange={(v) => onToggleSync(e.id, v)} />
                </div>
                <button
                  type="button"
                  onClick={() => (e.garminWorkoutId == null ? onPush(e.id) : onUnpush(e.id))}
                  className="mt-2 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-border bg-card text-[13px] font-medium"
                >
                  {e.garminWorkoutId == null ? (
                    <>
                      <Watch className="size-4" /> Jetzt auf die Uhr laden
                    </>
                  ) : (
                    <>
                      <X className="size-4" /> Von der Uhr entfernen
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Verschieben */}
            {panel === "verschieben" && (
              <div className="rounded-lg border border-border px-3 py-3">
                <div className={LABEL}>Auf welchen Tag?</div>
                <div className="mt-2 grid grid-cols-7 gap-1">
                  {WOCHENTAGE.map((wt, i) => {
                    const d = addTage(montag, i);
                    const aktuell = d === e.datum;
                    return (
                      <button
                        key={d}
                        type="button"
                        disabled={aktuell || arbeitet}
                        onClick={() => verschiebe(d)}
                        className={cn(
                          "flex min-h-12 flex-col items-center justify-center rounded-lg border text-[12px]",
                          aktuell ? "border-primary bg-primary/15" : "border-border bg-background/40"
                        )}
                      >
                        <span className="font-medium">{wt}</span>
                        <span className="stat-mono text-[10px] text-muted-foreground">{d.slice(8)}.</span>
                      </button>
                    );
                  })}
                </div>
                <label className="mt-2.5 flex items-center justify-between gap-3 text-[13px] text-muted-foreground">
                  Anderes Datum
                  <input
                    type="date"
                    defaultValue={e.datum}
                    disabled={arbeitet}
                    onChange={(ev) => /^\d{4}-\d{2}-\d{2}$/.test(ev.target.value) && verschiebe(ev.target.value)}
                    className="h-10 rounded-lg border border-border bg-background/40 px-2 text-sm text-foreground"
                  />
                </label>
                <p className="mt-2 text-[11px] leading-snug text-dim-foreground">
                  {e.fest && e.typ === "kraft_gym" && new Date(e.datum + "T12:00:00").getDay() === 4
                    ? "Der Donnerstag ist als fester Tag gedacht — verschiebe nur, wenn es nicht anders geht. "
                    : ""}
                  Belastende Einheiten möglichst nicht an aufeinanderfolgenden Tagen — der Hub warnt bei Kollisionen.
                </p>
              </div>
            )}

            {/* Alternativen */}
            {panel === "alternative" && (
              <div className="space-y-2">
                <div className={LABEL}>Alternativen für diese Einheit</div>
                {alternativen.length === 0 && (
                  <p className="text-[13px] text-muted-foreground">Für diese Einheit gibt es keine Alternative.</p>
                )}
                {alternativen.map(({ art, ersatz }) => (
                  <div key={art} className="rounded-lg border border-border px-3 py-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-primary">
                      {ALT_LABEL[art]}
                    </div>
                    <div className="mt-0.5 flex items-baseline justify-between gap-3">
                      <span className="text-sm font-medium">{ersatz.titel}</span>
                      {ersatz.dauerMin > 0 && (
                        <span className="stat-mono shrink-0 text-[11px] text-muted-foreground">{ersatz.dauerMin} Min</span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{ersatz.beschreibung}</p>
                    <button
                      type="button"
                      disabled={arbeitet}
                      onClick={() => uebernehme(art)}
                      className="mt-2 min-h-10 w-full rounded-lg bg-primary text-[13px] font-semibold text-primary-foreground disabled:opacity-50"
                    >
                      Diese Alternative übernehmen
                    </button>
                  </div>
                ))}
                <p className="text-[11px] leading-snug text-dim-foreground">
                  Nichts wird automatisch geändert. Die ursprüngliche Einheit bleibt im Verlauf und lässt sich
                  wiederherstellen.
                </p>
              </div>
            )}
          </div>

          {/* Aktionen */}
          <div className="space-y-2 border-t border-border/60 px-5 pt-3">
            {ersetzt ? (
              <button type="button" disabled={arbeitet} onClick={() => onWiederherstellen(e)} className={AKTION + " w-full"}>
                <RotateCcw className="size-4" /> Original wiederherstellen
              </button>
            ) : (
              <>
                {!absolviert && e.typ !== "ruhe" && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setPanel(panel === "verschieben" ? null : "verschieben")}
                      aria-expanded={panel === "verschieben"}
                      className={cn(AKTION, panel === "verschieben" && "border-primary text-primary")}
                    >
                      <CalendarDays className="size-4" /> Verschieben
                    </button>
                    <button
                      type="button"
                      onClick={() => setPanel(panel === "alternative" ? null : "alternative")}
                      aria-expanded={panel === "alternative"}
                      className={cn(AKTION, panel === "alternative" && "border-primary text-primary")}
                    >
                      <ArrowLeftRight className="size-4" /> Alternative
                    </button>
                    {istErsatz(e) && (
                      <button
                        type="button"
                        disabled={arbeitet}
                        onClick={entferne}
                        aria-label="Ersatz-Einheit entfernen"
                        className="flex min-h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-status-red/40 text-status-red"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                )}
                {absolviert ? (
                  <div className="flex gap-2">
                    <button type="button" disabled={arbeitet} onClick={zuruecksetzen} className={AKTION}>
                      <RotateCcw className="size-4" /> Zurücksetzen
                    </button>
                    {e.typ !== "ruhe" && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onTagebuch(e);
                        }}
                        className="flex min-h-11 flex-[1.4] items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground"
                      >
                        <NotebookPen className="size-4" />
                        {e.tagebuch ? "Tagebuch bearbeiten" : "Tagebuch ausfüllen"}
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={arbeitet}
                    onClick={erledigt}
                    className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50"
                  >
                    <Check className="size-4" />
                    {e.typ === "ruhe" ? "Erledigt" : "Erledigt — Tagebuch ausfüllen"}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </SheetShell>
  );
}
