"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Trash2 } from "lucide-react";
import { SheetShell } from "@/components/ui/sheet-confirm";
import { useToast } from "@/components/ui/toast";
import { Antworten, FRAGEN, Frage, TAGEBUCH_TYP_LABEL, TagebuchTyp, istVollstaendig } from "@/lib/engine/tagebuch";
import { formatDatumLang } from "@/lib/format";
import { fehlerText } from "@/lib/fehler";
import { cn } from "@/lib/utils";

export interface TagebuchKontext {
  plannedWorkoutId?: string | null;
  activityId?: number | null;
  datum: string;
  typ: TagebuchTyp;
  titel: string;
}

const LABEL = "text-[13px] font-medium leading-snug";
const CHIP =
  "min-h-9 rounded-lg border px-3 text-[13px] font-medium transition-colors";
const CHIP_AUS = "border-border bg-background/40 text-muted-foreground";
const CHIP_AN = "border-primary bg-primary/15 text-foreground";

const SCHMERZ_SCHNELL = ["schmerzVor", "schmerzWaehrend", "schmerzNach"];

function SkalaFeld({
  frage,
  wert,
  onChange,
}: {
  frage: Extract<Frage, { art: "skala" }>;
  wert: number | undefined;
  onChange: (v: number | undefined) => void;
}) {
  const werte = Array.from({ length: frage.max - frage.min + 1 }, (_, i) => frage.min + i);
  return (
    <div>
      <div
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${werte.length}, minmax(0, 1fr))` }}
        role="radiogroup"
        aria-label={frage.label}
      >
        {werte.map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={wert === v}
            onClick={() => onChange(wert === v && !frage.pflicht ? undefined : v)}
            className={cn(
              "stat-mono h-9 rounded-md border text-[13px]",
              wert === v ? CHIP_AN : CHIP_AUS
            )}
          >
            {v}
          </button>
        ))}
      </div>
      {(frage.minLabel || frage.maxLabel) && (
        <div className="mt-1 flex justify-between text-[10px] text-dim-foreground">
          <span>{frage.minLabel}</span>
          <span>{frage.maxLabel}</span>
        </div>
      )}
    </div>
  );
}

function FrageFeld({
  frage,
  wert,
  onChange,
}: {
  frage: Frage;
  wert: unknown;
  onChange: (v: unknown) => void;
}) {
  switch (frage.art) {
    case "skala":
      return <SkalaFeld frage={frage} wert={typeof wert === "number" ? wert : undefined} onChange={onChange} />;
    case "auswahl":
      return (
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={frage.label}>
          {frage.optionen.map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={wert === o.id}
              onClick={() => onChange(wert === o.id && !frage.pflicht ? undefined : o.id)}
              className={cn(CHIP, wert === o.id ? CHIP_AN : CHIP_AUS)}
            >
              {o.label}
            </button>
          ))}
        </div>
      );
    case "mehrfach": {
      const liste = Array.isArray(wert) ? (wert as string[]) : [];
      const toggle = (id: string) => {
        if (id === "keine") return onChange(liste.includes("keine") ? [] : ["keine"]);
        const ohne = liste.filter((x) => x !== "keine");
        onChange(ohne.includes(id) ? ohne.filter((x) => x !== id) : [...ohne, id]);
      };
      return (
        <div className="flex flex-wrap gap-1.5">
          {frage.optionen.map((o) => (
            <button
              key={o.id}
              type="button"
              aria-pressed={liste.includes(o.id)}
              onClick={() => toggle(o.id)}
              className={cn(CHIP, liste.includes(o.id) ? CHIP_AN : CHIP_AUS)}
            >
              {o.label}
            </button>
          ))}
        </div>
      );
    }
    case "zahl":
      return (
        <div className="flex items-center gap-2">
          <input
            type="number"
            inputMode="decimal"
            min={frage.min}
            max={frage.max}
            step={frage.schritt ?? 1}
            value={typeof wert === "number" ? wert : ""}
            onChange={(e) => {
              const v = e.target.value === "" ? undefined : Number(e.target.value.replace(",", "."));
              onChange(v === undefined || !Number.isFinite(v) ? undefined : v);
            }}
            aria-label={frage.label}
            className="stat-mono h-10 w-28 rounded-lg border border-border bg-background/40 px-3 text-sm outline-none focus:border-primary"
          />
          <span className="text-[13px] text-muted-foreground">{frage.einheit}</span>
        </div>
      );
    case "text":
      return (
        <textarea
          value={typeof wert === "string" ? wert : ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={frage.platzhalter}
          rows={2}
          maxLength={2000}
          aria-label={frage.label}
          className="w-full rounded-lg border border-border bg-background/40 px-3 py-2 text-sm outline-none placeholder:text-dim-foreground focus:border-primary"
        />
      );
  }
}

/** Leere Antworten entfernen, damit die strenge Server-Validierung greift */
function bereinige(a: Antworten): Antworten {
  const out: Antworten = {};
  for (const [k, v] of Object.entries(a)) {
    if (v === undefined || v === null) continue;
    if (typeof v === "string" && v.trim() === "") continue;
    if (Array.isArray(v) && v.length === 0) continue;
    out[k] = typeof v === "string" ? v.trim() : v;
  }
  return out;
}

/**
 * Trainingstagebuch als Bottom-Sheet: 5–10 Fragen je nach Einheitstyp,
 * überwiegend Skalen und Auswahlfelder. Bestehende Einträge werden geladen
 * und können bearbeitet oder gelöscht werden.
 */
export function TagebuchSheet({
  kontext,
  onClose,
  onGespeichert,
}: {
  kontext: TagebuchKontext | null;
  onClose: () => void;
  onGespeichert?: () => void;
}) {
  const toast = useToast();
  const [antworten, setAntworten] = useState<Antworten>({});
  const [eintragId, setEintragId] = useState<string | null>(null);
  const [zustand, setZustand] = useState<"laedt" | "bereit" | "fehler">("laedt");
  const [speichert, setSpeichert] = useState(false);
  const [pflichtZeigen, setPflichtZeigen] = useState(false);

  const schluessel = kontext ? `${kontext.plannedWorkoutId ?? ""}|${kontext.activityId ?? ""}` : null;

  useEffect(() => {
    if (!kontext) return;
    let aktiv = true;
    setZustand("laedt");
    setAntworten({});
    setEintragId(null);
    setPflichtZeigen(false);
    const q = kontext.plannedWorkoutId
      ? `plannedWorkoutId=${encodeURIComponent(kontext.plannedWorkoutId)}`
      : `activityId=${kontext.activityId}`;
    fetch(`/api/tagebuch?${q}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r)))
      .then((d) => {
        if (!aktiv) return;
        if (d.eintrag && d.eintrag.typ === kontext.typ) {
          setAntworten((d.eintrag.antworten as Antworten) ?? {});
          setEintragId(d.eintrag.id);
        }
        setZustand("bereit");
      })
      .catch(() => aktiv && setZustand("fehler"));
    return () => {
      aktiv = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schluessel]);

  const fragen = useMemo(() => (kontext ? FRAGEN[kontext.typ] : []), [kontext]);
  const vollstaendig = kontext ? istVollstaendig(kontext.typ, antworten) : false;
  const beantwortet = fragen.filter((f) => {
    const v = antworten[f.id];
    return v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && v.length === 0);
  }).length;

  function setze(id: string, v: unknown) {
    setAntworten((a) => ({ ...a, [id]: v }));
  }

  async function speichere() {
    if (!kontext) return;
    if (!vollstaendig) {
      setPflichtZeigen(true);
      toast({ message: "Bitte noch die markierten Pflichtfragen beantworten.", variant: "error" });
      return;
    }
    setSpeichert(true);
    try {
      const res = await fetch("/api/tagebuch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plannedWorkoutId: kontext.plannedWorkoutId ?? null,
          activityId: kontext.activityId ?? null,
          datum: kontext.datum,
          typ: kontext.typ,
          antworten: bereinige(antworten),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ message: fehlerText(data, "Speichern fehlgeschlagen"), variant: "error" });
        return;
      }
      toast({ message: eintragId ? "Tagebuch aktualisiert." : "Tagebuch gespeichert." });
      onGespeichert?.();
      onClose();
    } catch {
      toast({ message: "Speichern fehlgeschlagen — keine Verbindung?", variant: "error" });
    } finally {
      setSpeichert(false);
    }
  }

  async function loesche() {
    if (!eintragId) return;
    const res = await fetch(`/api/tagebuch/${eintragId}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) {
      toast({ message: "Tagebucheintrag gelöscht." });
      onGespeichert?.();
      onClose();
    } else {
      toast({ message: "Löschen fehlgeschlagen.", variant: "error" });
    }
  }

  const schmerzfrei = SCHMERZ_SCHNELL.every((k) => antworten[k] === 0);

  return (
    <SheetShell open={kontext != null} onClose={onClose} labelledBy="tagebuch-titel">
      {kontext && (
        <div className="flex max-h-[85dvh] flex-col">
          <div className="px-5 pt-1.5 pb-3">
            <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-primary">
              Tagebuch · {TAGEBUCH_TYP_LABEL[kontext.typ]}
            </div>
            <h2 id="tagebuch-titel" className="text-base font-semibold leading-snug">
              {kontext.titel}
            </h2>
            <p className="text-xs text-muted-foreground">
              {formatDatumLang(kontext.datum)} · {beantwortet} von {fragen.length} beantwortet
            </p>
          </div>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 pb-4">
            {zustand === "laedt" && (
              <div className="space-y-3">
                {[...Array(4)].map((_, i) => (
                  <div key={i} className="h-14 animate-pulse rounded-lg bg-muted" />
                ))}
              </div>
            )}
            {zustand === "fehler" && (
              <p className="rounded-lg border border-status-red/40 bg-status-red/10 px-3 py-2.5 text-[13px]">
                Der Eintrag konnte nicht geladen werden. Bitte später erneut versuchen.
              </p>
            )}
            {zustand === "bereit" && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setAntworten((a) => ({
                      ...a,
                      ...Object.fromEntries(SCHMERZ_SCHNELL.map((k) => [k, schmerzfrei ? undefined : 0])),
                    }))
                  }
                  aria-pressed={schmerzfrei}
                  className={cn(
                    "flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border text-[13px] font-medium",
                    schmerzfrei ? CHIP_AN : CHIP_AUS
                  )}
                >
                  {schmerzfrei && <Check className="size-4 text-status-green" />}
                  Keine Schmerzen — vor, während und nach der Einheit
                </button>

                {fragen.map((f) => {
                  const pflicht = (f as { pflicht?: boolean }).pflicht;
                  const v = antworten[f.id];
                  const fehlt = pflichtZeigen && pflicht && (v === undefined || v === null || v === "");
                  return (
                    <div key={f.id} className={cn("space-y-1.5", fehlt && "rounded-lg ring-1 ring-status-red/60 ring-offset-4 ring-offset-card")}>
                      <div className={LABEL}>
                        {f.label}
                        {pflicht ? (
                          <span className="ml-1 text-primary" aria-label="Pflichtfrage">
                            *
                          </span>
                        ) : (
                          <span className="ml-1.5 text-[11px] font-normal text-dim-foreground">optional</span>
                        )}
                      </div>
                      <FrageFeld frage={f} wert={v} onChange={(w) => setze(f.id, w)} />
                    </div>
                  );
                })}
              </>
            )}
          </div>

          <div className="flex gap-2.5 border-t border-border/60 px-5 pt-3">
            {eintragId && (
              <button
                type="button"
                onClick={loesche}
                aria-label="Eintrag löschen"
                className="flex min-h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-status-red/40 text-status-red"
              >
                <Trash2 className="size-4" />
              </button>
            )}
            <button type="button" onClick={onClose} className="min-h-11 flex-1 rounded-lg bg-muted text-sm font-medium">
              Später
            </button>
            <button
              type="button"
              onClick={speichere}
              disabled={speichert || zustand !== "bereit"}
              className="min-h-11 flex-[1.4] rounded-lg bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              {speichert ? "Speichert …" : eintragId ? "Änderungen speichern" : "Speichern"}
            </button>
          </div>
        </div>
      )}
    </SheetShell>
  );
}
