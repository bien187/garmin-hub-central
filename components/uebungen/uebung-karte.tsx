"use client";

import { useState } from "react";
import { AlertTriangle, ChevronDown, ShieldCheck } from "lucide-react";
import { dosisText, uebung } from "@/lib/engine/uebungen";
import { KraftUebung } from "@/lib/garmin/workout-types";
import { cn } from "@/lib/utils";
import { FigurAnimation } from "./figur-animation";

const LABEL = "text-[10px] font-semibold uppercase tracking-[0.08em] text-dim-foreground";

/**
 * Eine Übung innerhalb einer Einheit: Name + Dosis, aufklappbar mit
 * Animation, Start-/Endposition, Ablauf, Technik, Fehlern und Sicherheit.
 * Bestehende Übungen zeigen bewusst keine Dosis („wie gewohnt").
 */
export function UebungKarte({
  eintrag,
  nummer,
  startOffen = false,
}: {
  eintrag: KraftUebung;
  nummer: number;
  startOffen?: boolean;
}) {
  const [offen, setOffen] = useState(startOffen);
  const u = eintrag.uebungId ? uebung(eintrag.uebungId) : undefined;
  const hatDetails = !!u && u.kategorie !== "bestehend";

  return (
    <div className="rounded-lg border border-border/70 bg-background/40">
      <button
        type="button"
        className="flex min-h-11 w-full items-center gap-2.5 px-3 py-2 text-left"
        onClick={() => hatDetails && setOffen((o) => !o)}
        aria-expanded={hatDetails ? offen : undefined}
      >
        <span className="stat-mono w-5 shrink-0 text-[11px] text-dim-foreground">{nummer}</span>
        <span className="flex-1 text-sm font-medium leading-snug">{eintrag.name}</span>
        <span
          className={cn(
            "stat-mono shrink-0 text-[11px]",
            eintrag.bestehend ? "text-dim-foreground" : "text-primary"
          )}
        >
          {dosisText(eintrag)}
        </span>
        {hatDetails && (
          <ChevronDown
            className={cn("size-4 shrink-0 text-muted-foreground transition-transform", offen && "rotate-180")}
          />
        )}
      </button>

      {hatDetails && offen && u && (
        <div className="space-y-3 border-t border-border/60 px-3 pb-3 pt-3 text-[13px] leading-relaxed">
          {u.animation && <FigurAnimation animation={u.animation} titel={u.name} />}

          <div className="grid gap-2.5">
            <div>
              <div className={LABEL}>Startposition</div>
              <p>{u.startposition}</p>
            </div>
            <div>
              <div className={LABEL}>Bewegung</div>
              <p>{u.bewegungsablauf}</p>
            </div>
            <div>
              <div className={LABEL}>Endposition</div>
              <p>{u.endposition}</p>
            </div>
          </div>

          <div>
            <div className={LABEL}>Technik</div>
            <ul className="mt-0.5 space-y-1">
              {u.technik.map((t, i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-[7px] size-1 shrink-0 rounded-full bg-primary" />
                  {t}
                </li>
              ))}
            </ul>
          </div>

          {u.haeufigeFehler.length > 0 && (
            <div>
              <div className={LABEL}>Häufige Fehler</div>
              <ul className="mt-0.5 space-y-1 text-muted-foreground">
                {u.haeufigeFehler.map((t, i) => (
                  <li key={i} className="flex gap-2">
                    <AlertTriangle className="mt-[3px] size-3 shrink-0 text-status-yellow" />
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex gap-2 rounded-lg bg-muted px-2.5 py-2 text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-status-green" />
            <span>{u.sicherheit}</span>
          </div>

          {u.equipment && (
            <p className="text-[11px] text-dim-foreground">Material: {u.equipment}</p>
          )}
        </div>
      )}
    </div>
  );
}
