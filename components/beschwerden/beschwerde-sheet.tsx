"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { SheetShell } from "@/components/ui/sheet-confirm";
import { useToast } from "@/components/ui/toast";
import {
  ALLTAG,
  ARTEN,
  LOKALISATIONEN,
  SEITEN,
  TRAINING_AUSWIRKUNG,
  WARNSIGNALE,
} from "@/lib/engine/beschwerden";
import { fehlerText } from "@/lib/fehler";
import { cn } from "@/lib/utils";

export interface BeschwerdeDto {
  id: string;
  zeitpunkt: string;
  intensitaet: number;
  lokalisation: string;
  seite: string;
  art: string;
  dauerTage: number | null;
  alltag: number;
  trainingAuswirkung: string;
  warnsignale: string[] | null;
  notiz: string | null;
}

interface Formular {
  zeit: string;
  intensitaet: number | null;
  lokalisation: string | null;
  seite: string | null;
  art: string | null;
  dauerTage: string;
  alltag: number;
  trainingAuswirkung: string;
  warnsignale: string[];
  notiz: string;
}

const LABEL = "text-[13px] font-medium leading-snug";
const CHIP = "min-h-9 rounded-lg border px-3 text-[13px] font-medium transition-colors";
const CHIP_AUS = "border-border bg-background/40 text-muted-foreground";
const CHIP_AN = "border-primary bg-primary/15 text-foreground";
const CHIP_WARN = "border-status-red/60 bg-status-red/15 text-foreground";

/** Date → Wert für <input type="datetime-local"> in Ortszeit */
function alsLokalInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function leer(): Formular {
  return {
    zeit: alsLokalInput(new Date()),
    intensitaet: null,
    lokalisation: null,
    seite: null,
    art: null,
    dauerTage: "",
    alltag: 0,
    trainingAuswirkung: "keine",
    warnsignale: [],
    notiz: "",
  };
}

function ausDto(b: BeschwerdeDto): Formular {
  return {
    zeit: alsLokalInput(new Date(b.zeitpunkt)),
    intensitaet: b.intensitaet,
    lokalisation: b.lokalisation,
    seite: b.seite,
    art: b.art,
    dauerTage: b.dauerTage != null ? String(b.dauerTage) : "",
    alltag: b.alltag,
    trainingAuswirkung: b.trainingAuswirkung,
    warnsignale: b.warnsignale ?? [],
    notiz: b.notiz ?? "",
  };
}

function Chips<T extends string | number>({
  optionen,
  wert,
  onChange,
  label,
}: {
  optionen: readonly { id: T; label: string }[];
  wert: T | null;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
      {optionen.map((o) => (
        <button
          key={String(o.id)}
          type="button"
          role="radio"
          aria-checked={wert === o.id}
          onClick={() => onChange(o.id)}
          className={cn(CHIP, wert === o.id ? CHIP_AN : CHIP_AUS)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Beschwerde erfassen oder bearbeiten — unabhängig von Garmin und von einer
 * Trainingseinheit. Die Verknüpfung zu den Einheiten der 72 Stunden davor
 * berechnet der Server beim Lesen.
 */
export function BeschwerdeSheet({
  offen,
  beschwerde,
  onClose,
  onGespeichert,
}: {
  offen: boolean;
  /** vorhandene Beschwerde zum Bearbeiten; null = neu */
  beschwerde: BeschwerdeDto | null;
  onClose: () => void;
  onGespeichert?: () => void;
}) {
  const toast = useToast();
  const [f, setF] = useState<Formular>(leer);
  const [speichert, setSpeichert] = useState(false);
  const [pflichtZeigen, setPflichtZeigen] = useState(false);

  useEffect(() => {
    if (!offen) return;
    setF(beschwerde ? ausDto(beschwerde) : leer());
    setPflichtZeigen(false);
  }, [offen, beschwerde]);

  const setze = <K extends keyof Formular>(k: K, v: Formular[K]) => setF((alt) => ({ ...alt, [k]: v }));
  const vollstaendig = f.intensitaet != null && f.lokalisation && f.seite && f.art && f.zeit;
  const fehlt = (ok: unknown) => pflichtZeigen && !ok && "rounded-lg ring-1 ring-status-red/60 ring-offset-4 ring-offset-card";

  async function speichere() {
    if (!vollstaendig) {
      setPflichtZeigen(true);
      toast({ message: "Bitte Stärke, Ort, Seite und Art angeben.", variant: "error" });
      return;
    }
    const zeitpunkt = new Date(f.zeit);
    if (Number.isNaN(zeitpunkt.getTime())) {
      toast({ message: "Ungültiger Zeitpunkt.", variant: "error" });
      return;
    }
    const dauer = f.dauerTage.trim() === "" ? null : Number(f.dauerTage.replace(",", "."));
    if (dauer != null && (!Number.isFinite(dauer) || dauer < 0 || dauer > 60)) {
      toast({ message: "Dauer bitte in Tagen zwischen 0 und 60 angeben.", variant: "error" });
      return;
    }
    setSpeichert(true);
    try {
      const res = await fetch(beschwerde ? `/api/beschwerden/${beschwerde.id}` : "/api/beschwerden", {
        method: beschwerde ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          zeitpunkt: zeitpunkt.toISOString(),
          intensitaet: f.intensitaet,
          lokalisation: f.lokalisation,
          seite: f.seite,
          art: f.art,
          dauerTage: dauer,
          alltag: f.alltag,
          trainingAuswirkung: f.trainingAuswirkung,
          warnsignale: f.warnsignale,
          notiz: f.notiz.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ message: fehlerText(data, "Speichern fehlgeschlagen"), variant: "error" });
        return;
      }
      toast({ message: beschwerde ? "Beschwerde aktualisiert." : "Beschwerde gespeichert." });
      onGespeichert?.();
      onClose();
    } catch {
      toast({ message: "Speichern fehlgeschlagen — keine Verbindung?", variant: "error" });
    } finally {
      setSpeichert(false);
    }
  }

  async function loesche() {
    if (!beschwerde) return;
    const res = await fetch(`/api/beschwerden/${beschwerde.id}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) {
      toast({ message: "Beschwerde gelöscht." });
      onGespeichert?.();
      onClose();
    } else {
      toast({ message: "Löschen fehlgeschlagen.", variant: "error" });
    }
  }

  const skala = Array.from({ length: 11 }, (_, i) => i);

  return (
    <SheetShell open={offen} onClose={onClose} labelledBy="beschwerde-titel">
      <div className="flex max-h-[85dvh] flex-col">
        <div className="px-5 pt-1.5 pb-3">
          <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-primary">Beschwerden</div>
          <h2 id="beschwerde-titel" className="text-base font-semibold leading-snug">
            {beschwerde ? "Beschwerde bearbeiten" : "Beschwerde erfassen"}
          </h2>
          <p className="text-xs text-muted-foreground">
            Auch Tage nach dem Training — die Einheiten davor werden automatisch zugeordnet.
          </p>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 pb-4">
          <div className="space-y-1.5">
            <label htmlFor="beschwerde-zeit" className={LABEL}>
              Wann aufgetreten?
            </label>
            <input
              id="beschwerde-zeit"
              type="datetime-local"
              value={f.zeit}
              max={alsLokalInput(new Date())}
              onChange={(e) => setze("zeit", e.target.value)}
              className="stat-mono block h-10 w-full rounded-lg border border-border bg-background/40 px-3 text-sm outline-none focus:border-primary"
            />
          </div>

          <div className={cn("space-y-1.5", fehlt(f.intensitaet != null))}>
            <div className={LABEL}>
              Stärke <span className="text-primary">*</span>
            </div>
            <div
              className="grid gap-1"
              style={{ gridTemplateColumns: "repeat(11, minmax(0, 1fr))" }}
              role="radiogroup"
              aria-label="Stärke von 0 bis 10"
            >
              {skala.map((v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={f.intensitaet === v}
                  onClick={() => setze("intensitaet", v)}
                  className={cn("stat-mono h-9 rounded-md border text-[13px]", f.intensitaet === v ? CHIP_AN : CHIP_AUS)}
                >
                  {v}
                </button>
              ))}
            </div>
            <div className="flex justify-between text-[10px] text-dim-foreground">
              <span>kaum spürbar</span>
              <span>sehr stark</span>
            </div>
          </div>

          <div className={cn("space-y-1.5", fehlt(f.lokalisation))}>
            <div className={LABEL}>
              Wo? <span className="text-primary">*</span>
            </div>
            <Chips optionen={LOKALISATIONEN} wert={f.lokalisation} onChange={(v) => setze("lokalisation", v)} label="Ort" />
          </div>

          <div className={cn("space-y-1.5", fehlt(f.seite))}>
            <div className={LABEL}>
              Seite <span className="text-primary">*</span>
            </div>
            <Chips optionen={SEITEN} wert={f.seite} onChange={(v) => setze("seite", v)} label="Seite" />
          </div>

          <div className={cn("space-y-1.5", fehlt(f.art))}>
            <div className={LABEL}>
              Wie fühlt es sich an? <span className="text-primary">*</span>
            </div>
            <Chips optionen={ARTEN} wert={f.art} onChange={(v) => setze("art", v)} label="Art der Beschwerde" />
          </div>

          <div className="space-y-1.5">
            <div className={LABEL}>Beeinträchtigung im Alltag</div>
            <Chips
              optionen={ALLTAG.map((a) => ({ id: a.wert as number, label: a.label }))}
              wert={f.alltag}
              onChange={(v) => setze("alltag", v)}
              label="Beeinträchtigung im Alltag"
            />
          </div>

          <div className="space-y-1.5">
            <div className={LABEL}>Auswirkung auf das nächste Training</div>
            <Chips
              optionen={TRAINING_AUSWIRKUNG}
              wert={f.trainingAuswirkung}
              onChange={(v) => setze("trainingAuswirkung", v)}
              label="Auswirkung auf das nächste Training"
            />
          </div>

          <div className="space-y-1.5">
            <div className={LABEL}>
              Trifft etwas davon zu?
              <span className="ml-1.5 text-[11px] font-normal text-dim-foreground">Warnzeichen</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {WARNSIGNALE.map((w) => {
                const an = f.warnsignale.includes(w.id);
                return (
                  <button
                    key={w.id}
                    type="button"
                    aria-pressed={an}
                    onClick={() =>
                      setze("warnsignale", an ? f.warnsignale.filter((x) => x !== w.id) : [...f.warnsignale, w.id])
                    }
                    className={cn(CHIP, "text-left", an ? CHIP_WARN : CHIP_AUS)}
                  >
                    {w.label}
                  </button>
                );
              })}
            </div>
            {f.warnsignale.length > 0 && (
              <p className="rounded-lg border border-status-red/40 bg-status-red/10 px-3 py-2.5 text-[13px] leading-snug">
                Mit diesen Zeichen wird die Lauf- und Marschbelastung nicht weiter gesteigert. Bitte ärztlich oder
                physiotherapeutisch abklären lassen — die App stellt keine Diagnose.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="beschwerde-dauer" className={LABEL}>
              Dauer
              <span className="ml-1.5 text-[11px] font-normal text-dim-foreground">optional, später nachtragen</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                id="beschwerde-dauer"
                type="number"
                inputMode="decimal"
                min={0}
                max={60}
                step={0.5}
                value={f.dauerTage}
                onChange={(e) => setze("dauerTage", e.target.value)}
                className="stat-mono h-10 w-28 rounded-lg border border-border bg-background/40 px-3 text-sm outline-none focus:border-primary"
              />
              <span className="text-[13px] text-muted-foreground">Tage</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="beschwerde-notiz" className={LABEL}>
              Notiz
              <span className="ml-1.5 text-[11px] font-normal text-dim-foreground">optional</span>
            </label>
            <textarea
              id="beschwerde-notiz"
              value={f.notiz}
              onChange={(e) => setze("notiz", e.target.value)}
              rows={2}
              maxLength={1000}
              placeholder="z. B. beim Treppensteigen, morgens stärker"
              className="w-full rounded-lg border border-border bg-background/40 px-3 py-2 text-sm outline-none placeholder:text-dim-foreground focus:border-primary"
            />
          </div>
        </div>

        <div className="flex gap-2.5 border-t border-border/60 px-5 pt-3">
          {beschwerde && (
            <button
              type="button"
              onClick={loesche}
              aria-label="Beschwerde löschen"
              className="flex min-h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-status-red/40 text-status-red"
            >
              <Trash2 className="size-4" />
            </button>
          )}
          <button type="button" onClick={onClose} className="min-h-11 flex-1 rounded-lg bg-muted text-sm font-medium">
            Abbrechen
          </button>
          <button
            type="button"
            onClick={speichere}
            disabled={speichert}
            className="min-h-11 flex-[1.4] rounded-lg bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            {speichert ? "Speichert …" : beschwerde ? "Änderungen speichern" : "Speichern"}
          </button>
        </div>
      </div>
    </SheetShell>
  );
}
