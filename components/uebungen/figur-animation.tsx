"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import {
  Animation,
  BODEN_Y,
  KOPF_RADIUS,
  Pose,
  Requisit,
  SEGMENTE,
  interpoliere,
  segmentPunkte,
  zyklusT,
} from "@/lib/engine/figur";
import { cn } from "@/lib/utils";

/**
 * Einheitliche Übungs-Animation: eine Strichfigur pendelt zwischen Start-
 * und Endpose. Rein lokal (SVG), ohne Bilder oder Videos. Pfeile zeigen die
 * Bewegungsrichtung. Bei „Bewegung reduzieren" (Systemeinstellung) werden
 * Start- und Endpose als Standbild übereinander gezeigt.
 */

function Requisiten({ liste, pose }: { liste: Requisit[]; pose: Pose }) {
  return (
    <>
      {liste.map((r, i) => {
        switch (r.art) {
          case "boden":
            return (
              <line
                key={i}
                x1={6}
                x2={194}
                y1={BODEN_Y + 3.5}
                y2={BODEN_Y + 3.5}
                className="stroke-border"
                strokeWidth={2}
                strokeLinecap="round"
              />
            );
          case "wand":
            return (
              <g key={i}>
                <line x1={r.x} x2={r.x} y1={14} y2={BODEN_Y + 3.5} className="stroke-border" strokeWidth={3} strokeLinecap="round" />
                {[26, 46, 66, 86, 106].map((y) => (
                  <line
                    key={y}
                    x1={r.x}
                    x2={r.x + (r.x > 100 ? 6 : -6)}
                    y1={y}
                    y2={y + 6}
                    className="stroke-border"
                    strokeWidth={1.2}
                  />
                ))}
              </g>
            );
          case "stufe":
            return (
              <rect
                key={i}
                x={r.von}
                y={BODEN_Y + 3.5 - r.hoehe}
                width={r.bis - r.von}
                height={r.hoehe}
                rx={1.5}
                className="fill-muted stroke-border"
                strokeWidth={1.2}
              />
            );
          case "stuhl":
            return (
              <g key={i} className="stroke-border" strokeWidth={2.5} strokeLinecap="round" fill="none">
                <line x1={r.x - 12} x2={r.x + 12} y1={93} y2={93} />
                <line x1={r.x - 11} x2={r.x - 11} y1={93} y2={BODEN_Y + 3} />
                <line x1={r.x + 11} x2={r.x + 11} y1={93} y2={BODEN_Y + 3} />
                <line x1={r.x - 12} x2={r.x - 14} y1={93} y2={56} />
              </g>
            );
          case "band":
            return (
              <g key={i}>
                <line
                  x1={r.von[0]}
                  y1={r.von[1]}
                  x2={pose[r.zu][0]}
                  y2={pose[r.zu][1]}
                  className="stroke-status-yellow"
                  strokeWidth={1.8}
                  strokeDasharray="4 3"
                  strokeLinecap="round"
                />
                <circle cx={r.von[0]} cy={r.von[1]} r={2.5} className="fill-status-yellow" />
              </g>
            );
          case "handtuch":
            return (
              <line
                key={i}
                x1={r.von}
                x2={r.bis}
                y1={BODEN_Y + 1.5}
                y2={BODEN_Y + 1.5}
                className="stroke-status-yellow"
                strokeWidth={3}
                strokeLinecap="round"
                opacity={0.8}
              />
            );
        }
      })}
    </>
  );
}

function Figur({ pose, geist = false }: { pose: Pose; geist?: boolean }) {
  return (
    <g
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={geist ? 0.28 : 1}
      strokeDasharray={geist ? "3 4" : undefined}
    >
      {SEGMENTE.map((s, i) => (
        <polyline
          key={i}
          points={segmentPunkte(pose, s.punkte)}
          className="stroke-foreground"
          strokeWidth={s.fern ? 3.6 : 4.6}
          opacity={s.fern ? 0.38 : 1}
        />
      ))}
      <circle
        cx={pose.K[0]}
        cy={pose.K[1]}
        r={KOPF_RADIUS}
        className="fill-card stroke-foreground"
        strokeWidth={3}
        strokeDasharray={undefined}
      />
    </g>
  );
}

export function FigurAnimation({
  animation,
  titel,
  className,
  autoplay = true,
}: {
  animation: Animation;
  /** Für Screenreader */
  titel: string;
  className?: string;
  autoplay?: boolean;
}) {
  const markerId = useId().replace(/:/g, "");
  const [t, setT] = useState(0);
  const [laeuft, setLaeuft] = useState(autoplay);
  const [reduziert, setReduziert] = useState(false);
  const offsetRef = useRef(0);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const set = () => setReduziert(mq.matches);
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);

  useEffect(() => {
    if (!laeuft || reduziert) return;
    let raf = 0;
    let letzter = 0;
    const start = performance.now() - offsetRef.current;
    const tick = (jetzt: number) => {
      // ~30 fps reichen und schonen den Akku
      if (jetzt - letzter > 30) {
        letzter = jetzt;
        offsetRef.current = jetzt - start;
        setT(zyklusT(jetzt - start, animation.dauerMs, animation.pauseMs));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [laeuft, reduziert, animation.dauerMs, animation.pauseMs]);

  const [start, ende] = animation.posen;
  const pose = reduziert ? start : interpoliere(start, ende, t);
  const pfeilDeckkraft = reduziert ? 1 : Math.max(0.25, 1 - t * 0.9);

  return (
    <div className={cn("relative overflow-hidden rounded-lg bg-muted/60", className)}>
      <svg viewBox="0 0 200 140" role="img" aria-label={`Animation: ${titel}`} className="block h-auto w-full">
        <defs>
          <marker id={markerId} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" className="fill-primary" />
          </marker>
        </defs>
        <Requisiten liste={animation.requisiten} pose={pose} />
        {reduziert && <Figur pose={ende} geist />}
        <Figur pose={pose} />
        <g opacity={pfeilDeckkraft}>
          {animation.pfeile.map((p, i) => (
            <line
              key={i}
              x1={p.von[0]}
              y1={p.von[1]}
              x2={p.bis[0]}
              y2={p.bis[1]}
              className="stroke-primary"
              strokeWidth={2.4}
              strokeLinecap="round"
              markerEnd={`url(#${markerId})`}
            />
          ))}
        </g>
      </svg>
      <div className="pointer-events-none absolute inset-x-0 bottom-1.5 flex items-center justify-between px-2.5 text-[10px] font-medium uppercase tracking-[0.06em] text-dim-foreground">
        <span className={cn(!reduziert && t < 0.15 && "text-primary")}>Start</span>
        {/* Fortschritt zwischen Start- und Endposition */}
        <span className="mx-2 h-0.5 flex-1 overflow-hidden rounded-full bg-border">
          <span className="block h-full bg-primary" style={{ width: `${(reduziert ? 0 : t) * 100}%` }} />
        </span>
        <span className={cn(!reduziert && t > 0.85 && "text-primary")}>Ende</span>
      </div>
      {!reduziert && (
        <button
          type="button"
          onClick={() => setLaeuft((l) => !l)}
          aria-label={laeuft ? "Animation anhalten" : "Animation abspielen"}
          className="absolute right-1.5 top-1.5 flex size-8 items-center justify-center rounded-full bg-card/80 text-muted-foreground"
        >
          {laeuft ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
        </button>
      )}
    </div>
  );
}
