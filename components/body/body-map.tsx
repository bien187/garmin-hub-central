"use client";

import { memo } from "react";
import { erschoepfungFarbe, MuskelId } from "@/lib/engine/muscle";
import { cn } from "@/lib/utils";

/**
 * Selbst gezeichnete Flat-Silhouette (vorne + hinten). Jede Muskelgruppe hat
 * einen oder mehrere eigene Pfade (z. B. drei Köpfe des Quadrizeps); alle
 * Pfade einer Gruppe tragen dieselbe Farbe. Färbung nach Rest-Erschöpfung 0–100 %.
 * Rücken getrennt: Nacken/Trapez, Mitte oberer Rücken, hintere Schulter, Lat,
 * unterer Rücken.
 */

interface MuskelPfad {
  id: MuskelId;
  seite: "vorne" | "hinten";
  /** Pfad der linken Körperhälfte (wird gespiegelt) oder zentraler Pfad */
  d: string;
  zentral?: boolean;
}

// Koordinatensystem: 220 × 460 pro Figur, Körperachse x = 110
const PFADE: MuskelPfad[] = [
  /* ---- vorne ---- */
  { id: "nacken_trapez", seite: "vorne", d: "M100,64 Q93,76 75,81 L97,81 Q100,72 100,64 Z" },
  { id: "schultern", seite: "vorne", d: "M77,82 Q60,85 57,100 Q57,112 62,122 L70,117 Q76,104 83,90 Z" },
  { id: "brust", seite: "vorne", d: "M86,84 L108,86 L108,121 Q96,128 85,119 Q78,111 80,98 Z" },
  { id: "bizeps", seite: "vorne", d: "M63,124 Q70,121 76,118 Q78,141 73,160 Q64,162 57,156 Q56,138 63,124 Z" },
  { id: "unterarme", seite: "vorne", d: "M57,162 Q65,166 73,165 Q71,192 63,220 L55,220 Q50,190 57,162 Z" },
  { id: "bauch", seite: "vorne", d: "M98,130 L108,130 L108,146 L97,146 Q96,138 98,130 Z" },
  { id: "bauch", seite: "vorne", d: "M97,149 L108,149 L108,166 L97,166 Z" },
  { id: "bauch", seite: "vorne", d: "M97,169 L108,169 L108,187 L98,187 Z" },
  { id: "bauch", seite: "vorne", d: "M98,190 L108,190 L108,212 Q101,208 99,200 Z" },
  { id: "seitlicher_rumpf", seite: "vorne", d: "M85,123 Q90,129 94,131 L94,188 Q89,194 85,190 Q81,168 80,148 Q80,134 85,123 Z" },
  { id: "adduktoren", seite: "vorne", d: "M100,224 L108,228 Q106,246 106,262 Q102,268 99,262 Q97,242 100,224 Z" },
  { id: "quadrizeps", seite: "vorne", d: "M88,223 Q94,219 98,225 Q99,262 96,298 Q92,302 89,298 Q85,262 88,223 Z" },
  { id: "quadrizeps", seite: "vorne", d: "M80,227 Q84,223 87,227 Q84,264 87,303 Q81,301 79,290 Q74,258 80,227 Z" },
  { id: "quadrizeps", seite: "vorne", d: "M99,272 Q104,280 104,298 Q101,309 94,305 Q97,290 99,272 Z" },
  { id: "schienbeine", seite: "vorne", d: "M86,334 Q92,329 95,335 Q94,370 92,398 L88,398 Q84,366 86,334 Z" },
  { id: "waden", seite: "vorne", d: "M97,338 Q102,336 103,346 Q102,366 98,380 L96,378 Q98,358 97,338 Z" },
  /* ---- hinten ---- */
  { id: "nacken_trapez", seite: "hinten", d: "M100,62 L110,60 L110,92 Q100,91 91,87 Q84,84 75,81 Q92,75 100,62 Z" },
  { id: "hintere_schulter", seite: "hinten", d: "M75,83 Q60,86 57,100 Q57,112 62,121 L71,115 Q79,103 87,92 Q82,86 75,83 Z" },
  { id: "ruecken_mitte", seite: "hinten", d: "M90,90 Q100,94 110,95 L110,150 Q101,140 95,128 Q85,120 81,107 Q83,96 90,90 Z" },
  { id: "oberer_ruecken_lat", seite: "hinten", d: "M79,112 Q86,126 95,133 Q100,142 101,156 L99,188 Q90,184 86,173 Q79,151 78,130 Q77,120 79,112 Z" },
  { id: "unterer_ruecken", seite: "hinten", d: "M103,156 L108,162 L108,212 L99,212 Q100,190 103,156 Z" },
  { id: "seitlicher_rumpf", seite: "hinten", d: "M86,180 Q91,187 97,191 L97,210 Q90,212 85,206 Q83,193 86,180 Z" },
  { id: "trizeps", seite: "hinten", d: "M60,124 Q66,121 76,118 Q78,141 74,158 Q66,162 57,156 Q55,138 60,124 Z" },
  { id: "unterarme", seite: "hinten", d: "M57,162 Q65,166 73,165 Q71,192 63,220 L55,220 Q50,190 57,162 Z" },
  { id: "gesaess", seite: "hinten", d: "M84,216 Q96,210 108,216 L108,252 Q96,260 86,254 Q79,240 84,216 Z" },
  { id: "hamstrings", seite: "hinten", d: "M82,262 Q88,258 94,262 Q94,296 92,318 Q86,320 83,314 Q78,290 82,262 Z" },
  { id: "hamstrings", seite: "hinten", d: "M96,262 Q102,260 106,264 Q105,296 101,318 Q97,320 95,316 Q97,290 96,262 Z" },
  { id: "waden", seite: "hinten", d: "M84,334 Q89,328 94,332 Q94,356 92,372 Q87,376 84,368 Q81,350 84,334 Z" },
  { id: "waden", seite: "hinten", d: "M96,332 Q102,330 104,338 Q104,360 99,376 Q95,374 94,368 Q96,350 96,332 Z" },
];

/** Basis-Silhouette: Kopf, Hals, Rumpf, Arme und Beine (linke Hälfte, gespiegelt) */
const SILHOUETTE: { d: string; zentral?: boolean }[] = [
  { d: "M110,13 Q128,13 128,36 Q128,58 110,60 Q92,58 92,36 Q92,13 110,13 Z", zentral: true },
  { d: "M101,54 L119,54 L121,70 L99,70 Z", zentral: true },
  { d: "M110,64 L99,64 Q94,76 74,80 Q58,84 55,100 Q54,112 59,124 L77,120 Q79,152 85,190 Q81,204 78,220 L110,222 Z" },
  { d: "M59,124 Q53,142 55,160 Q49,192 52,222 L50,238 Q54,248 61,246 L63,224 Q73,192 74,164 Q78,142 77,120 Z" },
  { d: "M78,220 L110,222 L110,232 Q107,236 106,262 Q106,300 104,318 Q106,334 104,352 Q102,382 100,404 L105,422 L82,422 L87,404 Q81,372 81,348 Q80,330 84,318 Q75,290 75,252 Q75,232 78,220 Z" },
];

function Silhouette() {
  return (
    <g className="fill-muted/60">
      {SILHOUETTE.map((s, i) => (
        <g key={i}>
          <path d={s.d} />
          {!s.zentral && <path d={s.d} transform="translate(220,0) scale(-1,1)" />}
        </g>
      ))}
    </g>
  );
}

interface BodyMapProps {
  werte: Partial<Record<MuskelId, number>>;
  onSelect?: (id: MuskelId) => void;
  ausgewaehlt?: MuskelId | null;
  mini?: boolean;
  className?: string;
}

export const BodyMap = memo(function BodyMap({
  werte,
  onSelect,
  ausgewaehlt,
  mini = false,
  className,
}: BodyMapProps) {
  const figur = (seite: "vorne" | "hinten") => (
    <svg
      viewBox="0 0 220 460"
      // Explizite Höhe statt h-full: Safari kollabiert SVGs mit h-full in
      // auto-hohen Flex-Containern auf 0
      className={cn("w-auto", mini ? "h-40" : "h-105 max-h-[60vh]")}
      role="img"
      aria-label={`Muskelstatus ${seite}`}
    >
      <Silhouette />
      {PFADE.filter((p) => p.seite === seite).map((p, i) => {
        const wert = werte[p.id] ?? 0;
        const farbe = erschoepfungFarbe(wert);
        const istAktiv = ausgewaehlt === p.id;
        const gemeinsam = {
          fill: farbe,
          className: cn(
            "transition-opacity",
            onSelect && "cursor-pointer hover:opacity-80",
            istAktiv && "stroke-foreground"
          ),
          strokeWidth: istAktiv ? 2 : 0,
          onClick: onSelect ? () => onSelect(p.id) : undefined,
        };
        return (
          <g key={`${p.seite}-${p.id}-${i}`}>
            <path d={p.d} {...gemeinsam} />
            {!p.zentral && (
              <path d={p.d} transform="translate(220,0) scale(-1,1)" {...gemeinsam} />
            )}
          </g>
        );
      })}
      {!mini && (
        <text
          x="110"
          y="452"
          textAnchor="middle"
          className="fill-muted-foreground text-[13px]"
        >
          {seite === "vorne" ? "Vorne" : "Hinten"}
        </text>
      )}
    </svg>
  );

  return (
    <div className={cn("flex items-start justify-center gap-2", className)}>
      {figur("vorne")}
      {figur("hinten")}
    </div>
  );
});
