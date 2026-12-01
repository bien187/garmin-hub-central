"use client";

/**
 * Wochenplan der Zielplan-Familie (Jere ep-bodyweight, Joël rs-gym) im
 * Design „Understated Performance" — aufgebaut wie Bens WeekView
 * (components/plan/week-view.tsx, unverändert für fitness-block), ergänzt um:
 *  - Phase und Ziel statt Trainingsblock
 *  - Verfügbarkeit: Zeitfenster je Tag + Rennrad (flexibel, Jere) bzw.
 *    Tage sperren mit fixen Gym-Tagen (Joël)
 *  - Taper-Regel je Tag, EP-Tage mit Checkliste (EP-Modul)
 *  - Übungsliste mit Sätzen, Pausen und Dauer (Bodyweight), Metronom
 * Daten: GET /api/zielplan, Planen: POST /api/zielplan/generate.
 */
import { useCallback, useEffect, useState } from "react";
import { Bike, Check, ChevronDown, ChevronLeft, ChevronRight, Flag, RefreshCw, Send, Watch, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { SheetShell } from "@/components/ui/sheet-confirm";
import { useToast } from "@/components/ui/toast";
import { Ring } from "@/components/ui/fortschritt";
import { EinheitIcon, einheitRand } from "@/components/sport-icon";
import { DemoDeaktiviert, useIstDemo } from "@/components/basis-pfad";
import { EpCheckliste } from "@/components/plan/ep-checkliste";
import { Metronome } from "@/components/plan/metronome";
import { addTage, formatDatum, formatDatumLang, heuteIso, montagVon } from "@/lib/format";
import { cn } from "@/lib/utils";
import { fehlerText } from "@/lib/fehler";
import { geplanteDauerS, strukturZeilen, type StrukturLose } from "@/lib/engine/einheit";
import { einheitDauerMin, uebungDauerS } from "@/lib/engine/dauer";
import { taperRegelFuerTag } from "@/lib/engine/taper";
import { istEpTag, TAPER_START } from "@/lib/ep/konstanten";
import { GYM_TAGE, ZEITFENSTER_OPTIONEN } from "@/lib/engine/generatoren/zielplan-verfuegbarkeit";
import { BODYWEIGHT } from "@/lib/engine/variante";
import type { KraftUebung, WorkoutStruktur } from "@/lib/garmin/workout-types";
import { athlet } from "@/config/athlet";

/** Zeitfenster pro Tag (Bodyweight) statt „Training möglich/Keine Zeit" mit festen Gym-Tagen */
const FLEXIBEL = athlet.training.trainingstage.flexibel;
const MAX_MIN = athlet.training.maxEinheitMin ?? 45;

interface PlanEinheit {
  id: string;
  datum: string;
  typ: string;
  titel: string;
  beschreibung: string | null;
  struktur: (Partial<WorkoutStruktur> & StrukturLose) | null;
  status: string;
  garminWorkoutId: number | null;
  syncToGarmin: boolean;
  erwarteterTrimp: number | null;
}

interface PlanAnpassung {
  einheitId: string;
  datum: string;
  alterTitel: string;
  neuerTitel: string;
  grund: string;
  bereitsGepusht: boolean;
}

interface Rennrad {
  aktiv: boolean;
  muster: { tage: { wochentag: number; anzahl: number; dauerMin: number }[]; fahrten: number; wochen: number } | null;
}

interface PlanDaten {
  montag: string;
  phase: { nr: number; name: string; fokus: string[] };
  einheiten: PlanEinheit[];
  hinweise: string[];
  anpassungen?: PlanAnpassung[];
  zeitfenster: Record<string, number>;
  /** Zeitfenster ohne Eintrag (Rennrad: Mo–Fr 60, Sa/So 120; sonst 45) */
  standardZeitfenster?: Record<string, number>;
  /** Plan-Ausrichtung (Jere): „rad" (Standard) oder „ep" */
  modus?: "rad" | "ep";
  rennrad: Rennrad | null;
  nichtVerfuegbar: string[];
}

const WOCHENTAGE = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
const KURZ = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

/** Einheitstypen der Zielplan-Familie auf Bens Icon-Kategorien abbilden */
const ICON_TYP: Record<string, string> = {
  liegestuetze: "kraft",
  rumpf: "kraft",
  gtg: "kraft",
  probe_ep: "intervalle",
  kraft_gym: "kraft",
  kraft_core: "kraft",
  lastlauf: "langer_lauf",
  marsch: "langer_lauf",
  run_walk: "lauf_z2",
  alternativ: "lauf_z2",
};
const iconTyp = (typ: string) => ICON_TYP[typ] ?? typ;

/** „–", „45′", „1:30 h" */
function zeitText(min: number): string {
  if (min <= 0) return "–";
  if (min < 60) return `${min}′`;
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")} h`;
}

/** Zeitfenster eines Tages als Regler (Rennrad-Ausrichtung) — speichert erst beim Loslassen */
function ZeitfensterRegler({
  wert,
  label,
  disabled,
  onCommit,
}: {
  wert: number;
  label: string;
  disabled: boolean;
  onCommit: (min: number) => void;
}) {
  const [lokal, setLokal] = useState(wert);
  useEffect(() => setLokal(wert), [wert]);
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <Slider
        aria-label={label}
        min={0}
        max={240}
        step={15}
        value={[lokal]}
        disabled={disabled}
        onValueChange={(v) => setLokal(v[0])}
        onValueCommit={(v) => v[0] !== wert && onCommit(v[0])}
        className="min-h-11 flex-1"
      />
      <span className="stat-mono w-14 shrink-0 text-right text-xs">{zeitText(lokal)}</span>
    </div>
  );
}

/** Intensität je Typ (Text unter dem Titel) — Kraft mittel, Hartes hoch */
function intensitaetLabel(typ: string): { label: string; hoch: boolean; locker: boolean } | null {
  switch (typ) {
    case "lauf_z2":
    case "langer_lauf":
    case "run_walk":
    case "alternativ":
    case "rennrad":
      return { label: "Locker · Zone 2", hoch: false, locker: true };
    case "intervalle":
    case "huegel_intervalle":
      return { label: "Hoch · Intervalle", hoch: true, locker: false };
    case "rad_intervalle":
      return { label: "Hoch · Rad-Intervalle", hoch: true, locker: false };
    case "lastlauf":
    case "marsch":
      return { label: "Marsch mit Last", hoch: true, locker: false };
    case "probe_ep":
      return { label: "Probe-EP", hoch: true, locker: false };
    case "kraft":
    case "kraft_gym":
    case "kraft_core":
    case "liegestuetze":
    case "rumpf":
    case "klimmzuege":
      return { label: "Kraft", hoch: false, locker: false };
    default:
      return null;
  }
}

function istPushbar(e: PlanEinheit): boolean {
  return e.struktur != null && e.typ !== "ruhe" && e.typ !== "gtg" && e.typ !== "ep";
}

/** „3 × 12 Wdh · pro Seite · Pause 60 s" */
function uebungsZeile(u: KraftUebung): string {
  const menge = u.dauerS ? `${u.dauerS} s` : u.wdh ? `${u.wdh} Wdh` : "";
  return [u.saetze > 1 ? `${u.saetze} × ${menge}` : menge, u.proSeite ? "pro Seite" : null, u.saetze > 1 && u.pauseS ? `Pause ${u.pauseS} s` : null]
    .filter(Boolean)
    .join(" · ");
}

const TEIL_LABEL: Record<string, string> = { warmup: "Warm-up", finisher: "Finisher (optional)", cooldown: "Cool-down" };

/** Dauer einer Einheit in Minuten (gespeichert oder aus der Struktur) */
function dauerMin(e: PlanEinheit): number | null {
  if (!e.struktur || e.typ === "ep") return null;
  if (e.struktur.dauerMin != null) return e.struktur.dauerMin;
  if (BODYWEIGHT) return einheitDauerMin(e.struktur as WorkoutStruktur);
  const s = geplanteDauerS(e.struktur);
  return s != null ? Math.round(s / 60) : null;
}

function StatusKnopf({ status, onSetze }: { status: string; onSetze: (s: "absolviert" | "geplant") => void }) {
  return status !== "absolviert" ? (
    <Button size="sm" variant="secondary" className="min-h-10" onClick={() => onSetze("absolviert")}>
      <Check className="size-4" /> Erledigt
    </Button>
  ) : (
    <Button size="sm" variant="ghost" className="min-h-10" onClick={() => onSetze("geplant")}>
      Zurücksetzen
    </Button>
  );
}

function StatusText({ e, fehler }: { e: PlanEinheit; fehler: boolean }) {
  if (e.status === "absolviert")
    return (
      <span className="flex items-center gap-1 text-xs text-status-green">
        <Check className="size-3.5" /> erledigt
      </span>
    );
  if (e.status === "verpasst") return <span className="text-xs text-status-red">verpasst</span>;
  if (fehler) return <span className="text-xs text-status-red">Fehler beim Senden</span>;
  if (e.garminWorkoutId != null || e.status === "gepusht")
    return (
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        <Watch className="size-3.5" /> auf der Uhr
      </span>
    );
  return null;
}

/** Icon einer Einheit: EP-Tag und Rennrad mit eigener Glyphe, sonst Bens Kategorien */
function ZielEinheitIcon({ typ }: { typ: string }) {
  if (typ === "ep" || typ === "rennrad" || typ === "rad_intervalle") {
    const Icon = typ === "ep" ? Flag : Bike;
    return (
      <span className="flex size-6 shrink-0 items-center justify-center">
        <Icon
          className={cn("size-4", typ === "ep" ? "text-primary" : typ === "rad_intervalle" ? "text-coral" : "text-blau")}
          strokeWidth={1.8}
          aria-hidden
        />
      </span>
    );
  }
  return <EinheitIcon typ={iconTyp(typ)} groesse="sm" />;
}

export function ZielplanWoche() {
  const toast = useToast();
  const demo = useIstDemo();
  const [woche, setWoche] = useState(() => montagVon(heuteIso()));
  const [tageOffen, setTageOffen] = useState(false);
  const [daten, setDaten] = useState<PlanDaten | null>(null);
  const [laedt, setLaedt] = useState(false);
  const [generiert, setGeneriert] = useState(false);
  const [offen, setOffen] = useState<string | null>(null);
  const [vorschau, setVorschau] = useState(false);
  const [pushProgress, setPushProgress] = useState<{ done: number; total: number } | null>(null);
  const [fehlgeschlagen, setFehlgeschlagen] = useState<string[]>([]);
  const [anpassungenWeg, setAnpassungenWeg] = useState(false);

  const lade = useCallback(async () => {
    const res = await fetch(`/api/zielplan?woche=${woche}`);
    if (res.ok) setDaten(await res.json());
  }, [woche]);

  useEffect(() => {
    setDaten(null);
    setAnpassungenWeg(false);
    lade();
  }, [lade]);

  const heute = heuteIso();
  const anpassungen = anpassungenWeg ? [] : (daten?.anpassungen ?? []);
  const beschaeftigt = laedt || pushProgress != null;

  async function plane(body: Record<string, unknown>, ok: string) {
    setLaedt(true);
    try {
      const res = await fetch("/api/zielplan/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wochenstart: woche, ...body }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(fehlerText(result, "Speichern fehlgeschlagen."));
      await lade();
      toast({ message: ok });
      return true;
    } catch (e) {
      toast({ message: e instanceof Error ? e.message : "Speichern fehlgeschlagen.", variant: "error" });
      return false;
    } finally {
      setLaedt(false);
    }
  }

  /** Gym-Variante (Joël): Tag sperren/freigeben — feste Gym-Tage bleiben fix */
  function verfuegbarkeit(datum: string, verfuegbar: boolean) {
    if (!daten) return;
    const sperren = verfuegbar ? daten.nichtVerfuegbar.filter((d) => d !== datum) : [...daten.nichtVerfuegbar, datum];
    plane({ nichtVerfuegbar: sperren }, "Verfügbarkeit gespeichert und Plan angepasst.");
  }

  /** Bodyweight (Jere): Zeitfenster eines Tages — die Woche wird neu verteilt */
  function setzeZeitfenster(datum: string, minuten: number) {
    if (!daten) return;
    plane({ zeitfenster: { ...daten.zeitfenster, [datum]: minuten } }, "Zeitfenster gespeichert und Woche neu verteilt.");
  }

  async function setzeRennrad(aktiv: boolean) {
    if (!daten) return;
    setLaedt(true);
    try {
      const res = await fetch("/api/plan/rennrad", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aktiv }),
      });
      if (!res.ok) throw new Error(fehlerText(await res.json().catch(() => ({})), "Speichern fehlgeschlagen."));
    } catch (e) {
      toast({ message: e instanceof Error ? e.message : "Speichern fehlgeschlagen.", variant: "error" });
      setLaedt(false);
      return;
    }
    setLaedt(false);
    if (daten.einheiten.length > 0) {
      await plane(
        { zeitfenster: daten.zeitfenster },
        aktiv ? "Rennrad wird an deinen üblichen Tagen eingeplant." : "Rennrad wird nicht mehr eingeplant."
      );
    } else await lade();
  }

  async function generiere() {
    setGeneriert(false);
    if (await plane({}, "Woche geplant.")) setGeneriert(true);
  }

  async function pushe(id: string) {
    const res = await fetch(`/api/plan/${id}/push`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    toast({
      message: res.ok ? (data.hinweis ?? "An Garmin gesendet.") : fehlerText(data, "Push fehlgeschlagen"),
      variant: res.ok ? "default" : "error",
    });
    lade();
  }

  async function setzeStatus(id: string, status: string) {
    await fetch(`/api/plan/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    lade();
  }

  async function toggleSync(id: string, syncToGarmin: boolean) {
    setDaten((d) => (d ? { ...d, einheiten: d.einheiten.map((e) => (e.id === id ? { ...e, syncToGarmin } : e)) } : d));
    await fetch(`/api/plan/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ syncToGarmin }),
    }).catch(() => {});
  }

  async function entfernenVonUhr(id: string) {
    const res = await fetch(`/api/plan/${id}/unpush`, { method: "POST" });
    toast(res.ok ? { message: "Von der Uhr entfernt." } : { message: "Entfernen fehlgeschlagen.", variant: "error" });
    lade();
  }

  function partition(einheiten: PlanEinheit[]) {
    const zuSenden = einheiten.filter((e) => e.syncToGarmin && istPushbar(e) && !e.garminWorkoutId && e.datum >= heute);
    const bereits = einheiten.filter((e) => e.garminWorkoutId != null);
    const uebersprungen = einheiten.filter((e) => istPushbar(e) && !e.syncToGarmin);
    return { zuSenden, bereits, uebersprungen };
  }

  async function sendeAlle(ids: string[]) {
    setVorschau(false);
    setPushProgress({ done: 0, total: ids.length });
    const neuFehlgeschlagen: string[] = [];
    for (let i = 0; i < ids.length; i++) {
      const res = await fetch(`/api/plan/${ids[i]}/push`, { method: "POST" }).catch(() => null);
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
      onAction: neuFehlgeschlagen.length ? () => sendeAlle(neuFehlgeschlagen) : undefined,
    });
  }

  const teile = daten ? partition(daten.einheiten) : null;
  const training = daten?.einheiten.filter((e) => e.typ !== "ruhe" && e.typ !== "ep") ?? [];
  const erledigt = training.filter((e) => e.status === "absolviert").length;
  const geplanteMin = training.reduce((s, e) => s + (dauerMin(e) ?? 0), 0);
  const trimp = training.reduce((s, e) => s + (e.erwarteterTrimp ?? 0), 0);
  const naechste =
    training.find((e) => e.datum >= heute && (e.status === "geplant" || e.status === "gepusht")) ?? null;

  return (
    <div className="space-y-4">
      {/* Kopf: Wochenwahl, Phase, Fortschritt */}
      <section className="rounded-xl border border-border/70 bg-card p-4 md:p-5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="Vorherige Woche"
            disabled={beschaeftigt}
            onClick={() => setWoche(addTage(woche, -7))}
            className="flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface hover:text-foreground disabled:opacity-40"
          >
            <ChevronLeft className="size-5" />
          </button>
          <div className="min-w-0 text-center">
            <div className="text-base font-medium tracking-tight">
              {formatDatum(woche)} – {formatDatum(addTage(woche, 6))}
            </div>
            {daten && (
              <div className="mt-0.5 text-xs text-muted-foreground">
                {daten.modus === "rad" ? daten.phase.name : `Phase ${daten.phase.nr} · ${daten.phase.name}`}
              </div>
            )}
          </div>
          <button
            type="button"
            aria-label="Nächste Woche"
            disabled={beschaeftigt}
            onClick={() => setWoche(addTage(woche, 7))}
            className="flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface hover:text-foreground disabled:opacity-40"
          >
            <ChevronRight className="size-5" />
          </button>
        </div>

        {daten && training.length > 0 && (
          <div className="mt-4 flex items-center gap-4 border-t border-border pt-4">
            <Ring wert={erledigt} max={training.length} groesse={48} dicke={3.5} label={`${erledigt} von ${training.length} Einheiten erledigt`}>
              <span className="stat-display text-[13px] leading-none">
                {erledigt}/{training.length}
              </span>
            </Ring>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-[13px] leading-snug">
                {athlet.ziel.titel} · {athlet.ziel.datum ? formatDatumLang(athlet.ziel.datum) : ""}
              </p>
              <p className="text-xs text-muted-foreground">
                {[geplanteMin > 0 ? `~${geplanteMin} Min Training` : null, trimp > 0 ? `~${Math.round(trimp)} TRIMP` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          </div>
        )}
        {daten && daten.phase.fokus.length > 0 && (
          <ul className="mt-3 space-y-0.5 border-t border-border pt-3 text-xs text-muted-foreground">
            {daten.phase.fokus.map((f, i) => (
              <li key={i}>· {f}</li>
            ))}
          </ul>
        )}
      </section>

      {/* Verfügbarkeit: Zeitfenster (Bodyweight) bzw. Tage sperren (Gym) */}
      {daten && (
        <div className="rounded-xl border border-border/70 bg-card">
          <button
            type="button"
            className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2 text-left"
            aria-expanded={tageOffen}
            aria-controls="trainingstage-liste"
            onClick={() => setTageOffen((o) => !o)}
          >
            <span>
              <span className="block text-sm font-medium">Deine Trainingstage</span>
              {!tageOffen && (
                <span className="block text-xs text-muted-foreground">
                  {(() => {
                    const gesperrt = daten.nichtVerfuegbar.length;
                    if (gesperrt > 0) return `${gesperrt} ${gesperrt === 1 ? "Tag" : "Tage"} ohne Zeit · zum Anpassen öffnen`;
                    if (daten.modus === "rad") return "Standard: Mo–Fr 1 h, Sa/So 2 h · zum Anpassen öffnen";
                    return FLEXIBEL
                      ? `Alle Tage flexibel (bis ${MAX_MIN} Min) · zum Anpassen öffnen`
                      : "Alle Tage verfügbar · bei Terminen anpassen";
                  })()}
                </span>
              )}
            </span>
            <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", tageOffen && "rotate-180")} />
          </button>
          {tageOffen && (
            <div id="trainingstage-liste" className="space-y-1 px-4 pb-3">
              <p className="pb-1 text-xs text-muted-foreground">
                {daten.modus === "rad"
                  ? "Wie viel Zeit hast du pro Tag? Der Plan wählt die Trainingstage selbst, hält Erholung ein und füllt dein Zeitfenster — ohne Eintrag Mo–Fr 1 h, Sa/So 2 h."
                  : FLEXIBEL
                  ? `Wie viel Zeit hast du pro Tag? Der Plan wählt die Trainingstage selbst, hält Erholung ein und plant keine Einheit länger als dein Zeitfenster (max. ${MAX_MIN} Min).`
                  : "Markiere, wann du trainieren kannst. Gym-Tage sind fix; der Plan verteilt die übrigen Einheiten neu."}
              </p>
              {daten.rennrad && (
                <div className="mb-1 flex min-h-11 items-center justify-between gap-3 rounded-md bg-surface px-3 py-2 text-sm">
                  <span>
                    <span className="block">{daten.modus === "rad" ? "An meinen üblichen Rad-Tagen planen" : "Rennradfahren einplanen"}</span>
                    <span className="block text-xs text-muted-foreground">
                      {daten.rennrad.muster
                        ? `Erkannt aus ${daten.rennrad.muster.fahrten} Fahrten (${daten.rennrad.muster.wochen} Wochen): ${daten.rennrad.muster.tage
                            .map((t) => `${KURZ[t.wochentag]} Ø ${t.dauerMin}′`)
                            .join(" · ")}${daten.modus === "rad" ? " — Rad-Einheiten bevorzugt dort, lange Ausfahrt am längsten Tag." : " — ersetzt lockere Läufe."}`
                        : "Noch keine regelmässigen Rennradfahrten erkannt (mind. 2 am selben Wochentag)."}
                    </span>
                  </span>
                  <Switch
                    aria-label="Rennradfahren einplanen"
                    checked={daten.rennrad.aktiv}
                    disabled={demo || beschaeftigt}
                    onCheckedChange={setzeRennrad}
                  />
                </div>
              )}
              {KURZ.map((tag, i) => {
                const datum = addTage(woche, i);
                const ep = istEpTag(datum);
                const radTag =
                  daten.rennrad?.aktiv && (daten.modus === "rad" || datum < TAPER_START)
                    ? daten.rennrad.muster?.tage.find((t) => t.wochentag === i)
                    : undefined;
                const aktuell = daten.zeitfenster[datum] ?? (daten.nichtVerfuegbar.includes(datum) ? 0 : null);
                return (
                  <div key={datum} className="flex min-h-11 items-center justify-between gap-4 text-sm">
                    <span className={cn("shrink-0", daten.modus === "rad" && "w-28")}>
                      {tag} · {formatDatum(datum)}
                      {radTag && <span className="block text-[11px] text-blau">Rennrad Ø {radTag.dauerMin}′</span>}
                    </span>
                    {ep ? (
                      <span className="text-xs font-medium text-primary">EP · fix</span>
                    ) : !FLEXIBEL && GYM_TAGE.includes(i) ? (
                      <span className="text-xs text-muted-foreground">Gym · fix</span>
                    ) : FLEXIBEL && daten.modus === "rad" ? (
                      <ZeitfensterRegler
                        wert={aktuell ?? daten.standardZeitfenster?.[datum] ?? 60}
                        label={`${tag} ${formatDatum(datum)}: verfügbare Zeit`}
                        disabled={demo || beschaeftigt || datum < heute}
                        onCommit={(min) => setzeZeitfenster(datum, min)}
                      />
                    ) : FLEXIBEL ? (
                      <div className="flex gap-1" role="group" aria-label={`${tag} ${formatDatum(datum)}: verfügbare Zeit`}>
                        {ZEITFENSTER_OPTIONEN.map((min) => {
                          const aktiv = aktuell === min || (aktuell == null && min === 45);
                          return (
                            <button
                              key={min}
                              type="button"
                              aria-pressed={aktiv}
                              disabled={demo || beschaeftigt || datum < heute}
                              onClick={() => setzeZeitfenster(datum, min)}
                              className={cn(
                                "stat-mono min-h-11 min-w-11 rounded-md px-1.5 text-xs transition-colors disabled:opacity-50",
                                aktiv ? "bg-surface-2 text-foreground" : "text-muted-foreground hover:text-foreground"
                              )}
                            >
                              {min === 0 ? "–" : `${min}′`}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <label className="flex min-h-11 items-center gap-2 text-xs">
                        {daten.nichtVerfuegbar.includes(datum) ? "Keine Zeit" : "Training möglich"}
                        <Switch
                          aria-label={`${tag} ${formatDatum(datum)}: Training möglich`}
                          checked={!daten.nichtVerfuegbar.includes(datum)}
                          disabled={demo || beschaeftigt || datum < heute}
                          onCheckedChange={(v) => verfuegbarkeit(datum, v)}
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Automatische Anpassungen */}
      {anpassungen.length > 0 && (
        <div className="rounded-md border border-status-orange/35 px-4 py-3">
          <div className="flex items-start gap-2.5">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="text-xs font-medium text-status-orange">Plan automatisch angepasst</div>
              {anpassungen.map((a) => (
                <div key={a.einheitId} className="text-xs">
                  <span className="font-medium">{formatDatum(a.datum)}:</span> «{a.alterTitel}» → «{a.neuerTitel}»
                  <div className="text-muted-foreground">{a.grund}</div>
                  {a.bereitsGepusht && (
                    <div className="mt-0.5 flex items-center gap-1 text-[11px] text-status-orange">
                      <Watch className="size-3" />
                      Liegt noch in der alten Fassung auf der Uhr — neu senden.
                    </div>
                  )}
                </div>
              ))}
            </div>
            <button
              onClick={() => setAnpassungenWeg(true)}
              aria-label="Hinweis ausblenden"
              className="-mt-1 -mr-1 flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>
      )}

      {daten && daten.hinweise.length > 0 && (
        <div className="space-y-1.5">
          {daten.hinweise.map((h, i) => (
            <p key={i} className="border-l-2 border-primary/50 pl-3 text-xs leading-snug text-muted-foreground">
              {h}
            </p>
          ))}
        </div>
      )}

      {!daten ? (
        <div className="space-y-2">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg bg-card" />
          ))}
        </div>
      ) : daten.einheiten.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-6 py-10 text-center">
          <p className="mx-auto mb-4 max-w-sm text-sm text-muted-foreground">
            Für diese Woche ist noch kein Plan erstellt. Der Generator plant deine Woche Richtung {athlet.ziel.kurz} —
            passend zu Phase, Erholung und deiner verfügbaren Zeit.
          </p>
          <button
            onClick={generiere}
            disabled={demo || beschaeftigt}
            className="flaeche-lime inline-flex min-h-11 items-center gap-2 rounded-md px-5 text-sm font-medium disabled:opacity-60"
          >
            <RefreshCw className={cn("size-4", laedt && "gh-spin")} />
            Woche generieren
          </button>
          {demo && <DemoDeaktiviert className="mt-2" />}
        </div>
      ) : (
        <>
          {!demo && teile && (teile.zuSenden.length > 0 || pushProgress) && (
            <button
              disabled={pushProgress != null}
              onClick={() => setVorschau(true)}
              className="flaeche-lime relative flex min-h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-md text-sm font-medium disabled:opacity-90"
            >
              {pushProgress && (
                <span
                  className="absolute inset-y-0 left-0 bg-white/25"
                  style={{ width: `${(pushProgress.done / pushProgress.total) * 100}%`, transition: "width var(--dur-base) var(--ease-base)" }}
                />
              )}
              <span className="relative flex items-center gap-2">
                {pushProgress ? (
                  <>
                    <RefreshCw className="gh-spin size-4" />
                    {pushProgress.done} von {pushProgress.total}
                  </>
                ) : (
                  <>
                    <Send className="size-4" />
                    Einheiten an Garmin senden ({teile.zuSenden.length})
                  </>
                )}
              </span>
            </button>
          )}

          <ol className="space-y-4">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => {
              const datum = addTage(woche, i);
              const einheiten = daten.einheiten.filter((e) => e.datum === datum);
              const istHeute = datum === heute;
              // Rennrad-Ausrichtung: EP im Hintergrund, kein Taper
              const regel = daten.modus === "rad" ? null : taperRegelFuerTag(datum);
              const epTag = istEpTag(datum);
              return (
                <li key={datum}>
                  <div className="mb-1.5 flex items-baseline gap-2 px-1">
                    <span className={cn("text-sm font-medium", istHeute || epTag ? "text-primary" : "text-foreground")}>
                      {WOCHENTAGE[i]}
                    </span>
                    <span className="text-xs text-muted-foreground">{formatDatum(datum)}</span>
                    {istHeute && <span className="text-xs text-primary">heute</span>}
                  </div>
                  {regel && (
                    <p className="mb-1.5 px-1 text-xs leading-snug text-dim-foreground">
                      <span className={cn("font-medium", epTag ? "text-primary" : "text-muted-foreground")}>{regel.label}:</span>{" "}
                      {regel.begruendung}
                    </p>
                  )}
                  {einheiten.length === 0 ? (
                    <p className="px-1 text-xs text-dim-foreground">Kein Eintrag</p>
                  ) : (
                    <div className="space-y-2">
                      {einheiten.map((e) => (
                        <EinheitKarte
                          key={e.id}
                          e={e}
                          offen={offen === e.id}
                          naechste={naechste?.id === e.id}
                          demo={demo}
                          fehler={fehlgeschlagen.includes(e.id)}
                          onToggle={() => setOffen(offen === e.id ? null : e.id)}
                          onPush={() => pushe(e.id)}
                          onUnpush={() => entfernenVonUhr(e.id)}
                          onSync={(v) => toggleSync(e.id, v)}
                          onStatus={(st) => setzeStatus(e.id, st)}
                        />
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>

          <div className="flex justify-end">
            <Button variant="ghost" size="sm" className="min-h-10 text-muted-foreground" onClick={generiere} disabled={demo || beschaeftigt}>
              <RefreshCw className={cn("size-4", laedt && "gh-spin")} />
              {generiert ? "Neu generiert" : "Woche neu generieren"}
            </Button>
          </div>
        </>
      )}

      <SheetShell open={vorschau} onClose={() => setVorschau(false)}>
        <div className="px-5 pt-1.5">
          <h2 className="text-base font-medium">An Garmin senden</h2>
          {teile && (
            <div className="mt-3 space-y-3 text-sm">
              <div className="kachel-titel">Diese {teile.zuSenden.length} Einheiten werden übertragen</div>
              <ul className="max-h-56 space-y-1.5 overflow-y-auto">
                {teile.zuSenden.map((e) => (
                  <li key={e.id} className="flex items-center gap-2.5">
                    <ZielEinheitIcon typ={e.typ} />
                    <span className="flex-1 truncate">{e.titel}</span>
                    <span className="stat-mono text-[11px] text-dim-foreground">{formatDatum(e.datum)}</span>
                  </li>
                ))}
              </ul>
              {teile.uebersprungen.length > 0 && (
                <p className="text-[13px] text-dim-foreground">
                  {teile.uebersprungen.length} Einheit(en) übersprungen (nicht für Garmin markiert).
                </p>
              )}
              {teile.bereits.length > 0 && (
                <p className="text-[13px] text-dim-foreground">
                  {teile.bereits.length} bereits übertragen — werden nicht doppelt angelegt.
                </p>
              )}
            </div>
          )}
          <div className="mt-4 flex gap-2.5">
            <button onClick={() => setVorschau(false)} className="min-h-11 flex-1 rounded-md bg-surface text-sm font-medium">
              Abbrechen
            </button>
            <button
              disabled={!teile || teile.zuSenden.length === 0}
              onClick={() => teile && sendeAlle(teile.zuSenden.map((e) => e.id))}
              className="flaeche-lime flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md text-sm font-medium disabled:opacity-50"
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

function EinheitKarte({
  e,
  offen,
  naechste,
  demo,
  fehler,
  onToggle,
  onPush,
  onUnpush,
  onSync,
  onStatus,
}: {
  e: PlanEinheit;
  offen: boolean;
  naechste: boolean;
  demo: boolean;
  fehler: boolean;
  onToggle: () => void;
  onPush: () => void;
  onUnpush: () => void;
  onSync: (v: boolean) => void;
  onStatus: (s: "absolviert" | "geplant") => void;
}) {
  const istEp = e.typ === "ep";
  const kannPushen = istPushbar(e);
  const min = dauerMin(e);
  const intens = intensitaetLabel(e.typ);
  const uebungen = BODYWEIGHT && e.struktur?.sport === "kraft" ? (e.struktur.uebungen ?? []) : [];
  const zeilen = uebungen.length ? [] : strukturZeilen(e.struktur);
  const erledigt = e.status === "absolviert";

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-lg border border-border/70 bg-card",
        (naechste || istEp) && "border-primary/60",
        erledigt && "opacity-75"
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-0 left-0 w-0.5",
          istEp ? "bg-primary" : e.typ === "rennrad" ? "bg-blau" : einheitRand(iconTyp(e.typ))
        )}
      />
      <button type="button" className="flex w-full items-center gap-3 py-3 pr-3 pl-4 text-left" aria-expanded={offen} onClick={onToggle}>
        <ZielEinheitIcon typ={e.typ} />
        <div className="min-w-0 flex-1">
          {naechste && <div className="text-[11px] text-primary">Als Nächstes</div>}
          <div className={cn("text-[15px] leading-snug", erledigt && "line-through decoration-white/30")}>{e.titel}</div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {min != null && <span className="text-xs text-muted-foreground tabular-nums">~{min} Min</span>}
            {intens && (
              <span className={cn("text-xs", intens.hoch ? "text-coral" : intens.locker ? "text-primary" : "text-muted-foreground")}>
                {min != null ? "· " : ""}
                {intens.label}
              </span>
            )}
            {istEp && <span className="text-xs text-primary">fix · Checkliste</span>}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <StatusText e={e} fehler={fehler} />
          <ChevronDown className={cn("size-4 text-dim-foreground transition-transform", offen && "rotate-180")} aria-hidden />
        </div>
      </button>

      <div className="grid transition-[grid-template-rows]" style={{ gridTemplateRows: offen ? "1fr" : "0fr", transitionDuration: "var(--dur-base)" }}>
        <div className="min-h-0 overflow-hidden">
          <div className="space-y-3 border-t border-white/[0.06] py-3 pr-4 pl-5 text-sm">
            {e.beschreibung && <p className="leading-snug text-muted-foreground">{e.beschreibung}</p>}
            {uebungen.length > 0 && (
              <ol className="divide-y divide-border border-y border-border">
                {uebungen.map((u, idx) => (
                  <li key={idx} className="py-2 text-[13px]">
                    <div className="flex items-baseline justify-between gap-2">
                      <span>
                        {u.teil && TEIL_LABEL[u.teil] ? <span className="text-dim-foreground">{TEIL_LABEL[u.teil]}: </span> : null}
                        {u.name}
                      </span>
                      <span className="stat-mono shrink-0 text-[11px] text-muted-foreground">
                        {Math.round(uebungDauerS(u) / 60) || 1} Min
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground">{uebungsZeile(u)}</div>
                    {u.notiz && <div className="mt-0.5 text-xs leading-snug text-dim-foreground">{u.notiz}</div>}
                  </li>
                ))}
              </ol>
            )}
            {zeilen.length > 0 && (
              <ul className="space-y-1 border-l border-border pl-3">
                {zeilen.map((z, i) => (
                  <li key={i} className="text-[13px] leading-snug">
                    {z}
                  </li>
                ))}
              </ul>
            )}
            {e.struktur?.metronom && <Metronome />}
            {istEp && <EpCheckliste key={e.datum} datum={e.datum} />}
            {kannPushen && !demo && (
              <div className="flex items-center justify-between border-t border-border pt-2.5">
                <span>An Garmin senden</span>
                <Switch checked={e.syncToGarmin} onCheckedChange={onSync} />
              </div>
            )}
            {demo ? (
              <DemoDeaktiviert />
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {kannPushen && e.garminWorkoutId == null && (
                  <Button size="sm" variant="secondary" className="min-h-10" onClick={onPush}>
                    <Watch className="size-4" />
                    Auf die Uhr laden
                  </Button>
                )}
                {kannPushen && e.garminWorkoutId != null && (
                  <Button size="sm" variant="ghost" className="min-h-10" onClick={onUnpush}>
                    <X className="size-4" /> Von der Uhr entfernen
                  </Button>
                )}
                {e.typ !== "ruhe" && <StatusKnopf status={e.status} onSetze={onStatus} />}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
