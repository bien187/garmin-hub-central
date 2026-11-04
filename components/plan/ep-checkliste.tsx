"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { EP_CHECKLISTE, alleChecklistIds } from "@/lib/ep/checkliste";
import { cn } from "@/lib/utils";

function storageKey(datum: string): string {
  return `ghq:ep-checkliste:${datum}`;
}

function ladeFortschritt(datum: string): string[] {
  try {
    const roh = window.localStorage.getItem(storageKey(datum));
    const werte = roh ? (JSON.parse(roh) as unknown) : [];
    return Array.isArray(werte)
      ? werte.filter((v): v is string => typeof v === "string")
      : [];
  } catch {
    return [];
  }
}

/**
 * EP-Checkliste mit lokaler Persistenz. Die Inhalte stehen in
 * `lib/ep/checkliste.ts`, die UI kennt nur Gruppen und IDs — so lassen
 * sich Punkte pflegen, ohne die Komponente anzufassen.
 */
export function EpCheckliste({ datum }: { datum: string }) {
  const alleIds = useMemo(() => alleChecklistIds(), []);
  const [erledigt, setErledigt] = useState<string[]>([]);
  const [geladen, setGeladen] = useState(false);

  useEffect(() => {
    setErledigt(ladeFortschritt(datum));
    setGeladen(true);
  }, [datum]);

  const speichern = useCallback(
    (ids: string[]) => {
      setErledigt(ids);
      try {
        window.localStorage.setItem(storageKey(datum), JSON.stringify(ids));
      } catch {
        // Privater Modus/Storage voll: UI bleibt funktionsfähig, nur ohne
        // Persistenz. Kein Grund, die Checkliste zu blockieren.
      }
    },
    [datum]
  );

  function toggle(id: string) {
    speichern(
      erledigt.includes(id)
        ? erledigt.filter((x) => x !== id)
        : [...erledigt, id]
    );
  }

  function zuruecksetzen() {
    speichern([]);
  }

  const gesamt = alleIds.length;
  const erledigtAnzahl = erledigt.filter((id) => alleIds.includes(id)).length;
  const prozent = gesamt > 0 ? (erledigtAnzahl / gesamt) * 100 : 0;

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-primary">
              EP-Checkliste
            </div>
            <div className="text-[11px] text-muted-foreground">
              {geladen ? `${erledigtAnzahl} von ${gesamt} erledigt` : "wird geladen…"}
            </div>
          </div>
          <button
            onClick={zuruecksetzen}
            disabled={erledigtAnzahl === 0}
            className="flex min-h-8 items-center gap-1.5 rounded-lg bg-muted px-2.5 text-[11px] text-muted-foreground disabled:opacity-50"
          >
            <RotateCcw className="size-3" />
            Zurücksetzen
          </button>
        </div>
        <Progress value={prozent} className="mt-2 h-2" />
      </div>

      <div className="space-y-3">
        {EP_CHECKLISTE.map((gruppe) => (
          <div key={gruppe.id}>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                {gruppe.titel}
              </h4>
              <span className="text-[10px] text-dim-foreground">
                {gruppe.items.filter((i) => erledigt.includes(i.id)).length}/
                {gruppe.items.length}
              </span>
            </div>
            {gruppe.hinweis && (
              <p className="mb-1.5 text-[11px] text-dim-foreground">
                {gruppe.hinweis}
              </p>
            )}
            <div className="space-y-1">
              {gruppe.items.map((item) => {
                const aktiv = erledigt.includes(item.id);
                return (
                  <button
                    key={item.id}
                    onClick={() => toggle(item.id)}
                    aria-pressed={aktiv}
                    className={cn(
                      "flex w-full items-start gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors",
                      aktiv
                        ? "border-primary/30 bg-primary/5"
                        : "border-border bg-card"
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border",
                        aktiv
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-muted-foreground/40"
                      )}
                    >
                      {aktiv && <Check className="size-3" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "block text-[13px]",
                          aktiv && "text-muted-foreground line-through"
                        )}
                      >
                        {item.text}
                      </span>
                      {item.detail && (
                        <span className="mt-0.5 block text-[11px] leading-snug text-dim-foreground">
                          {item.detail}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
