/**
 * Garmin Wrapped — Kapitel „Deine Rekorde". Rein.
 *
 * Nur valide, vergleichbare Werte:
 *  - Distanz- und Tempo-Rekorde nur aus passenden Sportarten im Freien
 *    (kein Laufband, kein Rollentrainer, keine virtuelle Fahrt) und nur mit
 *    echtem Distanzwert. Krafttraining erscheint nie in Distanz-Rekorden.
 *  - Laufbestzeiten (1 km, 5 km, 10 km, Halbmarathon) sind das schnellste
 *    zusammenhängende Teilstück aus der Zeitreihe (`bestEffort`, wie das
 *    Laufmodell) — ohne Läufe mit Zusatzlast und ohne GPS-Artefakte
 *    (schneller als 2:30/km).
 *  - Ø-Tempo auf dem Velo erst ab 30 km und höchstens 60 km/h.
 *  - „Neuer Bestwert" nur, wenn es vor diesem Jahr Daten derselben Art gibt.
 */
import {
  BESTZEIT_DISTANZEN,
  type BestzeitDistanz,
  type BestzeitenJeLauf,
  type Rekord,
  type RekordEinheit,
  type RekordId,
  type RekordKategorie,
  type WrappedAktivitaet,
} from "./typen";

/** Schneller als 2:30/km gilt als GPS-Artefakt (gleiche Grenze wie fuenfKmPrognose) */
export const MIN_PACE_S_KM = 150;
const MAX_VELO_KMH = 60;
const MIN_SCHNITT_FAHRT_M = 30_000;

const istLaufSport = (a: WrappedAktivitaet) => a.sport === "lauf" || a.sport === "trail";
const draussen = (a: WrappedAktivitaet) => !a.indoor;

export const BESTZEIT_LABEL: Record<BestzeitDistanz, { id: RekordId; label: string }> = {
  1000: { id: "schnellster1km", label: "Schnellster Kilometer" },
  5000: { id: "schnellste5km", label: "Schnellste 5 km" },
  10000: { id: "schnellste10km", label: "Schnellste 10 km" },
  21097: { id: "schnellsterHalbmarathon", label: "Schnellster Halbmarathon" },
};

/** Ist eine Bestzeit über `distanzM` plausibel (nicht schneller als 2:30/km)? */
export function bestzeitPlausibel(distanzM: number, zeitS: number): boolean {
  return Number.isFinite(zeitS) && zeitS > 0 && zeitS / (distanzM / 1000) >= MIN_PACE_S_KM;
}

/** Läufe, die für Tempo-Bestzeiten zählen */
export function istBestzeitLauf(a: WrappedAktivitaet): boolean {
  return istLaufSport(a) && draussen(a) && !a.zusatzlast && a.distanzM != null && a.distanzM >= 1000;
}

interface Kandidat {
  wert: number;
  a: WrappedAktivitaet | null;
  datum: string | null;
}

function bester(liste: readonly WrappedAktivitaet[], wert: (a: WrappedAktivitaet) => number | null, kleinerBesser = false): Kandidat | null {
  let b: Kandidat | null = null;
  for (const a of liste) {
    const w = wert(a);
    if (w == null || !Number.isFinite(w)) continue;
    if (!b || (kleinerBesser ? w < b.wert : w > b.wert)) b = { wert: w, a, datum: a.datum };
  }
  return b;
}

interface Regel {
  id: RekordId;
  kategorie: RekordKategorie;
  label: string;
  einheit: RekordEinheit;
  kleinerBesser?: boolean;
  quelle?: Rekord["quelle"];
  /** bester Wert in einer Liste (gleiches Vorgehen für Jahr und Vorjahre) */
  finde: (liste: readonly WrappedAktivitaet[]) => Kandidat | null;
  /** Vergleich mit Vorjahren sinnvoll? (Zähler wie Anzahl Krafteinheiten: nein) */
  vergleichbar?: boolean;
}

function regeln(bestzeiten: BestzeitenJeLauf): Regel[] {
  const lauf = (l: readonly WrappedAktivitaet[]) => l.filter((a) => istLaufSport(a) && draussen(a));
  const velo = (l: readonly WrappedAktivitaet[]) => l.filter((a) => a.sport === "velo" && draussen(a));
  const out: Regel[] = [
    {
      id: "laengsterLauf",
      kategorie: "lauf",
      label: "Längster Lauf",
      einheit: "m",
      finde: (l) => bester(lauf(l), (a) => (a.distanzM != null && a.distanzM >= 1000 ? a.distanzM : null)),
    },
  ];
  for (const d of BESTZEIT_DISTANZEN) {
    out.push({
      id: BESTZEIT_LABEL[d].id,
      kategorie: "lauf",
      label: BESTZEIT_LABEL[d].label,
      einheit: "s",
      kleinerBesser: true,
      quelle: "aufzeichnung",
      finde: (l) =>
        bester(
          l.filter((a) => istBestzeitLauf(a) && (a.distanzM ?? 0) >= d),
          (a) => {
            const z = bestzeiten[a.id]?.[d];
            return z != null && bestzeitPlausibel(d, z) ? z : null;
          },
          true
        ),
    });
  }
  out.push(
    {
      id: "laengsteFahrt",
      kategorie: "rad",
      label: "Längste Ausfahrt",
      einheit: "m",
      finde: (l) => bester(velo(l), (a) => (a.distanzM != null && a.distanzM >= 1000 ? a.distanzM : null)),
    },
    {
      id: "meisteHmFahrt",
      kategorie: "rad",
      label: "Meiste Höhenmeter auf dem Velo",
      einheit: "hm",
      finde: (l) => bester(velo(l), (a) => (a.hmAuf != null && a.hmAuf > 0 ? a.hmAuf : null)),
    },
    {
      id: "schnellsterSchnittFahrt",
      kategorie: "rad",
      label: "Schnellster Schnitt (ab 30 km)",
      einheit: "kmh",
      finde: (l) =>
        bester(velo(l), (a) => {
          if (a.distanzM == null || a.distanzM < MIN_SCHNITT_FAHRT_M) return null;
          const kmh = (a.distanzM / a.dauerS) * 3.6;
          return kmh <= MAX_VELO_KMH ? Math.round(kmh * 10) / 10 : null;
        }),
    },
    {
      id: "laengsteWanderung",
      kategorie: "wandern",
      label: "Längste Wanderung",
      einheit: "m",
      finde: (l) => bester(l.filter((a) => a.sport === "wandern" && draussen(a)), (a) => (a.distanzM != null && a.distanzM >= 1000 ? a.distanzM : null)),
    },
    {
      id: "meisteHmAktivitaet",
      kategorie: "allgemein",
      label: "Meiste Höhenmeter an einem Stück",
      einheit: "hm",
      finde: (l) => bester(l.filter(draussen), (a) => (a.hmAuf != null && a.hmAuf > 0 ? a.hmAuf : null)),
    },
    {
      id: "laengsteAktivitaet",
      kategorie: "allgemein",
      label: "Längste Einheit",
      einheit: "s",
      finde: (l) => bester(l, (a) => a.dauerS),
    },
    {
      id: "krafteinheiten",
      kategorie: "kraft",
      label: "Krafttrainings",
      einheit: "anzahl",
      vergleichbar: false,
      finde: (l) => {
        const n = l.filter((a) => a.sport === "kraft").length;
        return n > 0 ? { wert: n, a: null, datum: null } : null;
      },
    },
    {
      id: "kraftMonat",
      kategorie: "kraft",
      label: "Meiste Krafttrainings in einem Monat",
      einheit: "anzahl",
      finde: (l) => {
        const proMonat = new Map<string, number>();
        for (const a of l) if (a.sport === "kraft") proMonat.set(a.datum.slice(0, 7), (proMonat.get(a.datum.slice(0, 7)) ?? 0) + 1);
        let b: Kandidat | null = null;
        for (const [monat, n] of [...proMonat.entries()].sort(([x], [y]) => (x < y ? -1 : 1))) {
          if (n >= 2 && (!b || n > b.wert)) b = { wert: n, a: null, datum: `${monat}-01` };
        }
        return b;
      },
    }
  );
  return out;
}

/**
 * Rekorde des Jahres. `vorher` = bereinigte Aktivitäten vor dem 1. Januar
 * (für „neuer Bestwert"); `bestzeiten` = Bestzeiten je Lauf aus den Zeitreihen.
 */
export function berechneRekorde(
  jahr: readonly WrappedAktivitaet[],
  vorher: readonly WrappedAktivitaet[],
  bestzeiten: BestzeitenJeLauf
): Rekord[] {
  const out: Rekord[] = [];
  for (const r of regeln(bestzeiten)) {
    const k = r.finde(jahr);
    if (!k) continue;
    const kleinerBesser = r.kleinerBesser ?? false;
    let neuerBestwert: boolean | null = null;
    if (r.vergleichbar !== false) {
      const alt = r.finde(vorher);
      if (alt) neuerBestwert = kleinerBesser ? k.wert < alt.wert : k.wert > alt.wert;
    }
    out.push({
      id: r.id,
      kategorie: r.kategorie,
      label: r.label,
      wert: r.einheit === "m" || r.einheit === "hm" ? Math.round(k.wert) : k.wert,
      einheit: r.einheit,
      kleinerBesser,
      datum: k.datum,
      aktivitaetId: k.a?.id ?? null,
      neuerBestwert,
      quelle: r.quelle ?? "zusammenfassung",
    });
  }
  // Keine doppelten Rekorde: „Meiste Höhenmeter an einem Stück" entfällt,
  // wenn es dieselbe Fahrt wie der Velo-Höhenrekord ist
  const veloHm = out.find((r) => r.id === "meisteHmFahrt");
  return out.filter((r) => !(r.id === "meisteHmAktivitaet" && veloHm && r.aktivitaetId === veloHm.aktivitaetId));
}
