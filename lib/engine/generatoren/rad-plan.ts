/**
 * Rennrad-Wochenplan (Plan-Ausrichtung „Rennrad", Standard) — reine Funktion.
 *
 * Geführter Plan mit Rennrad-Schwerpunkt, Laufen und Bodyweight ergänzend.
 * Die EP rückt in den Hintergrund: kein Taper, die beiden EP-Tage bleiben
 * fixe Termine, die zwei Tage davor nur locker.
 *
 *  - 4-Wochen-Blöcke ab PLAN_START: 3 Aufbauwochen, 1 Entlastungswoche.
 *  - Pool: 2 Qualitätseinheiten Rad (VO2max/Schwelle bzw. Sprints/Sweet
 *    Spot im Wochenwechsel), lange Ausfahrt, Grundlage, Bodyweight (Beine &
 *    Rumpf, Oberkörper), ein lockerer Lauf. 6 Einheiten, Entlastung 4.
 *  - Keine feste Dauergrenze: jede Einheit füllt das Zeitfenster des Tages
 *    (nicht gesetzt: Mo–Fr 60 Min, Sa/So 120 Min).
 *  - Gleiche Schutzregeln wie der EP-Plan: eine Einheit pro Tag, harte
 *    Einheiten ≥ 48 h auseinander, max. 3 Tage am Stück, Readiness-Ampel,
 *    Muskel-Gates, Verpasstes wird nicht nachgeholt.
 *  - Rad-Einheiten bevorzugt an Jeres üblichen Rad-Tagen (Garmin-Muster).
 */
import { addTage, formatDatumKurz, tageDiff } from "@/lib/format";
import { EP_DATUM, EP_TAG_2, PLAN_START, istEpTag } from "@/lib/ep/konstanten";
import { AUSRUESTUNG_KEINE, AUSGANGSWERTE_STANDARD } from "@/lib/profil-typen";
import { epEintrag, z2Lauf, type PlanEinheit, type PlanInput, type Wochenplan } from "./ep-bodyweight";
import { radEinheit, RAD_EINHEIT_NAME, RAD_MIN_DAUER, type RadEinheitTyp, type RadZonen } from "../rad-training";
import { beinEinheit, liegestuetzEinheit, rueckenEinheit, rumpfEinheit } from "../bodyweight";
import { einheitDauerMin } from "../dauer";
import { rennradDauerAm, WOCHENTAG_KURZ } from "../rennrad";
import type { MuskelId } from "../muscle";

export const STANDARD_ZEIT_WERKTAG = 60;
export const STANDARD_ZEIT_WOCHENENDE = 120;

const wochentag = (iso: string) => (new Date(iso + "T12:00:00").getDay() + 6) % 7;

/** Standard-Zeitfenster, wenn für den Tag nichts eingetragen ist */
export function standardZeit(datum: string): number {
  return wochentag(datum) >= 5 ? STANDARD_ZEIT_WOCHENENDE : STANDARD_ZEIT_WERKTAG;
}

export interface RadBlock {
  /** 1–4 */
  woche: number;
  entlastung: boolean;
  name: string;
  fokus: string[];
}

/** Block-Woche ab PLAN_START: 3 Aufbauwochen + 1 Entlastungswoche */
export function radBlock(montag: string): RadBlock {
  const idx = Math.max(0, Math.floor(tageDiff(PLAN_START, montag) / 7));
  const woche = (idx % 4) + 1;
  const entlastung = woche === 4;
  return {
    woche,
    entlastung,
    name: entlastung ? "Entlastungswoche" : `Aufbau ${woche}/3`,
    fokus: entlastung
      ? ["4 Einheiten, Intervalle verkürzt", "Lange Ausfahrt kürzer, mehr Schlaf", "Anpassung passiert in der Erholung"]
      : [
          "2 Qualitätseinheiten Rad (VO2max/Schwelle, Sprints/Sweet Spot im Wechsel)",
          "1 lange Ausfahrt, 1 Grundlage",
          "Bodyweight für Beine, Rumpf und Oberkörper, 1 lockerer Lauf",
        ],
  };
}

type Art = "rad" | "lauf" | "kraft";

interface Baustein {
  schluessel: string;
  prio: number;
  hart: boolean;
  art: Art;
  /** Mindestzeit, damit die Einheit Sinn ergibt */
  minMin: number;
  muskeln: MuskelId[];
  /** Rad: Einheitstyp für die Tagesbevorzugung */
  radTyp?: RadEinheitTyp;
  baue: (datum: string, verfuegbarMin: number) => PlanEinheit | null;
}

/** Pool-Schlüssel eines bestehenden Eintrags (für Erledigt/Verpasst) */
export function radSchluesselVon(e: { typ: string; titel: string }): string | null {
  if (e.typ === "rad_intervalle") return "rad_q";
  if (e.typ === "rennrad") return /lange/i.test(e.titel) ? "rad_lang" : "rad_grundlage";
  if (e.typ === "lauf_z2" || e.typ === "langer_lauf") return "lauf";
  if (e.typ === "kraft" && /bein/i.test(e.titel)) return "kraft_beine";
  if (e.typ === "rumpf") return "kraft_beine";
  if (e.typ === "kraft" || e.typ === "liegestuetze") return "kraft_oben";
  return null;
}

const HART_TYPEN = ["rad_intervalle", "intervalle", "huegel_intervalle", "lastlauf", "probe_ep"];

export function generiereRadWoche(inp: PlanInput, intern = false): Wochenplan {
  const hinweise: string[] = [];
  const tag = (i: number) => addTage(inp.wochenstart, i);
  const sonntag = tag(6);
  const heute = inp.heute && inp.heute > inp.wochenstart ? inp.heute : inp.wochenstart;
  const a = inp.ausruestung ?? AUSRUESTUNG_KEINE;
  const aw = inp.ausgangswerte ?? AUSGANGSWERTE_STANDARD;
  const belegt = new Set(inp.belegt ?? []);
  const bisher = (inp.bisher ?? []).filter((e) => e.datum >= inp.wochenstart && e.datum <= sonntag);
  const verfuegbar = (d: string) => inp.verfuegbarMin?.[d] ?? standardZeit(d);
  const block = radBlock(inp.wochenstart);
  const gerade = Math.floor(tageDiff(PLAN_START, inp.wochenstart) / 7) % 2 === 0;
  const zonen: RadZonen = inp.radZonen ?? {
    z1: { von: inp.zonen.z2.von - 20, bis: inp.zonen.z2.von },
    z2: inp.zonen.z2,
    z3: { von: inp.zonen.z2.bis, bis: inp.zonen.z4.von },
    z4: inp.zonen.z4,
    z5: inp.zonen.z5,
  };
  const ctx = { zonen, ftpW: inp.ftpW ?? null };
  const muster = inp.rennrad?.muster ?? null;

  /* ---- Pool ---- */
  const rad = (schluessel: string, typ: RadEinheitTyp, prio: number, zielMin?: number): Baustein => ({
    schluessel,
    prio,
    hart: ["sweetspot", "schwelle", "vo2max", "sprints"].includes(typ),
    art: "rad",
    minMin: RAD_MIN_DAUER[typ],
    muskeln: ["quadrizeps", "gesaess"],
    radTyp: typ,
    baue: (datum, verf) => {
      const gewohnt = rennradDauerAm(muster, datum);
      const ziel = typ === "grundlage" && gewohnt ? gewohnt : zielMin;
      const e = radEinheit(typ, verf, ctx, { zielMin: ziel, entlastung: block.entlastung });
      if (!e) return null;
      return {
        datum,
        typ: e.hart ? "rad_intervalle" : "rennrad",
        titel: e.titel,
        beschreibung: `${e.beschreibung} Dauer ca. ${e.dauerMin} Min inkl. Ein- und Ausfahren.`,
        struktur: e.struktur,
        erwarteterTrimp: Math.round(e.dauerMin * (e.hart ? 1.4 : typ === "erholung" ? 0.5 : 0.9)),
      };
    },
  });

  const pool: Baustein[] = [
    rad("rad_q", gerade ? "vo2max" : "schwelle", 95, 75),
    rad("rad_lang", "lang", 92, block.entlastung ? 90 : 180),
    rad("rad_q", gerade ? "sprints" : "sweetspot", 88, gerade ? 60 : 80),
    rad("rad_grundlage", block.entlastung ? "erholung" : "grundlage", 75, block.entlastung ? 45 : 75),
    {
      schluessel: "kraft_beine",
      prio: 68,
      hart: false,
      art: "kraft",
      minMin: 30,
      muskeln: ["quadrizeps", "gesaess", "seitlicher_rumpf"],
      baue: (datum, verf) => {
        const s = gerade
          ? beinEinheit(2, a, Math.min(45, verf))
          : rumpfEinheit({ seitZielS: 90, dorsalZielS: 110, phase: 2 }, Math.min(45, verf));
        const m = einheitDauerMin(s) ?? 0;
        return {
          datum,
          typ: gerade ? "kraft" : "rumpf",
          titel: gerade ? "Kraft: Beine & Hüfte (Körpergewicht)" : `Kraft: Rumpf im Sekundentakt`,
          beschreibung: `Ergänzung zum Rad: ${gerade ? "einbeinige Beinkraft und Hüftstabilität" : "Rumpfstabilität für eine ruhige Position auf dem Rad"}. Nur Körpergewicht. Dauer ca. ${m} Min.`,
          struktur: { ...s, dauerMin: m },
          erwarteterTrimp: Math.round(m * 0.8),
        };
      },
    },
    {
      schluessel: "lauf",
      prio: 62,
      hart: false,
      art: "lauf",
      minMin: 30,
      muskeln: ["quadrizeps", "waden"],
      baue: (datum, verf) => {
        const m = Math.min(45, verf);
        return {
          datum,
          typ: "lauf_z2",
          titel: `Z2-Lauf ${m} Min`,
          beschreibung: `Lockerer Lauf als Ergänzung (${inp.zonen.z2.von}–${inp.zonen.z2.bis} bpm) — andere Belastung als das Rad, gut für Knochen und Sehnen.`,
          struktur: { ...z2Lauf(m, inp.zonen, `Z2-Lauf ${m} Min`), dauerMin: m },
          erwarteterTrimp: Math.round(m * 1.05),
        };
      },
    },
    {
      schluessel: "kraft_oben",
      prio: 55,
      hart: false,
      art: "kraft",
      minMin: 30,
      muskeln: ["brust", "oberer_ruecken_lat"],
      baue: (datum, verf) => {
        const s = gerade
          ? rueckenEinheit(2, a, inp.benchmarks.klimmzuege ?? aw.klimmzuegeMin, Math.min(45, verf))
          : liegestuetzEinheit({ epMax60s: inp.benchmarks.liegestuetze ?? null, ausgangswertNormal: aw.liegestuetzeVon, phase: 2 }, Math.min(45, verf));
        const m = einheitDauerMin(s) ?? 0;
        return {
          datum,
          typ: gerade ? "kraft" : "liegestuetze",
          titel: `Kraft: ${s.name}`,
          beschreibung: `Oberkörper-Ergänzung, nur Körpergewicht. Dauer ca. ${m} Min.`,
          struktur: { ...s, dauerMin: m },
          erwarteterTrimp: Math.round(m * 0.75),
        };
      },
    },
  ];

  /* ---- Wochenumfang ---- */
  let anzahl = block.entlastung ? 4 : 6;
  if (block.entlastung) hinweise.push("Entlastungswoche: 4 Einheiten, Intervalle verkürzt — die Form kommt in der Erholung.");
  const extraRuhe = inp.tsb != null && inp.tsb < -20;
  if (extraRuhe) {
    anzahl -= 1;
    hinweise.push(`TSB ${inp.tsb?.toFixed(0)} < −20: eine Einheit weniger, nur eine Qualitätseinheit.`);
  }
  if (inp.acwr != null && inp.acwr > 1.3) {
    anzahl -= 1;
    hinweise.push(`ACWR ${inp.acwr.toFixed(2)} über 1.3 — Umfang gedeckelt (Belastungssprung).`);
  }
  let kandidaten = [...pool].sort((x, y) => y.prio - x.prio);
  // Entlastung bzw. tiefer TSB: nur eine Qualitätseinheit
  if (block.entlastung || extraRuhe) {
    const ersteQ = kandidaten.findIndex((b) => b.schluessel === "rad_q");
    kandidaten = kandidaten.filter((b, i) => b.schluessel !== "rad_q" || i === ersteQ);
  }
  const auswahl = kandidaten.slice(0, Math.max(2, anzahl));

  /* ---- Erledigtes und Verpasstes verrechnen (nichts wird nachgeholt) ---- */
  const entferne = (s: string) => {
    const i = auswahl.findIndex((b) => b.schluessel === s);
    if (i >= 0) auswahl.splice(i, 1);
    return i >= 0;
  };
  for (const e of bisher) {
    if (["ruhe", "gtg", "ep"].includes(e.typ)) continue;
    const s = radSchluesselVon(e);
    if (!s) continue;
    if (!entferne(s) && e.status !== "verpasst") {
      // Zusatzeinheit gemacht: die unwichtigste lockere Einheit entfällt
      const locker = auswahl.filter((b) => !b.hart).sort((x, y) => x.prio - y.prio)[0];
      if (locker) entferne(locker.schluessel);
    }
    if (e.status === "verpasst") {
      hinweise.push(`«${e.titel}» (${formatDatumKurz(e.datum)}) verpasst — entfällt diese Woche und wird nicht nachgeholt.`);
    }
  }
  for (const u of (inp.ungeplant ?? []).filter((x) => x.datum >= inp.wochenstart && x.datum < heute)) {
    const opfer = auswahl.filter((b) => !b.hart && (u.istKraft ? b.art === "kraft" : b.art !== "kraft")).sort((x, y) => x.prio - y.prio)[0];
    if (opfer) {
      entferne(opfer.schluessel);
      hinweise.push(`Ungeplante Einheit am ${formatDatumKurz(u.datum)} angerechnet — dafür entfällt eine lockere Einheit.`);
    }
  }

  /* ---- Tage ---- */
  const trainiert = new Set<string>();
  const hartTage = new Set<string>();
  for (const e of bisher) {
    if (["ruhe", "gtg", "ep"].includes(e.typ) || e.status === "verpasst") continue;
    trainiert.add(e.datum);
    if (HART_TYPEN.includes(e.typ)) hartTage.add(e.datum);
  }
  for (const u of inp.ungeplant ?? []) if (u.datum < heute) trainiert.add(u.datum);
  // EP im Hintergrund: EP-Tage fix, die zwei Tage davor und der Tag danach nur locker
  const ruhigVorEp = new Set([addTage(EP_DATUM, -1), addTage(EP_DATUM, -2), addTage(EP_TAG_2, 1)]);

  const ampel = inp.readinessAmpel ?? "unbekannt";
  const freieTage = Array.from({ length: 7 }, (_, i) => tag(i)).filter(
    (d) => d >= heute && !belegt.has(d) && !istEpTag(d) && !trainiert.has(d) && verfuegbar(d) >= 25
  );
  if (ampel === "rot" && freieTage.includes(heute)) {
    hinweise.push("Bereitschaft heute rot (Readiness/HRV/Schlaf): heute keine Einheit.");
  } else if (ampel === "gelb" && freieTage.includes(heute)) {
    hinweise.push("Bereitschaft heute gelb: heute nichts Hartes.");
  }

  const reihe = (d: string, plus: Set<string>) => {
    const t = (x: string) => trainiert.has(x) || plus.has(x) || x === d;
    let n = 1;
    for (let x = addTage(d, -1); t(x); x = addTage(x, -1)) n++;
    for (let x = addTage(d, 1); t(x); x = addTage(x, 1)) n++;
    return n;
  };
  const muede = (m: MuskelId[]) => Math.max(0, ...m.map((x) => inp.muscleState[x] ?? 0)) >= 60;

  // Lange Ausfahrt zuerst (bekommt den besten Wochenendtag), dann harte Einheiten
  const reihenfolge = [...auswahl].sort(
    (x, y) => Number(y.schluessel === "rad_lang") - Number(x.schluessel === "rad_lang") || Number(y.hart) - Number(x.hart) || y.prio - x.prio
  );
  const neu = new Set<string>();
  const einheiten: PlanEinheit[] = [];
  const nichtPlatziert: Baustein[] = [];
  const gekappt: Baustein[] = [];

  // Neubewertung mitten in der Woche: nie mehr Einheiten für die restlichen
  // Tage, als ein frischer Plan dort vorgesehen hätte — Verpasstes oder
  // Freigewordenes führt nie zu zusätzlichem Training.
  let obergrenze = Infinity;
  if (!intern && heute > inp.wochenstart) {
    const frisch = generiereRadWoche(
      { ...inp, heute: inp.wochenstart, bisher: [], belegt: [], ungeplant: [], readinessAmpel: "unbekannt" },
      true
    );
    obergrenze = frisch.einheiten.filter((e) => e.datum >= heute && !["ruhe", "gtg", "ep"].includes(e.typ)).length;
  }

  for (const b of reihenfolge) {
    if (einheiten.length >= obergrenze) {
      gekappt.push(b);
      continue;
    }
    let bester: { d: string; score: number; e: PlanEinheit } | null = null;
    for (const d of freieTage) {
      if (neu.has(d)) continue;
      if (verfuegbar(d) < b.minMin) continue;
      if (d === heute && ampel === "rot") continue;
      if (b.hart && d === heute && ampel === "gelb") continue;
      if (b.hart && ruhigVorEp.has(d)) continue;
      if (b.hart && [...hartTage].some((h) => Math.abs(tageDiff(h, d)) < 2)) continue;
      if (reihe(d, neu) > 3) continue;
      if (tageDiff(heute, d) <= 1 && (b.hart || b.art === "kraft") && muede(b.muskeln)) continue;
      const e = b.baue(d, verfuegbar(d));
      if (!e) continue;
      let score = 0;
      for (const n of [addTage(d, -1), addTage(d, 1)]) if (trainiert.has(n) || neu.has(n)) score -= 2;
      if (b.art === "rad" && rennradDauerAm(muster, d) != null) score += 3;
      if (b.schluessel === "rad_lang") {
        score += verfuegbar(d) / 60;
        // Jeres längste übliche Fahrt: dort gehört die lange Ausfahrt hin
        const gewohnt = rennradDauerAm(muster, d);
        if (gewohnt != null && gewohnt === Math.max(...(muster?.tage.map((t) => t.dauerMin) ?? [0]))) score += 2;
      }
      if (b.art !== "rad" && rennradDauerAm(muster, d) != null) score -= 1;
      score -= tageDiff(heute, d) * 0.05;
      if (!bester || score > bester.score) bester = { d, score, e };
    }
    if (!bester) {
      nichtPlatziert.push(b);
      continue;
    }
    einheiten.push(bester.e);
    neu.add(bester.d);
    trainiert.add(bester.d);
    if (b.hart) hartTage.add(bester.d);
  }
  const name = (b: Baustein) => (b.radTyp ? RAD_EINHEIT_NAME[b.radTyp] : b.art === "lauf" ? "Lauf" : "Krafteinheit");
  if (gekappt.length) {
    hinweise.push(`${gekappt.map(name).join(", ")} ${gekappt.length === 1 ? "entfällt" : "entfallen"} — der Rest der Woche bekommt nicht mehr Einheiten als geplant, nichts wird nachgeholt.`);
  }
  if (nichtPlatziert.length) {
    const namen = nichtPlatziert.map((b) => (b.radTyp ? RAD_EINHEIT_NAME[b.radTyp] : b.art === "lauf" ? "Lauf" : "Krafteinheit"));
    hinweise.push(`${namen.join(", ")} ${namen.length === 1 ? "entfällt" : "entfallen"} diese Woche: kein Tag mit genug Zeit und Abstand — nichts wird nachgeholt.`);
  }

  /* ---- EP-Tage und Ruhetage ---- */
  for (let i = 0; i < 7; i++) {
    const d = tag(i);
    if (istEpTag(d) && !belegt.has(d) && !bisher.some((e) => e.datum === d)) einheiten.push(epEintrag(d));
  }
  if (sonntag >= addTage(EP_DATUM, -2) && inp.wochenstart <= EP_TAG_2) {
    hinweise.push(`EP am ${formatDatumKurz(EP_DATUM)} und ${formatDatumKurz(EP_TAG_2)}: fixe Termine, die zwei Tage davor nur locker.`);
  }
  for (let i = 0; i < 7; i++) {
    const d = tag(i);
    if (d < heute || belegt.has(d) || istEpTag(d) || bisher.some((e) => e.datum === d)) continue;
    if (einheiten.some((e) => e.datum === d)) continue;
    einheiten.push(
      verfuegbar(d) < 25
        ? { datum: d, typ: "ruhe", titel: "Keine Zeit", beschreibung: "Laut deinem Zeitfenster kein Training.", erwarteterTrimp: 0 }
        : { datum: d, typ: "ruhe", titel: "Ruhetag", beschreibung: "Erholung: locker spazieren, Mobilität, Schlaf.", erwarteterTrimp: 0 }
    );
  }

  /* ---- Hinweise ---- */
  hinweise.unshift(`Block-Woche ${block.woche}/4 · ${block.name}. Rennrad-Schwerpunkt, Laufen und Bodyweight ergänzend.`);
  if (muster) {
    hinweise.push(`Rad-Einheiten bevorzugt an deinen üblichen Tagen: ${muster.tage.map((t) => `${WOCHENTAG_KURZ[t.wochentag]} Ø ${t.dauerMin}′`).join(" · ")}.`);
  }
  if (!ctx.ftpW) {
    hinweise.push("Keine FTP eingetragen — Intervalle nach Rad-Pulszonen. Mit einer FTP (Einstellungen) kommen Watt-Ziele dazu.");
  }
  if (!inp.radZonen) {
    hinweise.push("Noch keine Rad-Pulszonen von Garmin — Rad-Ziele aus den Laufzonen abgeleitet.");
  }

  return {
    wochenstart: inp.wochenstart,
    phaseNr: block.woche,
    einheiten: einheiten.sort((x, y) => x.datum.localeCompare(y.datum)),
    hinweise,
  };
}
