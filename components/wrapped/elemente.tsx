"use client";

/**
 * Garmin Wrapped — gemeinsame Bausteine der Story: Farbwelten je Kapitel,
 * animierter Zähler, Sport-Symbole, Hintergrund-Lichter.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  Bike,
  CircleDot,
  Dumbbell,
  Flower2,
  Footprints,
  Mountain,
  MountainSnow,
  Snowflake,
  Waves,
  type LucideIcon,
} from "lucide-react";
import type { KapitelId } from "@/lib/engine/wrapped/story";
import type { WrappedSport } from "@/lib/engine/wrapped/typen";
import { wertText, type WertFormat } from "@/lib/engine/wrapped/format";
import { cn } from "@/lib/utils";

/* Farben aus den Design-Tokens (globals.css) */
const SALBEI = "#a4b99a";
const ORANGE = "#d69a72";
const BLAU = "#8fa6c1";
const LAVENDEL = "#b1a3c9";
const GOLD = "#d8c27a";

export const KAPITEL_FARBEN: Record<KapitelId, [string, string, string]> = {
  intro: [SALBEI, BLAU, ORANGE],
  zahlen: [SALBEI, BLAU, SALBEI],
  sport: [ORANGE, SALBEI, ORANGE],
  rekorde: [GOLD, ORANGE, GOLD],
  konstanz: [SALBEI, LAVENDEL, SALBEI],
  entwicklung: [BLAU, SALBEI, BLAU],
  gesundheit: [BLAU, LAVENDEL, BLAU],
  lifetime: [LAVENDEL, BLAU, LAVENDEL],
  persona: [LAVENDEL, ORANGE, GOLD],
  vergleich: [ORANGE, BLAU, SALBEI],
  schluss: [SALBEI, ORANGE, LAVENDEL],
};

export const SPORT_ICON: Record<WrappedSport, LucideIcon> = {
  lauf: Footprints,
  trail: MountainSnow,
  velo: Bike,
  wandern: Mountain,
  schwimmen: Waves,
  ski: Snowflake,
  kraft: Dumbbell,
  mobility: Flower2,
  sonstiges: CircleDot,
};

/** Farbe je Sportart (gleiche Bedeutung wie im übrigen Hub) */
export const SPORT_FARBE: Record<WrappedSport, string> = {
  lauf: ORANGE,
  trail: ORANGE,
  velo: BLAU,
  wandern: "#9aa5b3",
  schwimmen: BLAU,
  ski: "#d8dde3",
  kraft: SALBEI,
  mobility: LAVENDEL,
  sonstiges: "#9aa5b3",
};

const reduziert = "(prefers-reduced-motion: reduce)";

/** prefers-reduced-motion als Hook (Server: false) */
export function useRuhig(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(reduziert);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(reduziert).matches,
    () => false
  );
}

/** Zählt von 0 auf `ziel` hoch (ease-out); bei reduzierter Bewegung sofort */
export function useZaehler(ziel: number, dauerMs = 1200, verzoegerungMs = 150): number {
  const ruhig = useRuhig();
  const [wert, setWert] = useState(ruhig ? ziel : 0);
  useEffect(() => {
    if (ruhig) {
      setWert(ziel);
      return;
    }
    let raf = 0;
    let start: number | null = null;
    const tick = (t: number) => {
      if (start == null) start = t + verzoegerungMs;
      const p = Math.max(0, Math.min(1, (t - start) / dauerMs));
      setWert(ziel * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ziel, dauerMs, verzoegerungMs, ruhig]);
  return wert;
}

const ZAEHLBAR: WertFormat[] = ["anzahl", "stunden", "km", "hm", "tage", "wochen", "schritte", "sportarten", "bpm", "ms", "ctl"];

/** Grosse Kennzahl mit Einheit; zählt hoch, Screenreader lesen nur den Endwert */
export function GrosseZahl({ wert, format, className, einheitKlasse }: { wert: number; format: WertFormat; className?: string; einheitKlasse?: string }) {
  const zaehlbar = ZAEHLBAR.includes(format);
  const animiert = useZaehler(zaehlbar ? wert : 0);
  const anzeige = wertText(zaehlbar ? animiert : wert, format);
  const ende = wertText(wert, format);
  return (
    <span className={cn("inline-flex items-baseline gap-2", className)}>
      <span aria-hidden className="stat-display wrapped-glow tabular-nums">
        {anzeige.wert}
      </span>
      {ende.einheit && (
        <span aria-hidden className={cn("text-[0.28em] font-medium text-foreground/75", einheitKlasse)}>
          {ende.einheit}
        </span>
      )}
      <span className="sr-only">{ende.einheit ? `${ende.wert} ${ende.einheit}` : ende.wert}</span>
    </span>
  );
}

/** Kleine Überschrift über einer Karte */
export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("text-[11px] font-medium tracking-[0.2em] text-foreground/65 uppercase", className)}>{children}</p>;
}

/** Weiche, langsam wandernde Lichter im Hintergrund (rein dekorativ) */
export function Lichter({ farben, className }: { farben: readonly [string, string, string]; className?: string }) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      <div className="wrapped-blob" style={{ background: farben[0], width: "70%", height: "45%", left: "-20%", top: "-10%", ["--dx" as string]: "40px", ["--dy" as string]: "30px" }} />
      <div className="wrapped-blob" style={{ background: farben[1], width: "65%", height: "40%", right: "-25%", top: "35%", opacity: 0.4, ["--dx" as string]: "-36px", ["--dauer" as string]: "22s" }} />
      <div className="wrapped-blob" style={{ background: farben[2], width: "60%", height: "35%", left: "10%", bottom: "-15%", opacity: 0.35, ["--dy" as string]: "-34px", ["--dauer" as string]: "26s" }} />
    </div>
  );
}

/** Verzögerung für gestaffelte Einblendung */
export const v = (ms: number) => ({ ["--v" as string]: `${ms}ms` }) as React.CSSProperties;
