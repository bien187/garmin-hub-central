/**
 * Leistungsanalyse aus Garmin-Daten und eigenen Benchmarks — reine Funktion.
 *
 * Beantwortet für die EP-Vorbereitung:
 *  1. Aktuelle Ausdauerleistung        5. Kraftbezogene EP-Schwächen
 *  2. Belastungsverträglichkeit        6. Rumpfstabilität
 *  3. Erholungsfähigkeit               7. Trainingsbedarf je Disziplin
 *  4. Ausdauerbezogene EP-Schwächen    8. Realistische Steigerung bis zur EP
 *
 * Grundsätze: Fehlende Daten bleiben `null` („nicht verfügbar"), nichts wird
 * geraten. Selbstangaben sind keine Messungen. Schätzungen (Marsch aus dem
 * Laufmodell, Steigerung bis zur EP) sind als solche gekennzeichnet und
 * fliessen NICHT in die EP-Notenanzeige ein.
 */
import { berechneNote, EP_DISZIPLINEN, notenStufe, type DisziplinId } from "@/lib/ep/disziplinen";
import { bedarfAusNote } from "./generatoren/zielplan";
import type { Ausgangswerte, Ausruestung } from "@/lib/profil-typen";

export interface AnalyseLauf {
  datum: string;
  distanzM: number | null;
  dauerS: number;
  avgHr: number | null;
  vo2max: number | null;
}

export interface AnalyseGesundheit {
  datum: string;
  ruhepuls: number | null;
  hrvLetzteNacht: number | null;
  hrvStatus: string | null;
  schlafScore: number | null;
  schlafDauerS: number | null;
  stressAvg: number | null;
  bodyBatteryMax: number | null;
  trainingReadiness: number | null;
  /** Rohantworten (unbestätigte Feldnamen) — nur defensiv gelesen */
  raw?: unknown;
}

export interface AnalyseInput {
  heute: string;
  tageBisEp: number;
  /** Läufe der letzten 90 Tage (ohne Lastmärsche) */
  laeufe: AnalyseLauf[];
  /** 5-km-Prognose flach aus dem Laufmodell (s) */
  fuenfKmS: number | null;
  anzahlEfforts: number;
  /** Marsch-Schätzung 5 km mit 20 kg aus dem Laufmodell (s) */
  marschSchaetzungS: number | null;
  /** Gesundheitswerte der letzten 28 Tage */
  gesundheit: AnalyseGesundheit[];
  fitness: { ctl: number | null; ctlVor28: number | null; atl: number | null; tsb: number | null; acwr: number | null };
  benchmarks: Partial<Record<DisziplinId, { wert: number; datum: string }>>;
  ausgangswerte: Ausgangswerte;
  ausruestung: Ausruestung;
}

export type Bewertung = "gut" | "mittel" | "kritisch" | "unbekannt";
export type Bedarf = "hoch" | "mittel" | "gering" | "unbekannt";

export interface DisziplinAnalyse {
  id: DisziplinId;
  name: string;
  /** letzte Messung (nie Selbstangabe) */
  messwert: number | null;
  messdatum: string | null;
  note: number | null;
  /** zusätzliche Einordnung, z. B. Schätzung oder Selbstangabe */
  einordnung: string;
  bedarf: Bedarf;
  /** realistischer Bereich bis zur EP (Heuristik), null ohne Basis */
  steigerung: { von: number; bis: number; text: string } | null;
  trainierbar: boolean;
}

export interface Leistungsanalyse {
  ausdauer: {
    bewertung: Bewertung;
    fuenfKmS: number | null;
    vo2max: number | null;
    laeufeProWoche: number | null;
    kmProWoche: number | null;
    laengsterLaufMin: number | null;
    text: string;
  };
  belastung: { bewertung: Bewertung; ctl: number | null; ctlTrend: number | null; acwr: number | null; tsb: number | null; text: string };
  erholung: {
    bewertung: Bewertung;
    hrvMittel7: number | null;
    hrvMittel28: number | null;
    ruhepulsMittel7: number | null;
    ruhepulsMittel28: number | null;
    schlafScore7: number | null;
    schlafDauer7H: number | null;
    bodyBattery7: number | null;
    stress7: number | null;
    readiness7: number | null;
    trainingsstatus: string | null;
    erholungszeitH: number | null;
    text: string;
  };
  ausdauerSchwaechen: string[];
  kraftSchwaechen: string[];
  rumpf: { bewertung: Bewertung; text: string };
  disziplinen: DisziplinAnalyse[];
  /** kurze Zusammenfassung der Prioritäten */
  prioritaeten: string[];
}

const mittel = (xs: (number | null | undefined)[]): number | null => {
  const v = xs.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  return v.length ? Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 10) / 10 : null;
};

function tageZwischen(a: string, b: string): number {
  return Math.round((new Date(b + "T12:00:00").getTime() - new Date(a + "T12:00:00").getTime()) / 86_400_000);
}

/** Erstes Vorkommen eines Schlüssels in einer verschachtelten Rohantwort */
export function findeFeld(obj: unknown, key: string, tiefe = 0): unknown {
  if (obj == null || typeof obj !== "object" || tiefe > 6) return undefined;
  if (Array.isArray(obj)) {
    for (const x of obj) {
      const r = findeFeld(x, key, tiefe + 1);
      if (r !== undefined) return r;
    }
    return undefined;
  }
  const o = obj as Record<string, unknown>;
  if (key in o && o[key] != null) return o[key];
  for (const v of Object.values(o)) {
    const r = findeFeld(v, key, tiefe + 1);
    if (r !== undefined) return r;
  }
  return undefined;
}

const STATUS_TEXT: Record<string, string> = {
  PRODUCTIVE: "produktiv",
  MAINTAINING: "erhaltend",
  RECOVERY: "Erholung",
  UNPRODUCTIVE: "unproduktiv",
  DETRAINING: "Leistungsabbau",
  PEAKING: "Höchstform",
  OVERREACHING: "Überlastung",
  STRAINED: "angespannt",
};

/** Trainingsstatus aus der Garmin-Rohantwort (Feldname unbestätigt → null bei Unklarheit) */
export function trainingsstatusAus(raw: unknown): string | null {
  const phrase = findeFeld((raw as { trainingStatus?: unknown })?.trainingStatus, "trainingStatusFeedbackPhrase");
  if (typeof phrase !== "string") return null;
  const basis = Object.keys(STATUS_TEXT).find((k) => phrase.toUpperCase().startsWith(k));
  return basis ? STATUS_TEXT[basis] : null;
}

/** Erholungszeit in Stunden aus der Readiness-Rohantwort (`recoveryTime`, Minuten) */
export function erholungszeitAus(raw: unknown): number | null {
  const v = findeFeld((raw as { readiness?: unknown })?.readiness, "recoveryTime");
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 10_000 ? Math.round(v / 60) : null;
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

export function analysiereLeistung(inp: AnalyseInput): Leistungsanalyse {
  const wochen = Math.max(1, inp.tageBisEp / 7);

  /* ---- 1. Ausdauer ---- */
  const seit28 = inp.laeufe.filter((l) => tageZwischen(l.datum, inp.heute) <= 28);
  const laeufeProWoche = inp.laeufe.length ? Math.round((seit28.length / 4) * 10) / 10 : null;
  const kmProWoche = inp.laeufe.length
    ? Math.round((seit28.reduce((s, l) => s + (l.distanzM ?? 0), 0) / 1000 / 4) * 10) / 10
    : null;
  const laengster = inp.laeufe.length ? Math.round(Math.max(...inp.laeufe.map((l) => l.dauerS)) / 60) : null;
  const vo2 = [...inp.laeufe].reverse().find((l) => l.vo2max != null)?.vo2max ?? null;
  const ausdauerBew: Bewertung =
    inp.fuenfKmS == null ? "unbekannt" : inp.fuenfKmS <= 20 * 60 ? "gut" : inp.fuenfKmS <= 24 * 60 ? "mittel" : "kritisch";
  const ausdauerText =
    inp.fuenfKmS == null
      ? inp.laeufe.length === 0
        ? "Keine Läufe in den letzten 90 Tagen synchronisiert — Ausdauer nicht bestimmbar. Erst ein paar Läufe mit der Uhr aufzeichnen."
        : "Zu wenige zusammenhängende Laufabschnitte für eine 5-km-Schätzung (mind. 1 km am Stück nötig)."
      : `5 km flach ca. ${mmss(inp.fuenfKmS)} (Laufmodell aus ${inp.anzahlEfforts} Bestleistungs-Abschnitten der letzten 6 Wochen)${
          vo2 != null ? `, VO2max laut Uhr ${vo2}` : ""
        }.`;

  /* ---- 2. Belastung ---- */
  const { ctl, ctlVor28, acwr, tsb } = inp.fitness;
  const ctlTrend = ctl != null && ctlVor28 != null ? Math.round((ctl - ctlVor28) * 10) / 10 : null;
  const belastungBew: Bewertung =
    ctl == null ? "unbekannt" : acwr != null && acwr > 1.5 ? "kritisch" : ctl >= 35 && (acwr == null || acwr <= 1.3) ? "gut" : "mittel";
  const belastungText =
    ctl == null
      ? "Noch keine Trainingslast berechnet (Sync nötig)."
      : `Fitness (CTL) ${Math.round(ctl)}${ctlTrend != null ? `, ${ctlTrend >= 0 ? "+" : ""}${ctlTrend} in 4 Wochen` : ""}${
          acwr != null ? `, ACWR ${acwr.toFixed(2)}` : ""
        }. ${
          acwr != null && acwr > 1.5
            ? "Belastungssprung — Umfang zuerst stabilisieren."
            : ctl >= 35
              ? "Solide Grundlast: 5–6 Einheiten à 30–45 Min sind verträglich."
              : "Grundlast noch tief: Umfang schrittweise (max. +10 %/Woche) steigern."
        }`;

  /* ---- 3. Erholung ---- */
  const g7 = inp.gesundheit.filter((h) => tageZwischen(h.datum, inp.heute) < 7);
  const g28 = inp.gesundheit;
  const hrv7 = mittel(g7.map((h) => h.hrvLetzteNacht));
  const hrv28 = mittel(g28.map((h) => h.hrvLetzteNacht));
  const rhr7 = mittel(g7.map((h) => h.ruhepuls));
  const rhr28 = mittel(g28.map((h) => h.ruhepuls));
  const schlaf7 = mittel(g7.map((h) => h.schlafScore));
  const schlafH = mittel(g7.map((h) => (h.schlafDauerS != null ? h.schlafDauerS / 3600 : null)));
  const bb7 = mittel(g7.map((h) => h.bodyBatteryMax));
  const stress7 = mittel(g7.map((h) => h.stressAvg));
  const ready7 = mittel(g7.map((h) => h.trainingReadiness));
  const neuester = [...g28].sort((a, b) => b.datum.localeCompare(a.datum))[0];
  const status = neuester ? trainingsstatusAus(neuester.raw) : null;
  const erholH = neuester ? erholungszeitAus(neuester.raw) : null;
  const warnungen: string[] = [];
  if (hrv7 != null && hrv28 != null && hrv7 < hrv28 * 0.93) warnungen.push("HRV unter dem 4-Wochen-Schnitt");
  if (rhr7 != null && rhr28 != null && rhr7 > rhr28 + 3) warnungen.push("Ruhepuls erhöht");
  if (schlaf7 != null && schlaf7 < 70) warnungen.push("Schlafscore tief");
  if (schlafH != null && schlafH < 7) warnungen.push("weniger als 7 h Schlaf");
  if (bb7 != null && bb7 < 60) warnungen.push("Body Battery lädt nicht voll");
  const erholBew: Bewertung =
    g7.length === 0 ? "unbekannt" : warnungen.length >= 2 ? "kritisch" : warnungen.length === 1 ? "mittel" : "gut";
  const erholText =
    g7.length === 0
      ? "Keine Gesundheitsdaten der letzten 7 Tage — Erholung nicht bewertbar."
      : warnungen.length === 0
        ? "Erholungswerte stabil (HRV, Ruhepuls, Schlaf, Body Battery im Normalbereich)."
        : `Auffällig: ${warnungen.join(", ")}. Der Plan verteilt harte Einheiten dann später.`;

  /* ---- 4. Ausdauer-Schwächen (Marsch) ---- */
  const ausdauerSchwaechen: string[] = [];
  const marschMess = inp.benchmarks.lastlauf;
  if (marschMess) {
    const n = berechneNote("lastlauf", marschMess.wert);
    if (n < 4.5) ausdauerSchwaechen.push(`Marsch gemessen ${mmss(marschMess.wert)} → Note ${n.toFixed(1)} (sehr gut ab 32:30).`);
  } else if (inp.marschSchaetzungS != null) {
    const n = berechneNote("lastlauf", inp.marschSchaetzungS);
    ausdauerSchwaechen.push(
      `Marsch nicht gemessen. Schätzung aus dem Laufmodell + Literaturzuschlag für 20 kg und Stiefel: ca. ${mmss(inp.marschSchaetzungS)} (≈ Note ${n.toFixed(1)}) — keine Messung.`
    );
  } else {
    ausdauerSchwaechen.push("Marsch: weder Messung noch Laufmodell vorhanden — keine Einschätzung möglich.");
  }
  if (!inp.ausruestung.marschgewichtKg) {
    ausdauerSchwaechen.push("Kein Marschgewicht: Lastgewöhnung (Rucksack, Stiefel, Rumpf unter Last) fehlt im Training.");
  }
  if (laengster != null && laengster < 30) ausdauerSchwaechen.push(`Längster Lauf nur ${laengster} Min — der Marsch dauert 30–40 Min.`);
  if (laeufeProWoche != null && laeufeProWoche < 2) ausdauerSchwaechen.push(`Nur ${laeufeProWoche} Läufe pro Woche in den letzten 4 Wochen.`);

  /* ---- 5./6./7./8. Disziplinen ---- */
  const disziplinen: DisziplinAnalyse[] = (["lastlauf", "klimmzuege", "liegestuetze", "rumpf_seitlich", "rumpf_dorsal"] as DisziplinId[]).map(
    (id) => {
      const d = EP_DISZIPLINEN[id];
      const b = inp.benchmarks[id];
      const note = b ? berechneNote(id, b.wert) : null;
      let einordnung = b ? `gemessen am ${b.datum}` : "nicht gemessen";
      let bedarfZahl = bedarfAusNote(note);
      let trainierbar = true;
      let steigerung: DisziplinAnalyse["steigerung"] = null;

      if (id === "klimmzuege") {
        trainierbar = inp.ausruestung.klimmzugstange;
        if (!b && inp.ausgangswerte.klimmzuegeMin != null) {
          einordnung = `nicht gemessen · Selbstangabe: über ${inp.ausgangswerte.klimmzuegeMin} (5.0 ab 10)`;
        }
        if (!trainierbar) einordnung += " · ohne Stange nicht trainierbar";
      }
      if (id === "liegestuetze" && !b && inp.ausgangswerte.liegestuetzeVon != null) {
        einordnung = `nicht gemessen · Selbstangabe ${inp.ausgangswerte.liegestuetzeVon}–${inp.ausgangswerte.liegestuetzeBis} normale Liegestütze (EP-Form ist langsamer)`;
      }
      if (id === "lastlauf" && !b && inp.marschSchaetzungS != null) {
        einordnung = `nicht gemessen · Schätzung ca. ${mmss(inp.marschSchaetzungS)}`;
        bedarfZahl = bedarfAusNote(berechneNote("lastlauf", inp.marschSchaetzungS));
      }

      // Richtwerte für gut trainierte Athleten (Heuristik, konservativ):
      // Liegestütze 60 s +0.5–1 Wdh./Woche, Rumpf +3–6 s/Woche,
      // 5 km +0.3–0.8 %/Woche schneller. Gedeckelt durch das Reglement.
      if (b && id === "liegestuetze") {
        const von = Math.round(b.wert + 0.5 * wochen);
        const bis = Math.round(b.wert + 1 * wochen);
        steigerung = { von, bis, text: `${von}–${bis} Wdh. (≈ +0.5–1 pro Woche)` };
      } else if (b && (id === "rumpf_seitlich" || id === "rumpf_dorsal")) {
        const max = d.maxWert ?? Infinity;
        const von = Math.min(max, Math.round(b.wert + 3 * wochen));
        const bis = Math.min(max, Math.round(b.wert + 6 * wochen));
        steigerung = { von, bis, text: `${von}–${bis} s (≈ +3–6 s pro Woche, max. ${d.maxWert} s)` };
      } else if (id === "lastlauf") {
        const basis = b?.wert ?? inp.marschSchaetzungS;
        if (basis != null) {
          const schnell = Math.round(basis * Math.pow(1 - 0.008, wochen));
          const langsam = Math.round(basis * Math.pow(1 - 0.003, wochen));
          steigerung = {
            von: schnell,
            bis: langsam,
            text: `${mmss(schnell)}–${mmss(langsam)} (≈ 0.3–0.8 % pro Woche${b ? "" : ", Basis ist eine Schätzung"}${
              inp.ausruestung.marschgewichtKg ? "" : "; ohne Lasttraining eher am langsamen Ende"
            })`,
          };
        }
      } else if (b && id === "klimmzuege") {
        steigerung = trainierbar
          ? { von: b.wert, bis: b.wert + Math.round(0.3 * wochen), text: "Erhalt bis leichte Steigerung" }
          : { von: Math.round(b.wert * 0.85), bis: b.wert, text: "ohne Stange eher Erhalt oder leichter Rückgang" };
      }

      const bedarf: Bedarf = bedarfZahl == null ? "unbekannt" : bedarfZahl >= 0.5 ? "hoch" : bedarfZahl > 0.05 ? "mittel" : "gering";
      return {
        id,
        name: d.kurzname,
        messwert: b?.wert ?? null,
        messdatum: b?.datum ?? null,
        note,
        einordnung,
        bedarf,
        steigerung,
        trainierbar,
      };
    }
  );

  const kraftSchwaechen: string[] = [];
  for (const d of disziplinen.filter((x) => x.id !== "lastlauf")) {
    if (d.note != null && d.note < 4.5) kraftSchwaechen.push(`${d.name}: Note ${d.note.toFixed(1)} (${notenStufe(d.note)}).`);
    if (d.note == null && d.id !== "klimmzuege") kraftSchwaechen.push(`${d.name}: noch keine Messung — Benchmark-Test einplanen.`);
  }
  if (!inp.ausruestung.klimmzugstange) {
    kraftSchwaechen.push("Klimmzüge: ohne Stange keine spezifische Zugkraft-Arbeit — vor der EP möglichst einmal an einer Stange testen.");
  }

  const seit = disziplinen.find((d) => d.id === "rumpf_seitlich")!;
  const dors = disziplinen.find((d) => d.id === "rumpf_dorsal")!;
  const rumpfNoten = [seit.note, dors.note].filter((n): n is number => n != null);
  const rumpfBew: Bewertung =
    rumpfNoten.length === 0 ? "unbekannt" : Math.min(...rumpfNoten) >= 4.5 ? "gut" : Math.min(...rumpfNoten) >= 4.0 ? "mittel" : "kritisch";
  const rumpfText =
    rumpfNoten.length === 0
      ? "Rumpf seitlich und dorsal noch nicht gemessen — der Benchmark-Test misst beide im 60-bpm-Takt."
      : `Seitlich ${seit.messwert != null ? `${seit.messwert} s` : "–"}, dorsal ${dors.messwert != null ? `${dors.messwert} s` : "–"}. ${
          rumpfBew === "gut" ? "Stark — Ausdauer im Takt halten." : "Hier liegt Potenzial: Zielzeiten steigen wöchentlich."
        }`;

  const rang: Record<Bedarf, number> = { hoch: 3, unbekannt: 2, mittel: 1, gering: 0 };
  const prioritaeten = [...disziplinen]
    .filter((d) => d.trainierbar)
    .sort((a, b) => rang[b.bedarf] - rang[a.bedarf] || (a.note ?? 0) - (b.note ?? 0))
    .slice(0, 3)
    .map((d) => `${d.name}: Bedarf ${d.bedarf}${d.bedarf === "unbekannt" ? " (erst messen)" : ""}`);

  return {
    ausdauer: {
      bewertung: ausdauerBew,
      fuenfKmS: inp.fuenfKmS,
      vo2max: vo2,
      laeufeProWoche,
      kmProWoche,
      laengsterLaufMin: laengster,
      text: ausdauerText,
    },
    belastung: { bewertung: belastungBew, ctl, ctlTrend, acwr, tsb, text: belastungText },
    erholung: {
      bewertung: erholBew,
      hrvMittel7: hrv7,
      hrvMittel28: hrv28,
      ruhepulsMittel7: rhr7,
      ruhepulsMittel28: rhr28,
      schlafScore7: schlaf7,
      schlafDauer7H: schlafH,
      bodyBattery7: bb7,
      stress7,
      readiness7: ready7,
      trainingsstatus: status,
      erholungszeitH: erholH,
      text: erholText,
    },
    ausdauerSchwaechen,
    kraftSchwaechen,
    rumpf: { bewertung: rumpfBew, text: rumpfText },
    disziplinen,
    prioritaeten,
  };
}
