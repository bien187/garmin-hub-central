/**
 * RS-Trainingssystem (Joël, features.rsTrainingssystem) — übernommen aus
 * bien187/garmin-hub-joel (lib/engine/figur.ts, Stand 2b0cf79), inhaltlich unverändert.
 */
/**
 * Strichfigur für die Übungs-Animationen — reine Daten + Interpolation,
 * damit alle Übungen denselben Stil haben und offline laufen.
 *
 * Koordinaten in einer 200×140-Fläche, Boden bei y = 122, Seitenansicht.
 * „1" = körpernahe Gliedmassen (voll gezeichnet), „2" = ferne (abgeschwächt).
 */

export type Gelenk =
  | "K" // Kopfmitte
  | "N" // Hals
  | "S" // Schulter
  | "H" // Hüfte
  | "KN1"
  | "F1" // Knie / Fuss (Knöchel), nahes Bein
  | "Z1" // Zehen nahes Bein
  | "KN2"
  | "F2"
  | "Z2"
  | "E1"
  | "HA1" // Ellbogen / Hand, naher Arm
  | "E2"
  | "HA2";

export type Punkt = [number, number];
export type Pose = Record<Gelenk, Punkt>;

export interface Pfeil {
  von: Punkt;
  bis: Punkt;
}

export type Requisit =
  | { art: "boden" }
  | { art: "wand"; x: number }
  | { art: "stufe"; von: number; bis: number; hoehe: number }
  | { art: "stuhl"; x: number }
  | { art: "band"; von: Punkt; zu: Gelenk }
  | { art: "handtuch"; von: number; bis: number };

export interface Animation {
  /** Start- und Endpose; die Figur pendelt dazwischen */
  posen: [Pose, Pose];
  /** Dauer einer Richtung in ms */
  dauerMs: number;
  /** Pause an den Endpunkten in ms */
  pauseMs: number;
  /** Richtungspfeile, werden in der Startpose gezeigt */
  pfeile: Pfeil[];
  requisiten: Requisit[];
}

export const BODEN_Y = 122;

/** Aufrechter Stand, Blick nach rechts */
export const STAND: Pose = {
  K: [100, 30],
  N: [100, 38],
  S: [100, 46],
  H: [100, 80],
  KN1: [101, 101],
  F1: [102, 122],
  Z1: [110, 122],
  KN2: [99, 101],
  F2: [98, 122],
  Z2: [106, 122],
  E1: [101, 63],
  HA1: [102, 79],
  E2: [99, 63],
  HA2: [98, 79],
};

/** Pose aus einer Basis mit überschriebenen Gelenken */
export function pose(basis: Pose, patch: Partial<Pose>): Pose {
  return { ...basis, ...patch };
}

/** Alle Punkte einer Pose verschieben */
export function verschiebe(p: Pose, dx: number, dy: number): Pose {
  const out = {} as Pose;
  for (const k of Object.keys(p) as Gelenk[]) {
    out[k] = [p[k][0] + dx, p[k][1] + dy];
  }
  return out;
}

/** Lineare Interpolation zweier Posen, t ∈ [0, 1] */
export function interpoliere(a: Pose, b: Pose, t: number): Pose {
  const out = {} as Pose;
  for (const k of Object.keys(a) as Gelenk[]) {
    out[k] = [a[k][0] + (b[k][0] - a[k][0]) * t, a[k][1] + (b[k][1] - a[k][1]) * t];
  }
  return out;
}

/** Sanfte Beschleunigung/Abbremsung (ease-in-out) */
export function ease(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/**
 * Position im Zyklus Start → (Pause) → Ende → (Pause) → Start.
 * Liefert t ∈ [0, 1] als Anteil zwischen Start (0) und Ende (1).
 */
export function zyklusT(zeitMs: number, dauerMs: number, pauseMs: number): number {
  const periode = 2 * (dauerMs + pauseMs);
  const x = ((zeitMs % periode) + periode) % periode;
  if (x < dauerMs) return ease(x / dauerMs);
  if (x < dauerMs + pauseMs) return 1;
  if (x < 2 * dauerMs + pauseMs) return 1 - ease((x - dauerMs - pauseMs) / dauerMs);
  return 0;
}

/** Liniensegmente der Figur in Zeichenreihenfolge (ferne Gliedmassen zuerst) */
export const SEGMENTE: { punkte: Gelenk[]; fern: boolean }[] = [
  { punkte: ["S", "E2", "HA2"], fern: true },
  { punkte: ["H", "KN2", "F2", "Z2"], fern: true },
  { punkte: ["N", "S", "H"], fern: false },
  { punkte: ["H", "KN1", "F1", "Z1"], fern: false },
  { punkte: ["S", "E1", "HA1"], fern: false },
];

export const KOPF_RADIUS = 7;

/** SVG-Punktliste eines Segments in einer Pose */
export function segmentPunkte(p: Pose, punkte: Gelenk[]): string {
  return punkte.map((g) => `${p[g][0].toFixed(1)},${p[g][1].toFixed(1)}`).join(" ");
}
