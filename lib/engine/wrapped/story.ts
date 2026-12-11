/**
 * Garmin Wrapped — Aufbau der Story aus den berechneten Daten. Rein.
 *
 * Jede Karte erscheint nur, wenn ihre Daten vorhanden und belastbar sind;
 * fehlende Werte werden ausgelassen, nie als 0 gezeigt. Reihenfolge:
 * Intro → Jahr in Zahlen → Sportarten → Rekorde → Konstanz → Entwicklung →
 * Gesundheit (privat) → Lifetime → Persona → Vergleich → Schluss.
 *
 * Anzeigedauer nach Inhalt (einfache Zahl ≈ 4.5 s, Sportmix ≈ 7 s, Rekorde
 * 8–9.5 s, Vergleich 9–10 s, Schluss lang genug zum Lesen). Die Musik folgt
 * einem Spannungsbogen: intro → zahlen → hoehepunkt (Rekorde, Persona) →
 * vergleich → finale.
 */
import { datumText, MONATE, wertMitEinheit, zahl, type WertFormat } from "./format";
import { haeufigsteSportart } from "./kennzahlen";
import type { Rangliste, VergleichScore } from "./vergleich";
import {
  SPORT_NAME,
  type Konstanz,
  type Lifetime,
  type MonatsPunkt,
  type MonatsWert,
  type Persona,
  type Rekord,
  type WochentagWert,
  type WrappedDaten,
  type WrappedGesundheit,
  type WrappedSport,
} from "./typen";

export type KapitelId =
  | "intro"
  | "zahlen"
  | "sport"
  | "rekorde"
  | "konstanz"
  | "entwicklung"
  | "gesundheit"
  | "lifetime"
  | "persona"
  | "vergleich"
  | "schluss";
export type MusikAbschnitt = "intro" | "zahlen" | "hoehepunkt" | "vergleich" | "finale";
export type Effekt = "whoosh" | "rekord" | "bestaetigung" | "finale";

export const KAPITEL_NAME: Record<KapitelId, string> = {
  intro: "Garmin Wrapped",
  zahlen: "Dein Jahr in Zahlen",
  sport: "Deine Sportarten",
  rekorde: "Deine Rekorde",
  konstanz: "Deine Konstanz",
  entwicklung: "Deine Entwicklung",
  gesundheit: "Gesundheit & Erholung",
  lifetime: "Lifetime",
  persona: "Deine Garmin-Persona",
  vergleich: "Gemeinsam",
  schluss: "Dein Jahr",
};

/** Ausschnitt einer Karte zum Teilen (nie aus privaten Karten) */
export interface TeilHighlight {
  titel: string;
  wert: string;
  zusatz: string | null;
}

export interface PartnerStatus {
  name: string | null;
  status: "ok" | "nicht_freigegeben" | "nicht_erreichbar" | "keine_daten" | "ungueltig";
}

export interface VergleichStand {
  /** Partnerinstanzen sind konfiguriert (sonst entfällt das Kapitel) */
  konfiguriert: boolean;
  /** eigene Freigabe für dieses Jahr */
  freigegeben: boolean;
  partner: PartnerStatus[];
  ranglisten: Rangliste[];
  score: VergleichScore | null;
}

interface Basis {
  id: string;
  kapitel: KapitelId;
  dauerMs: number;
  musik: MusikAbschnitt;
  effekt: Effekt | null;
  /** Gesundheitsdaten: nie teilen, nie exportieren */
  privat: boolean;
  teilen: TeilHighlight | null;
}

export type KartenInhalt =
  | { typ: "intro"; jahr: number; vorlaeufig: boolean; name: string }
  | { typ: "zahl"; eyebrow: string; titel: string; wert: number; format: WertFormat; text: string | null }
  | { typ: "aktiv"; aktiveTage: number; tageImZeitraum: number; aktiveWochen: number; wochenImZeitraum: number; dauerProWocheS: number }
  | { typ: "monate"; monate: MonatsWert[]; aktivster: number }
  | { typ: "wochentage"; tage: WochentagWert[]; aktivster: number }
  | { typ: "top-sport"; sport: WrappedSport; aktivitaeten: number; dauerS: number; distanzM: number | null; anteilAnzahl: number }
  | { typ: "sport-mix"; sportarten: { sport: WrappedSport; aktivitaeten: number; dauerS: number; anteilDauer: number }[]; vielfalt: number }
  | { typ: "rekorde"; titel: string; rekorde: Rekord[] }
  | { typ: "serie"; serieWochen: Konstanz["serieWochen"]; serieTage: Konstanz["serieTage"]; aktivsteWoche: Konstanz["aktivsteWoche"] }
  | { typ: "raster"; wochen: Konstanz["wochen"]; regelmaessigkeit: number; aktiveWochen: number; wochenImZeitraum: number }
  | {
      typ: "verlauf";
      eyebrow: string;
      titel: string;
      text: string;
      monate: MonatsPunkt[];
      start: number;
      ende: number;
      format: WertFormat;
      farbe: "fortschritt" | "pace" | "erholung";
      kleinerBesser: boolean;
    }
  | { typ: "gesundheit"; titel: string; text: string | null; werte: { label: string; wert: string; zusatz: string | null }[] }
  | { typ: "lifetime"; lifetime: Lifetime; jahr: number }
  | { typ: "persona"; persona: Persona }
  | { typ: "vergleich-freigabe"; freigegeben: boolean; partner: PartnerStatus[] }
  | { typ: "vergleich-rangliste"; titel: string; ranglisten: Rangliste[] }
  | { typ: "vergleich-score"; score: VergleichScore }
  | {
      typ: "schluss";
      jahr: number;
      vorlaeufig: boolean;
      hauptzahl: { wert: number; format: WertFormat; label: string };
      persona: string | null;
      vergleichsRang: { rang: number; von: number } | null;
    };

export type StoryKarte = Basis & KartenInhalt;
export type KartenTyp = StoryKarte["typ"];

export const DAUER: Record<KartenTyp, number> = {
  intro: 5000,
  zahl: 4500,
  aktiv: 5500,
  monate: 6500,
  wochentage: 5500,
  "top-sport": 6000,
  "sport-mix": 7000,
  rekorde: 8000,
  serie: 6000,
  raster: 6500,
  verlauf: 7000,
  gesundheit: 7000,
  lifetime: 7500,
  persona: 9000,
  "vergleich-freigabe": 8000,
  "vergleich-rangliste": 9000,
  "vergleich-score": 10000,
  schluss: 15000,
};

const MUSIK: Record<KapitelId, MusikAbschnitt> = {
  intro: "intro",
  zahlen: "zahlen",
  sport: "zahlen",
  rekorde: "hoehepunkt",
  konstanz: "zahlen",
  entwicklung: "zahlen",
  gesundheit: "zahlen",
  lifetime: "zahlen",
  persona: "hoehepunkt",
  vergleich: "vergleich",
  schluss: "finale",
};

/** Teilbare Kennzahl — Wert formatiert, ohne Gesundheitsbezug */
const teil = (titel: string, wert: number, format: WertFormat, zusatz: string | null = null): TeilHighlight => ({
  titel,
  wert: wertMitEinheit(wert, format),
  zusatz,
});

function rekordTeilen(r: Rekord): TeilHighlight {
  const format: WertFormat = r.einheit === "m" ? "km" : r.einheit === "s" ? (r.id === "laengsteAktivitaet" ? "dauer" : "zeit") : r.einheit === "kmh" ? "kmh" : r.einheit === "hm" ? "hm" : "anzahl";
  return teil(r.label, r.wert, format, r.datum ? datumText(r.datum) : null);
}

function verlaufText(start: number, ende: number, format: WertFormat, kleinerBesser: boolean, subjekt: string): string {
  const besser = kleinerBesser ? ende < start : ende > start;
  if (Math.abs(ende - start) < 1e-9) return `${subjekt} blieb das ganze Jahr stabil bei ${wertMitEinheit(ende, format)}.`;
  return `${subjekt}: von ${wertMitEinheit(start, format)} auf ${wertMitEinheit(ende, format)}${besser ? " — ein klarer Schritt nach vorn." : "."}`;
}

export function baueStory(d: WrappedDaten, g: WrappedGesundheit | null, v: VergleichStand | null, name: string): StoryKarte[] {
  const karten: StoryKarte[] = [];
  const kapitelBegonnen = new Set<KapitelId>();
  const add = (kapitel: KapitelId, inhalt: KartenInhalt, extra: Partial<Pick<Basis, "dauerMs" | "effekt" | "privat" | "teilen">> = {}) => {
    const erste = !kapitelBegonnen.has(kapitel);
    kapitelBegonnen.add(kapitel);
    karten.push({
      id: `${kapitel}-${karten.length}`,
      kapitel,
      dauerMs: extra.dauerMs ?? DAUER[inhalt.typ],
      musik: MUSIK[kapitel],
      effekt: extra.effekt !== undefined ? extra.effekt : erste && kapitel !== "intro" ? "whoosh" : null,
      privat: extra.privat ?? false,
      teilen: extra.teilen ?? null,
      ...inhalt,
    } as StoryKarte);
  };
  const z = d.zahlen;

  /* ---- Intro ---- */
  add("intro", { typ: "intro", jahr: d.jahr, vorlaeufig: d.vorlaeufig, name });

  /* ---- A: Jahr in Zahlen ---- */
  add(
    "zahlen",
    {
      typ: "zahl",
      eyebrow: "Aktivitäten",
      titel: z.aktivitaeten === 1 ? "Aktivität aufgezeichnet" : "Aktivitäten aufgezeichnet",
      wert: z.aktivitaeten,
      format: "anzahl",
      text: `Im Schnitt ${zahl(z.aktivitaeten / (z.tageImZeitraum / 7), 1)} pro Woche.`,
    },
    { teilen: teil(`Aktivitäten ${d.jahr}`, z.aktivitaeten, "anzahl") }
  );
  add(
    "zahlen",
    {
      typ: "zahl",
      eyebrow: "Trainingszeit",
      titel: "Stunden in Bewegung",
      wert: z.dauerS,
      format: "stunden",
      text: z.dauerS >= 86_400 ? `Das sind ${zahl(z.dauerS / 86_400, 1)} volle Tage.` : null,
    },
    { teilen: teil(`Trainingszeit ${d.jahr}`, z.dauerS, "stunden") }
  );
  if (z.distanzM != null && z.distanzM >= 1000) {
    const lauf = d.sportarten.filter((s) => s.sport === "lauf" || s.sport === "trail").reduce((t, s) => t + (s.distanzM ?? 0), 0);
    add(
      "zahlen",
      {
        typ: "zahl",
        eyebrow: "Distanz",
        titel: "Kilometer zurückgelegt",
        wert: z.distanzM,
        format: "km",
        text: lauf >= 42_195 ? `Davon ${wertMitEinheit(lauf, "km")} gelaufen — ${zahl(lauf / 42_195, 1)} Marathons.` : null,
      },
      { teilen: teil(`Distanz ${d.jahr}`, z.distanzM, "km") }
    );
  }
  if (z.hoehenmeter != null && z.hoehenmeter >= 100) {
    add(
      "zahlen",
      {
        typ: "zahl",
        eyebrow: "Höhenmeter",
        titel: "Höhenmeter aus eigener Kraft",
        wert: z.hoehenmeter,
        format: "hm",
        // Mount Everest: 8849 m
        text: z.hoehenmeter >= 8849 ? `${zahl(z.hoehenmeter / 8849, 1)}-mal die Höhe des Mount Everest.` : null,
      },
      { teilen: teil(`Höhenmeter ${d.jahr}`, z.hoehenmeter, "hm") }
    );
  }
  add("zahlen", {
    typ: "aktiv",
    aktiveTage: z.aktiveTage,
    tageImZeitraum: z.tageImZeitraum,
    aktiveWochen: z.aktiveWochen,
    wochenImZeitraum: z.wochenImZeitraum,
    dauerProWocheS: z.dauerProWocheS,
  });
  if (z.aktivsterMonat != null) {
    const m = z.monate[z.aktivsterMonat - 1];
    add("zahlen", { typ: "monate", monate: z.monate, aktivster: z.aktivsterMonat }, {
      teilen: teil(`Aktivster Monat: ${MONATE[z.aktivsterMonat - 1]}`, m.dauerS, "stunden", `${zahl(m.aktivitaeten)} Aktivitäten`),
    });
  }
  if (z.aktivsterWochentag != null) {
    add("zahlen", { typ: "wochentage", tage: z.wochentage, aktivster: z.aktivsterWochentag });
  }

  /* ---- B: Sportarten ---- */
  const top = haeufigsteSportart(d.sportarten);
  if (top) {
    add(
      "sport",
      { typ: "top-sport", sport: top.sport, aktivitaeten: top.aktivitaeten, dauerS: top.dauerS, distanzM: top.distanzM, anteilAnzahl: top.anteilAnzahl },
      { teilen: teil(`Meine Sportart ${d.jahr}: ${SPORT_NAME[top.sport]}`, top.aktivitaeten, "anzahl", "Aktivitäten") }
    );
  }
  if (d.sportarten.length >= 2) {
    add("sport", {
      typ: "sport-mix",
      sportarten: d.sportarten.map((s) => ({ sport: s.sport, aktivitaeten: s.aktivitaeten, dauerS: s.dauerS, anteilDauer: s.anteilDauer })),
      vielfalt: d.vielfalt,
    });
  }

  /* ---- C: Rekorde ---- */
  const gruppen: { titel: string; filter: (r: Rekord) => boolean }[] = [
    { titel: "Laufen", filter: (r) => r.kategorie === "lauf" },
    { titel: "Velo", filter: (r) => r.kategorie === "rad" },
    { titel: "Draussen & lange Tage", filter: (r) => r.kategorie === "wandern" || r.kategorie === "allgemein" },
    { titel: "Kraft", filter: (r) => r.kategorie === "kraft" },
  ];
  for (const gr of gruppen) {
    const rekorde = d.rekorde.filter(gr.filter).slice(0, 4);
    if (!rekorde.length) continue;
    add(
      "rekorde",
      { typ: "rekorde", titel: gr.titel, rekorde },
      {
        dauerMs: Math.min(9500, DAUER.rekorde + Math.max(0, rekorde.length - 2) * 750),
        effekt: rekorde.some((r) => r.neuerBestwert) ? "rekord" : !kapitelBegonnen.has("rekorde") ? "whoosh" : null,
        teilen: rekordTeilen(rekorde[0]),
      }
    );
  }

  /* ---- D: Konstanz ---- */
  const k = d.konstanz;
  if (k.serieWochen && k.serieWochen.wochen >= 2) {
    add(
      "konstanz",
      { typ: "serie", serieWochen: k.serieWochen, serieTage: k.serieTage, aktivsteWoche: k.aktivsteWoche },
      { teilen: teil("Längste Serie", k.serieWochen.wochen, "wochen", "Wochen am Stück mit Training") }
    );
  }
  if (z.wochenImZeitraum >= 8) {
    add("konstanz", {
      typ: "raster",
      wochen: k.wochen,
      regelmaessigkeit: k.regelmaessigkeit,
      aktiveWochen: z.aktiveWochen,
      wochenImZeitraum: z.wochenImZeitraum,
    });
  }

  /* ---- E: Entwicklung ---- */
  const e = d.entwicklung;
  if (e.vo2max) {
    add(
      "entwicklung",
      {
        typ: "verlauf",
        eyebrow: `VO₂max · ${e.vo2max.sport === "lauf" ? "Laufen" : "Velo"}`,
        titel: "Deine Ausdauerbasis",
        text: verlaufText(e.vo2max.start, e.vo2max.ende, "ctl", false, "Deine VO₂max"),
        monate: e.vo2max.monate,
        start: e.vo2max.start,
        ende: e.vo2max.ende,
        format: "ctl",
        farbe: "fortschritt",
        kleinerBesser: false,
      },
      { teilen: teil("VO₂max-Entwicklung", e.vo2max.delta, "vo2", `${zahl(e.vo2max.start)} → ${zahl(e.vo2max.ende)}`) }
    );
  }
  if (e.aerob) {
    add("entwicklung", {
      typ: "verlauf",
      eyebrow: `Aerobic Performance · ${e.aerob.refHr} bpm`,
      titel: e.aerob.verbesserungSKm > 0 ? "Schneller beim gleichen Puls" : "Pace beim gleichen Puls",
      text:
        e.aerob.verbesserungSKm > 0
          ? `Bei ${e.aerob.refHr} bpm läufst du ${zahl(e.aerob.verbesserungSKm)} s pro km schneller als zu Jahresbeginn (${zahl(e.aerob.prozent, 1)} %).`
          : `Bei ${e.aerob.refHr} bpm: von ${wertMitEinheit(e.aerob.startPaceSKm, "pace")} auf ${wertMitEinheit(e.aerob.endePaceSKm, "pace")}.`,
      monate: e.aerob.monate,
      start: e.aerob.startPaceSKm,
      ende: e.aerob.endePaceSKm,
      format: "pace",
      farbe: "pace",
      kleinerBesser: true,
    });
  }
  if (e.fitness && e.fitness.ctlMax >= 5) {
    add("entwicklung", {
      typ: "verlauf",
      eyebrow: "Fitness (CTL)",
      titel: "Deine Trainingsform",
      text:
        `Höchste Fitness am ${datumText(e.fitness.ctlMaxDatum)} mit ${zahl(e.fitness.ctlMax)}.` +
        (e.fitness.tageSweetSpot != null && e.fitness.tageMitAcwr >= 28
          ? ` An ${zahl(e.fitness.tageSweetSpot)} Tagen lag die Belastung im optimalen Bereich.`
          : ""),
      monate: e.fitness.monate,
      start: e.fitness.ctlStart,
      ende: e.fitness.ctlEnde,
      format: "ctl",
      farbe: "fortschritt",
      kleinerBesser: false,
    });
  }

  /* ---- Gesundheit (privat, nie teilbar) ---- */
  if (g) {
    const privat = { privat: true, teilen: null } as const;
    if (g.schlaf) {
      const werte = [
        { label: "Ø Schlaf pro Nacht", wert: wertMitEinheit(g.schlaf.mittelDauerS, "dauer"), zusatz: `${zahl(g.schlaf.naechte)} Nächte erfasst` },
        ...(g.schlaf.mittelScore != null ? [{ label: "Ø Sleep Score", wert: zahl(g.schlaf.mittelScore), zusatz: null }] : []),
        ...(g.schlaf.besteNacht ? [{ label: "Beste Nacht", wert: zahl(g.schlaf.besteNacht.score), zusatz: datumText(g.schlaf.besteNacht.datum) }] : []),
      ];
      add("gesundheit", { typ: "gesundheit", titel: "Dein Schlaf", text: null, werte }, privat);
    }
    if (g.ruhepuls && g.ruhepuls.anfang != null && g.ruhepuls.ende != null) {
      add(
        "gesundheit",
        {
          typ: "verlauf",
          eyebrow: "Ruhepuls",
          titel: "Dein Ruhepuls im Jahresverlauf",
          text: `Ø ${zahl(g.ruhepuls.anfang)} bpm in den ersten 30 Tagen, Ø ${zahl(g.ruhepuls.ende)} bpm zuletzt. Tiefster Wert: ${zahl(g.ruhepuls.tiefster.wert)} bpm am ${datumText(g.ruhepuls.tiefster.datum)}.`,
          monate: g.ruhepuls.monate,
          start: g.ruhepuls.anfang,
          ende: g.ruhepuls.ende,
          format: "bpm",
          farbe: "erholung",
          kleinerBesser: true,
        },
        privat
      );
    }
    const erholung = [
      ...(g.hrv ? [{ label: "Ø HRV (Nacht)", wert: wertMitEinheit(g.hrv.mittel, "ms"), zusatz: null }] : []),
      ...(g.bodyBattery
        ? [{ label: "Ø Body Battery (Höchstwert)", wert: zahl(g.bodyBattery.mittelMax), zusatz: g.bodyBattery.tageVoll > 0 ? `${zahl(g.bodyBattery.tageVoll)} Tage voll geladen` : null }]
        : []),
      ...(g.readiness ? [{ label: "Ø Training Readiness", wert: zahl(g.readiness.mittel), zusatz: `${zahl(g.readiness.tageHoch)} Tage hoch oder optimal` }] : []),
      ...(g.stress
        ? [{ label: "Ø Stress", wert: zahl(g.stress.mittel), zusatz: g.stress.ruhigsterMonat != null ? `ruhigster Monat: ${MONATE[g.stress.ruhigsterMonat - 1]}` : null }]
        : []),
    ];
    if (erholung.length >= 2) add("gesundheit", { typ: "gesundheit", titel: "Deine Erholung", text: null, werte: erholung }, privat);
    if (g.schritte) {
      add(
        "gesundheit",
        {
          typ: "zahl",
          eyebrow: "Schritte",
          titel: "Schritte im Alltag und im Training",
          wert: g.schritte.summe,
          format: "anzahl",
          text: `Ø ${zahl(g.schritte.mittelProTag)} pro Tag · Rekord ${zahl(g.schritte.besterTag.wert)} am ${datumText(g.schritte.besterTag.datum)}.`,
        },
        privat
      );
    }
    if (g.zusammenhang) {
      const was = { schlafScore: "dein Sleep Score", hrv: "deine HRV", ruhepuls: "dein Ruhepuls" }[g.zusammenhang.metrik];
      const richtung = g.zusammenhang.r > 0 ? "höher" : "tiefer";
      add(
        "gesundheit",
        {
          typ: "gesundheit",
          titel: "Training und Erholung",
          text: `In Wochen mit mehr Trainingszeit war ${was} tendenziell ${richtung} (r = ${zahl(g.zusammenhang.r, 2)}, ${zahl(g.zusammenhang.n)} Wochen). Ein Zusammenhang, keine Ursache.`,
          werte: [],
        },
        privat
      );
    }
  }

  /* ---- Lifetime (getrennt vom Jahr) ---- */
  const l = d.lifetime;
  if (l && l.jahre.some((j) => j.jahr < d.jahr)) {
    add("lifetime", { typ: "lifetime", lifetime: l, jahr: d.jahr });
  }

  /* ---- F: Persona ---- */
  if (d.persona) {
    add("persona", { typ: "persona", persona: d.persona }, { effekt: "rekord", teilen: { titel: "Meine Garmin-Persona", wert: d.persona.name, zusatz: d.persona.untertitel } });
  }

  /* ---- Vergleich ---- */
  if (v?.konfiguriert) {
    add("vergleich", { typ: "vergleich-freigabe", freigegeben: v.freigegeben, partner: v.partner });
    if (v.freigegeben) {
      const gruppe = (ids: string[]) => v.ranglisten.filter((r) => ids.includes(r.id));
      const umfang = gruppe(["dauer", "aktivitaeten", "aktiveWochen", "aktiveTage"]).slice(0, 3);
      const distanz = gruppe(["laufDistanz", "veloDistanz", "wanderDistanz", "schwimmDistanz", "hoehenmeter"]).slice(0, 3);
      const leistung = gruppe([
        "schnellste5km",
        "schnellste10km",
        "schnellsterHalbmarathon",
        "laengsterLauf",
        "laengsteFahrt",
        "meisteHmFahrt",
        "vo2maxDelta",
        "krafteinheiten",
        "vielfalt",
      ]).slice(0, 3);
      if (umfang.length) add("vergleich", { typ: "vergleich-rangliste", titel: "Umfang & Konstanz", ranglisten: umfang });
      if (distanz.length) add("vergleich", { typ: "vergleich-rangliste", titel: "Distanzen je Sportart", ranglisten: distanz });
      if (leistung.length) add("vergleich", { typ: "vergleich-rangliste", titel: "Rekorde & Entwicklung", ranglisten: leistung });
      if (v.score) add("vergleich", { typ: "vergleich-score", score: v.score });
    }
  }

  /* ---- Schluss ---- */
  const eigenerScore = v?.score?.eintraege.find((x) => x.eigen) ?? null;
  add(
    "schluss",
    {
      typ: "schluss",
      jahr: d.jahr,
      vorlaeufig: d.vorlaeufig,
      hauptzahl: { wert: z.dauerS, format: "stunden", label: "Stunden in Bewegung" },
      persona: d.persona?.name ?? null,
      vergleichsRang: eigenerScore && v?.score?.sieger ? { rang: eigenerScore.rang, von: v.score.eintraege.length } : null,
    },
    { effekt: "finale" }
  );
  return karten;
}
