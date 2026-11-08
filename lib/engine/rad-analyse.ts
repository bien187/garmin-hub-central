/**
 * Rad-Analyse einer Aktivität — reine Funktion, client-sicher.
 *
 * Für Radfahrten sind Laufmetriken (Pace min/km, GAP, km-Splits) wenig
 * aussagekräftig. Hier entstehen radspezifische Kennzahlen:
 *  - Geschwindigkeit Ø gesamt / Ø in Bewegung / Max (10-s-geglättet)
 *  - Bewegungszeit und Pausen, Höhenmeter pro km
 *  - Anstiege (≥ 500 m, ≥ 30 Hm, Ø ≥ 3 %) mit Steigung, Dauer, VAM, km/h
 *  - Abschnitte à 5 km (km/h, Hm, Ø Puls)
 *  - Leistung, Kadenz, TSS/IF aus der Garmin-Zusammenfassung, nur wenn
 *    vorhanden. Diese Feldnamen sind ohne Fixture unbestätigt und werden
 *    defensiv gelesen (Zahl im plausiblen Bereich, sonst null).
 */

export interface RadStreams {
  zeitS: number[] | null;
  distanzM: (number | null)[] | null;
  ele: (number | null)[] | null;
  hr: (number | null)[] | null;
}

export interface RadAnstieg {
  startKm: number;
  laengeKm: number;
  hm: number;
  steigungProzent: number;
  dauerS: number;
  /** Höhenmeter pro Stunde */
  vam: number;
  kmh: number;
}

export interface RadAbschnitt {
  /** Ende des Abschnitts in km */
  bisKm: number;
  laengeKm: number;
  zeitS: number;
  kmh: number;
  hmAuf: number;
  avgHr: number | null;
}

export interface RadAnalyse {
  kmhGesamt: number | null;
  kmhBewegung: number | null;
  kmhMax: number | null;
  bewegungszeitS: number | null;
  pausenS: number | null;
  hmProKm: number | null;
  anstiege: RadAnstieg[];
  abschnitte: RadAbschnitt[];
  leistung: { avgW: number | null; normW: number | null; maxW: number | null } | null;
  kadenz: { avgRpm: number | null; maxRpm: number | null } | null;
  tss: number | null;
  intensityFactor: number | null;
}

/** Ist das eine Radfahrt (Strasse, Gravel, MTB, Indoor)? */
export function istRadTyp(typ: string | null | undefined): boolean {
  const t = (typ ?? "").toLowerCase();
  return t.includes("cycling") || t.includes("biking") || t.includes("virtual_ride");
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Zahl aus der Rohantwort, nur wenn plausibel */
function zahl(raw: unknown, key: string, min: number, max: number): number | null {
  if (!raw || typeof raw !== "object") return null;
  const v = (raw as Record<string, unknown>)[key];
  return typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : null;
}

/** Punkte mit gültiger Zeit und Distanz */
function punkte(s: RadStreams): { t: number; d: number; e: number | null; hr: number | null }[] {
  const out: { t: number; d: number; e: number | null; hr: number | null }[] = [];
  const n = Math.min(s.zeitS?.length ?? 0, s.distanzM?.length ?? 0);
  for (let i = 0; i < n; i++) {
    const t = s.zeitS![i];
    const d = s.distanzM![i];
    if (typeof t !== "number" || typeof d !== "number") continue;
    if (out.length && (t <= out[out.length - 1].t || d < out[out.length - 1].d)) continue;
    out.push({ t, d, e: s.ele?.[i] ?? null, hr: s.hr?.[i] ?? null });
  }
  return out;
}

export function analysiereRadfahrt(
  streams: RadStreams | null,
  summary: { dauerS: number; distanzM: number | null; hmAuf: number | null; raw?: unknown }
): RadAnalyse {
  const distanz = summary.distanzM ?? null;
  const kmhGesamt = distanz && summary.dauerS > 0 ? r1((distanz / summary.dauerS) * 3.6) : null;
  const hmProKm = distanz && distanz > 500 && summary.hmAuf != null ? r1(summary.hmAuf / (distanz / 1000)) : null;
  const raw = summary.raw;

  const p = streams ? punkte(streams) : [];

  /* ---- Bewegungszeit: Intervalle ≥ 3 km/h, Lücken > 30 s zählen nicht ---- */
  let bewegungszeitS: number | null = null;
  let bewegungDist = 0;
  if (p.length > 10) {
    let bz = 0;
    for (let i = 1; i < p.length; i++) {
      const dt = p[i].t - p[i - 1].t;
      const dd = p[i].d - p[i - 1].d;
      if (dt > 0 && dt <= 30 && (dd / dt) * 3.6 >= 3) {
        bz += dt;
        bewegungDist += dd;
      }
    }
    bewegungszeitS = Math.round(bz);
  }
  const kmhBewegung = bewegungszeitS && bewegungszeitS > 60 ? r1((bewegungDist / bewegungszeitS) * 3.6) : null;
  const pausenS = bewegungszeitS != null ? Math.max(0, Math.round(summary.dauerS - bewegungszeitS)) : null;

  /* ---- Max-Geschwindigkeit: Median über 5 Punkte (entfernt einzelne
         GPS-Sprünge), danach Mittel über ≥ 10 s ---- */
  let kmhMax: number | null = null;
  if (p.length > 10) {
    const v: number[] = [];
    for (let i = 1; i < p.length; i++) {
      const dt = p[i].t - p[i - 1].t;
      v.push(dt > 0 && dt <= 30 ? (p[i].d - p[i - 1].d) / dt : 0);
    }
    const med = v.map((_, i) => {
      const f = v.slice(Math.max(0, i - 2), i + 3).sort((x, y) => x - y);
      return f[Math.floor(f.length / 2)];
    });
    // gleitendes Mittel über mind. 10 s (Zeitgewichte aus den Abständen)
    let best = 0;
    let summe = 0;
    let zeit = 0;
    let j = 0;
    for (let i = 0; i < med.length; i++) {
      const dt = p[i + 1].t - p[i].t;
      summe += med[i] * dt;
      zeit += dt;
      while (j < i && zeit - (p[j + 1].t - p[j].t) >= 10) {
        const dtj = p[j + 1].t - p[j].t;
        summe -= med[j] * dtj;
        zeit -= dtj;
        j++;
      }
      if (zeit >= 10 && zeit <= 40) best = Math.max(best, (summe / zeit) * 3.6);
    }
    if (best > 0 && best < 110) kmhMax = r1(best);
  }
  if (kmhMax == null) {
    const ms = zahl(raw, "maxSpeed", 0.5, 30);
    if (ms != null) kmhMax = r1(ms * 3.6);
  }

  /* ---- Abschnitte à 5 km (Rest ≥ 1 km als letzter Abschnitt) ---- */
  const abschnitte: RadAbschnitt[] = [];
  if (p.length > 10) {
    let start = 0;
    let grenze = 5000;
    let hm = 0;
    const abschluss = (i: number) => {
      const zeit = p[i].t - p[start].t;
      const laenge = p[i].d - p[start].d;
      if (zeit <= 0 || laenge <= 0) return;
      const hrs = p.slice(start, i + 1).map((x) => x.hr).filter((x): x is number => typeof x === "number" && x > 30);
      abschnitte.push({
        bisKm: r1(p[i].d / 1000),
        laengeKm: r1(laenge / 1000),
        zeitS: Math.round(zeit),
        kmh: r1((laenge / zeit) * 3.6),
        hmAuf: Math.round(hm),
        avgHr: hrs.length ? Math.round(hrs.reduce((s, x) => s + x, 0) / hrs.length) : null,
      });
    };
    for (let i = 1; i < p.length; i++) {
      const e0 = p[i - 1].e;
      const e1 = p[i].e;
      if (e0 != null && e1 != null && e1 > e0) hm += e1 - e0;
      if (p[i].d >= grenze) {
        abschluss(i);
        start = i;
        hm = 0;
        grenze += 5000;
      }
    }
    const letzter = p.length - 1;
    if (p[letzter].d - p[start].d >= 1000) abschluss(letzter);
  }

  /* ---- Anstiege aus dem auf 50 m geglätteten Höhenprofil ---- */
  const anstiege: RadAnstieg[] = [];
  const mitHoehe = p.filter((x) => x.e != null) as { t: number; d: number; e: number; hr: number | null }[];
  if (mitHoehe.length > 20) {
    // Resampling alle 50 m, Höhe als Mittel über ±100 m (Rauschen dämpfen)
    const roh: { t: number; d: number; e: number }[] = [];
    let k = 0;
    for (let d = mitHoehe[0].d; d <= mitHoehe[mitHoehe.length - 1].d; d += 50) {
      // erster Punkt, der diese Distanz erreicht (Pausen zählen nicht zur Steigzeit)
      while (k < mitHoehe.length - 1 && mitHoehe[k].d < d) k++;
      roh.push({ t: mitHoehe[k].t, d, e: mitHoehe[k].e });
    }
    const glatt = roh.map((x, i) => {
      const fenster = roh.slice(Math.max(0, i - 2), i + 3);
      return { ...x, e: fenster.reduce((s, y) => s + y.e, 0) / fenster.length };
    });
    let s = 0;
    let m = 0;
    const schliesse = () => {
      // Gefunden wird im geglätteten Profil; Anfang/Ende auf das ungeglättete
      // Profil zurücksetzen (Glättung verschmiert die Ränder um ~100 m)
      let a0 = s;
      let b0 = m;
      while (a0 < b0 && roh[a0 + 1].e <= roh[a0].e + 0.2) a0++;
      while (b0 > a0 && roh[b0 - 1].e >= roh[b0].e - 0.2) b0--;
      const hm = roh[b0].e - roh[a0].e;
      const laenge = roh[b0].d - roh[a0].d;
      const dauer = roh[b0].t - roh[a0].t;
      if (hm >= 30 && laenge >= 500 && dauer > 0 && (hm / laenge) * 100 >= 3) {
        anstiege.push({
          startKm: r1(roh[a0].d / 1000),
          laengeKm: r1(laenge / 1000),
          hm: Math.round(hm),
          steigungProzent: r1((hm / laenge) * 100),
          dauerS: Math.round(dauer),
          vam: Math.round((hm / dauer) * 3600),
          kmh: r1((laenge / dauer) * 3.6),
        });
      }
    };
    for (let i = 1; i < glatt.length; i++) {
      if (glatt[i].e > glatt[m].e) m = i;
      if (glatt[m].e - glatt[i].e > 10) {
        // mehr als 10 m Abfall vom Hochpunkt: Anstieg beendet
        schliesse();
        s = i;
        m = i;
      } else if (m === s || glatt[i].e < glatt[s].e) {
        // noch kein Anstieg begonnen (flach/bergab): Start wandert mit
        if (glatt[i].e <= glatt[s].e + 0.5) {
          s = i;
          m = i;
        }
      }
    }
    schliesse();
  }

  /* ---- Garmin-Zusammenfassung (Leistungsmesser, Kadenzsensor) ---- */
  const avgW = zahl(raw, "avgPower", 1, 2500);
  const normW = zahl(raw, "normPower", 1, 2500);
  const maxW = zahl(raw, "maxPower", 1, 3000);
  const avgRpm = zahl(raw, "averageBikingCadenceInRevPerMinute", 10, 200);
  const maxRpm = zahl(raw, "maxBikingCadenceInRevPerMinute", 10, 250);

  return {
    kmhGesamt,
    kmhBewegung,
    kmhMax,
    bewegungszeitS,
    pausenS,
    hmProKm,
    anstiege,
    abschnitte,
    leistung: avgW != null || normW != null || maxW != null ? { avgW, normW, maxW } : null,
    kadenz: avgRpm != null || maxRpm != null ? { avgRpm, maxRpm } : null,
    tss: zahl(raw, "trainingStressScore", 1, 1000),
    intensityFactor: zahl(raw, "intensityFactor", 0.2, 2),
  };
}
