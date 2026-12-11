/**
 * Skitag-Analyse — rein, deterministisch, client-sicher.
 *
 * Für Skitage sind Laufmetriken (Pace min/km, GAP, km-Splits, Effizienz)
 * sinnlos. Hier entstehen skispezifische Kennzahlen allein aus den
 * Zeitreihen der Aktivität (Höhe, Distanz, Puls) — bewusst ohne Garmins
 * eigene Ski-Felder, deren Namen nicht an echten Antworten geprüft sind:
 *
 *  - Abfahrten und Liftfahrten (bzw. Aufstiege bei Skitouren) über die
 *    Wendepunkte des geglätteten Höhenprofils (Mindesthub MIN_HUB_M) —
 *    Höhenrauschen erzeugt so keine Schein-Abfahrten.
 *  - Stehzeit am Anfang/Ende einer Abfahrt (Warten am Lift, Einstieg) wird
 *    abgeschnitten; die Ø-Geschwindigkeit rechnet nur mit Bewegungszeit.
 *  - Höchstgeschwindigkeit über ein Fenster von ≥ 5 s; unplausible
 *    GPS-Sprünge (> MAX_PLAUSIBEL_KMH) werden verworfen.
 *  - Zeit auf der Piste, im Lift und Pausen; höchster/tiefster Punkt.
 * Fehlen Zeitreihen, gibt es keine Analyse (null) — nie geschätzte Werte.
 */

export interface SkiStreams {
  zeitS: number[] | null;
  ele: (number | null)[] | null;
  distanzM: (number | null)[] | null;
  hr: (number | null)[] | null;
}

export interface SkiAbfahrt {
  nr: number;
  /** Sekunden seit Aktivitätsbeginn */
  startS: number;
  dauerS: number;
  /** Höhenmeter abwärts */
  hm: number;
  startHoehe: number;
  endHoehe: number;
  /** null ohne Distanz-Zeitreihe */
  laengeM: number | null;
  kmhSchnitt: number | null;
  kmhMax: number | null;
  hfMax: number | null;
}

export interface SkiAnalyse {
  abfahrten: SkiAbfahrt[];
  /** Σ Höhenmeter der Abfahrten */
  hmAbfahrt: number;
  /** Σ Länge der Abfahrten in km; null ohne Distanz */
  pistenKm: number | null;
  kmhMax: number | null;
  /** Ø über alle Abfahrten (nur Bewegungszeit) */
  kmhSchnitt: number | null;
  zeitPisteS: number;
  zeitLiftS: number;
  zeitPauseS: number;
  /** Liftfahrten bzw. Aufstiege */
  aufstiege: number;
  hmAufstieg: number;
  hoechsterPunkt: number;
  tiefsterPunkt: number;
  /** Nummer der Abfahrt mit den meisten Höhenmetern bzw. dem höchsten Ø */
  laengsteNr: number | null;
  schnellsteNr: number | null;
  /** Skitour: Aufstiege aus eigener Kraft statt Lift */
  aufstiegArt: "lift" | "aufstieg";
}

/** Mindesthub zwischen zwei Wendepunkten (m): darunter Rauschen oder Mulde */
export const MIN_HUB_M = 20;
/** Mindestdauer einer Abfahrt (s) */
export const MIN_ABFAHRT_S = 20;
/** Darunter gilt man als stehend (m/s ≈ 5 km/h) */
export const STEH_MS = 1.4;
/** Glättung der Höhe: ± so viele Sekunden */
export const GLAETTUNG_S = 15;
/** Fenster für die Höchstgeschwindigkeit (s) */
export const MAX_FENSTER_S = 5;
/** Darüber sind GPS-Sprünge, keine Fahrt */
export const MAX_PLAUSIBEL_KMH = 130;
/** Darunter steigt man nicht (m/s ≈ 180 Hm/h): Ränder eines Lifts/Aufstiegs (Anstehen, Pause) abschneiden */
export const STEIG_MIN_MS = 0.05;

/** Ist das ein Ski-/Snowboardtag (Piste oder Skitour)? Langlauf ausgenommen. */
export function istSkiTyp(typ: string | null | undefined): boolean {
  const t = (typ ?? "").toLowerCase();
  if (t.includes("cross_country") || t.includes("skate_ski")) return false;
  return (
    t.includes("resort_ski") ||
    t.includes("resort_snowboard") ||
    t.includes("backcountry_ski") ||
    t.includes("backcountry_snowboard") ||
    t.includes("downhill_ski") ||
    t === "skiing" ||
    t === "snowboarding"
  );
}

interface Punkt {
  t: number;
  e: number;
  d: number | null;
  hr: number | null;
}

function glaette(p: Punkt[]): number[] {
  const out: number[] = new Array(p.length);
  let lo = 0;
  let hi = 0;
  let summe = 0;
  for (let i = 0; i < p.length; i++) {
    while (hi < p.length && p[hi].t <= p[i].t + GLAETTUNG_S) summe += p[hi++].e;
    while (p[lo].t < p[i].t - GLAETTUNG_S) summe -= p[lo++].e;
    out[i] = summe / (hi - lo);
  }
  return out;
}

/** Wendepunkte (Indizes) mit Mindesthub — Anfang und Ende eingeschlossen */
function wendepunkte(e: number[]): number[] {
  const punkte = [0];
  let modus: 0 | 1 | -1 = 0; // 1 = steigt, -1 = fällt
  let ext = 0;
  for (let i = 1; i < e.length; i++) {
    if (modus === 0) {
      if (e[i] - e[0] >= MIN_HUB_M) [modus, ext] = [1, i];
      else if (e[0] - e[i] >= MIN_HUB_M) [modus, ext] = [-1, i];
    } else if (modus === 1) {
      if (e[i] >= e[ext]) ext = i;
      else if (e[ext] - e[i] >= MIN_HUB_M) {
        punkte.push(ext);
        [modus, ext] = [-1, i];
      }
    } else {
      if (e[i] <= e[ext]) ext = i;
      else if (e[i] - e[ext] >= MIN_HUB_M) {
        punkte.push(ext);
        [modus, ext] = [1, i];
      }
    }
  }
  if (modus !== 0 && ext !== punkte[punkte.length - 1]) punkte.push(ext);
  return punkte;
}

/** Geschwindigkeit (m/s) zwischen i und dem ersten Punkt ≥ fensterS später; null ohne Distanz */
function tempo(p: Punkt[], i: number, fensterS: number): number | null {
  let j = i + 1;
  while (j < p.length - 1 && p[j].t - p[i].t < fensterS) j++;
  if (j >= p.length) return null;
  const dt = p[j].t - p[i].t;
  const di = p[i].d;
  const dj = p[j].d;
  if (dt <= 0 || di == null || dj == null) return null;
  return Math.max(0, dj - di) / dt;
}

const kmh = (ms: number) => Math.round(ms * 3.6 * 10) / 10;

/** Höchste bzw. tiefste Rohhöhe rund um einen Wendepunkt — die Glättung stumpft Spitzen ab */
function rohExtrem(p: Punkt[], i: number, art: "max" | "min"): number {
  let wert = p[i].e;
  for (let j = i; j >= 0 && p[i].t - p[j].t <= GLAETTUNG_S; j--) wert = art === "max" ? Math.max(wert, p[j].e) : Math.min(wert, p[j].e);
  for (let j = i; j < p.length && p[j].t - p[i].t <= GLAETTUNG_S; j++) wert = art === "max" ? Math.max(wert, p[j].e) : Math.min(wert, p[j].e);
  return wert;
}

export function analysiereSkitag(streams: SkiStreams | null, opts: { typ: string }): SkiAnalyse | null {
  const zeit = streams?.zeitS;
  const ele = streams?.ele;
  if (!zeit || !ele) return null;
  const p: Punkt[] = [];
  for (let i = 0; i < zeit.length; i++) {
    const t = zeit[i];
    const e = ele[i];
    if (t == null || e == null || !Number.isFinite(t) || !Number.isFinite(e)) continue;
    if (p.length && t <= p[p.length - 1].t) continue;
    p.push({ t, e, d: streams?.distanzM?.[i] ?? null, hr: streams?.hr?.[i] ?? null });
  }
  if (p.length < 10) return null;

  const e = glaette(p);
  const w = wendepunkte(e);
  const hatDistanz = p.filter((x) => x.d != null).length >= p.length * 0.8;
  const t0 = p[0].t;

  const abfahrten: SkiAbfahrt[] = [];
  let zeitLiftS = 0;
  let aufstiege = 0;
  let hmAufstieg = 0;
  // Summen für das Gesamt-Ø: Länge und reine Bewegungszeit aller Abfahrten
  let laengeSumme = 0;
  let bewegungSumme = 0;

  for (let k = 0; k + 1 < w.length; k++) {
    let a = w[k];
    let b = w[k + 1];
    if (e[b] > e[a]) {
      // Aufwärts: Lift bzw. Aufstieg — nur die Zeit, in der es aufwärts geht
      const steigt = (i: number) => (e[i + 1] - e[i]) / (p[i + 1].t - p[i].t);
      while (a < b - 1 && steigt(a) < STEIG_MIN_MS) a++;
      while (b > a + 1 && steigt(b - 1) < STEIG_MIN_MS) b--;
      const hub = rohExtrem(p, b, "max") - rohExtrem(p, a, "min");
      if (hub >= MIN_HUB_M) {
        aufstiege++;
        hmAufstieg += hub;
        zeitLiftS += p[b].t - p[a].t;
      }
      continue;
    }
    // Abwärts: Stehzeit am Anfang/Ende abschneiden (Höhe bleibt dabei ~gleich)
    if (hatDistanz) {
      while (a < b - 1 && (tempo(p, a, 0) ?? 0) < STEH_MS && e[a] - e[a + 1] < 3) a++;
      while (b > a + 1 && (tempo(p, b - 1, 0) ?? 0) < STEH_MS && e[b - 1] - e[b] < 3) b--;
    }
    const dauerS = p[b].t - p[a].t;
    const hm = rohExtrem(p, a, "max") - rohExtrem(p, b, "min");
    if (hm < MIN_HUB_M || dauerS < MIN_ABFAHRT_S) continue;

    let laengeM: number | null = null;
    let kmhSchnitt: number | null = null;
    let kmhMax: number | null = null;
    if (hatDistanz && p[a].d != null && p[b].d != null) {
      laengeM = Math.max(0, p[b].d! - p[a].d!);
      // Bewegungszeit: nur Intervalle, in denen man fährt (Halt mitten in der Abfahrt zählt nicht)
      let bewegungS = 0;
      for (let i = a; i < b; i++) {
        const v = tempo(p, i, 0);
        if (v != null && v >= STEH_MS) bewegungS += p[i + 1].t - p[i].t;
        const vMax = tempo(p, i, MAX_FENSTER_S);
        if (vMax != null && vMax * 3.6 <= MAX_PLAUSIBEL_KMH) kmhMax = Math.max(kmhMax ?? 0, kmh(vMax));
      }
      kmhSchnitt = bewegungS > 0 ? kmh(laengeM / bewegungS) : null;
      if (bewegungS > 0) {
        laengeSumme += laengeM;
        bewegungSumme += bewegungS;
      }
    }
    let hfMax: number | null = null;
    for (let i = a; i <= b; i++) if (p[i].hr != null) hfMax = Math.max(hfMax ?? 0, p[i].hr!);

    abfahrten.push({
      nr: abfahrten.length + 1,
      startS: Math.round(p[a].t - t0),
      dauerS: Math.round(dauerS),
      hm: Math.round(hm),
      startHoehe: Math.round(rohExtrem(p, a, "max")),
      endHoehe: Math.round(rohExtrem(p, b, "min")),
      laengeM: laengeM != null ? Math.round(laengeM) : null,
      kmhSchnitt,
      kmhMax,
      hfMax,
    });
  }

  const zeitPisteS = abfahrten.reduce((s, x) => s + x.dauerS, 0);
  const gesamtS = p[p.length - 1].t - t0;
  const mitLaenge = abfahrten.filter((x) => x.laengeM != null);
  const summeLaenge = mitLaenge.reduce((s, x) => s + (x.laengeM ?? 0), 0);
  const beste = (f: (x: SkiAbfahrt) => number | null) =>
    abfahrten.reduce<SkiAbfahrt | null>((m, x) => ((f(x) ?? -1) > (m ? (f(m) ?? -1) : -1) ? x : m), null)?.nr ?? null;
  const kmhMaxe = abfahrten.map((x) => x.kmhMax).filter((v): v is number => v != null);

  return {
    abfahrten,
    hmAbfahrt: abfahrten.reduce((s, x) => s + x.hm, 0),
    pistenKm: hatDistanz && mitLaenge.length ? Math.round(summeLaenge / 100) / 10 : null,
    kmhMax: kmhMaxe.length ? Math.max(...kmhMaxe) : null,
    kmhSchnitt: bewegungSumme > 0 ? kmh(laengeSumme / bewegungSumme) : null,
    zeitPisteS,
    zeitLiftS: Math.round(zeitLiftS),
    zeitPauseS: Math.max(0, Math.round(gesamtS - zeitPisteS - zeitLiftS)),
    aufstiege,
    hmAufstieg: Math.round(hmAufstieg),
    // Rohhöhe: die Glättung würde Gipfel und Talstation abstumpfen
    hoechsterPunkt: Math.round(Math.max(...p.map((x) => x.e))),
    tiefsterPunkt: Math.round(Math.min(...p.map((x) => x.e))),
    laengsteNr: beste((x) => x.hm),
    schnellsteNr: beste((x) => x.kmhSchnitt),
    aufstiegArt: opts.typ.toLowerCase().includes("backcountry") ? "aufstieg" : "lift",
  };
}
