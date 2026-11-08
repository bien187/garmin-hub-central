"use client";

import { useEffect, useRef, useState } from "react";

/** Zählt beim ERSTEN Mount 0→value (§6 Nr. 2). reduced-motion: sofort. */
function useCountUp(value: number, durationMs = 420): number {
  const [n, setN] = useState(value);
  const gestartet = useRef(false);
  useEffect(() => {
    if (gestartet.current) {
      setN(value);
      return;
    }
    gestartet.current = true;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setN(value);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const f = Math.min(1, (t - start) / durationMs);
      // ease-out
      setN(Math.round(value * (1 - Math.pow(1 - f, 3))));
      if (f < 1) raf = requestAnimationFrame(tick);
    };
    setN(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return n;
}

export function CountdownHero({
  wochen,
  tage,
  vorbei,
  epTag = null,
  phaseNr,
  phaseName,
  epDatumLang,
  titelZusatz,
  trainingsWoche,
}: {
  wochen: number;
  tage: number;
  vorbei: boolean;
  /** 1 bzw. 2 an den EP-Tagen */
  epTag?: 1 | 2 | null;
  phaseNr: number;
  phaseName: string;
  epDatumLang: string;
  /** kleiner Zusatz direkt neben dem Titel (nur Dashboard-Seite) */
  titelZusatz?: string;
  /** Rennrad-Ausrichtung: Trainingswoche statt EP-Countdown als Hauptzahl */
  trainingsWoche?: { stunden: number; block: string };
}) {
  const w = useCountUp(wochen);
  const t = useCountUp(tage);
  const minuten = useCountUp(Math.round((trainingsWoche?.stunden ?? 0) * 60));

  if (trainingsWoche) {
    return (
      <div>
        <div className="flex flex-wrap items-baseline gap-x-2">
          <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-dim-foreground">Trainingswoche</div>
          {titelZusatz && (
            <span data-easter-egg className="text-[10px] font-medium text-primary/80">
              {titelZusatz}
            </span>
          )}
        </div>
        <div className="stat-display text-[34px] leading-none tabular-nums">
          {Math.floor(minuten / 60)}:{String(minuten % 60).padStart(2, "0")}
          <span className="text-lg font-normal text-dim-foreground"> h diese Woche</span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.06em] text-primary">
            {trainingsWoche.block}
          </span>
          <span className="text-[13px] text-muted-foreground">
            {vorbei ? "EP absolviert" : epTag ? `EP – Tag ${epTag}` : `EP in ${wochen} Wo ${tage} T · ${epDatumLang}`}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-dim-foreground">
          Eignungsprüfung Grenadier
        </div>
        {titelZusatz && (
          <span data-easter-egg className="text-[10px] font-medium text-primary/80">
            {titelZusatz}
          </span>
        )}
      </div>
      {vorbei ? (
        <div className="stat-display text-[34px] leading-none">EP absolviert</div>
      ) : epTag ? (
        <div className="stat-display text-[34px] leading-none">EP – Tag {epTag}</div>
      ) : (
        <div className="stat-display text-[34px] leading-none tabular-nums">
          {w}
          <span className="text-lg font-normal text-dim-foreground"> Wo </span>
          {t}
          <span className="text-lg font-normal text-dim-foreground"> Tage</span>
        </div>
      )}
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.06em] text-primary">
          Phase {phaseNr}: {phaseName}
        </span>
        <span className="text-[13px] text-muted-foreground">bis {epDatumLang}</span>
      </div>
    </div>
  );
}
