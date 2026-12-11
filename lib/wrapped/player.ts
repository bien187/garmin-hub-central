/**
 * Garmin Wrapped — Logik des Story-Players, rein und testbar (kein DOM).
 *
 * Regeln:
 *  - Auto-Play: Die laufende Zeit einer Karte wächst nur, solange nichts
 *    anhält (Pause, Gedrückthalten, verborgener Tab, offener Dialog, Laden).
 *    Ist die Dauer erreicht, folgt die nächste Karte; auf der letzten Karte
 *    bleibt der Player stehen (kein Endlos-Loop, kein automatisches Schliessen).
 *  - Manuelle Navigation startet die Zeit der neuen Karte bei 0. Eine
 *    bewusste Pause bleibt bestehen — wer pausiert, liest in Ruhe weiter.
 *  - „Zurück" auf der ersten Karte beginnt sie von vorn.
 *  - Fortschritt: frühere Karten voll, aktuelle anteilig, spätere leer.
 */

export interface PlayerZustand {
  index: number;
  anzahl: number;
  /** verstrichene Zeit der aktuellen Karte in ms */
  vergangenMs: number;
  /** vom Nutzer pausiert */
  pausiert: boolean;
  /** letzte Karte vollständig abgelaufen */
  beendet: boolean;
}

export type PlayerAktion =
  | { typ: "weiter" }
  | { typ: "zurueck" }
  | { typ: "springe"; index: number }
  | { typ: "pause" }
  | { typ: "fortsetzen" }
  | { typ: "umschalten" }
  | { typ: "anzahl"; anzahl: number }
  | { typ: "neustart" }
  | { typ: "zeit"; dtMs: number; dauerMs: number };

export function startZustand(anzahl: number, index = 0): PlayerZustand {
  return { index: Math.max(0, Math.min(index, Math.max(0, anzahl - 1))), anzahl, vergangenMs: 0, pausiert: false, beendet: false };
}

const neueKarte = (z: PlayerZustand, index: number): PlayerZustand => ({
  ...z,
  index: Math.max(0, Math.min(index, z.anzahl - 1)),
  vergangenMs: 0,
  beendet: false,
});

export function playerReducer(z: PlayerZustand, a: PlayerAktion): PlayerZustand {
  switch (a.typ) {
    case "weiter":
      if (z.anzahl === 0) return z;
      if (z.index >= z.anzahl - 1) return { ...z, beendet: true };
      return neueKarte(z, z.index + 1);
    case "zurueck":
      return neueKarte(z, z.index - 1);
    case "springe":
      return neueKarte(z, a.index);
    case "pause":
      return z.pausiert ? z : { ...z, pausiert: true };
    case "fortsetzen":
      return z.pausiert ? { ...z, pausiert: false } : z;
    case "umschalten":
      return { ...z, pausiert: !z.pausiert };
    case "anzahl":
      return { ...z, anzahl: a.anzahl, index: Math.max(0, Math.min(z.index, a.anzahl - 1)) };
    case "neustart":
      return { ...startZustand(z.anzahl), pausiert: false };
    case "zeit":
      return schritt(z, a.dtMs, a.dauerMs, false);
  }
}

/**
 * Zeit fortschreiben. `angehalten` = Halten, verborgener Tab, Dialog, Laden.
 * Ein einzelner grosser Sprung (z. B. nach dem Aufwachen) überspringt nie
 * mehr als eine Karte.
 */
export function schritt(z: PlayerZustand, dtMs: number, dauerMs: number, angehalten: boolean): PlayerZustand {
  if (angehalten || z.pausiert || z.beendet || z.anzahl === 0 || !(dtMs > 0)) return z;
  const vergangen = z.vergangenMs + Math.min(dtMs, 1000);
  if (vergangen < dauerMs) return { ...z, vergangenMs: vergangen };
  if (z.index >= z.anzahl - 1) return { ...z, vergangenMs: dauerMs, beendet: true };
  return neueKarte(z, z.index + 1);
}

/** Füllstand eines Fortschrittssegments 0–1 */
export function segmentFortschritt(i: number, z: PlayerZustand, dauerMs: number): number {
  if (i < z.index) return 1;
  if (i > z.index) return 0;
  if (z.beendet) return 1;
  return dauerMs > 0 ? Math.max(0, Math.min(1, z.vergangenMs / dauerMs)) : 0;
}

/* ------------------------------------------------------------------ */
/* Gesten                                                              */
/* ------------------------------------------------------------------ */

export type Geste = "weiter" | "zurueck" | "schliessen" | null;

export const GESTEN = {
  /** Mindestweg für einen Wisch */
  wischPx: 50,
  /** Wisch nach unten schliesst */
  schliessenPx: 90,
  /** bis zu dieser Bewegung zählt es als Tippen */
  tippPx: 12,
  /** länger gedrückt = Halten (pausiert, keine Navigation) */
  haltenMs: 280,
} as const;

/**
 * Tippen: linke Hälfte zurück, rechte Hälfte weiter. Wischen nach links =
 * weiter, nach rechts = zurück, nach unten = schliessen. Halten = nichts.
 */
export function klassifiziereGeste(g: { dx: number; dy: number; dauerMs: number; x: number; breite: number }): Geste {
  const ax = Math.abs(g.dx);
  const ay = Math.abs(g.dy);
  if (ax >= GESTEN.wischPx && ax > ay) return g.dx < 0 ? "weiter" : "zurueck";
  if (g.dy >= GESTEN.schliessenPx && ay > ax) return "schliessen";
  if (ax <= GESTEN.tippPx && ay <= GESTEN.tippPx && g.dauerMs < GESTEN.haltenMs) {
    return g.x < g.breite / 2 ? "zurueck" : "weiter";
  }
  return null;
}

/** Tastatur: Pfeile, Leertaste, Esc, M */
export function tastenAktion(taste: string): "weiter" | "zurueck" | "umschalten" | "schliessen" | "ton" | null {
  switch (taste) {
    case "ArrowRight":
    case "PageDown":
      return "weiter";
    case "ArrowLeft":
    case "PageUp":
      return "zurueck";
    case " ":
    case "k":
      return "umschalten";
    case "Escape":
      return "schliessen";
    case "m":
    case "M":
      return "ton";
    default:
      return null;
  }
}
