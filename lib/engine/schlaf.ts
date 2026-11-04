/**
 * Schlafanalyse — pure, deterministisch und ohne erfundene Werte.
 *
 * Die Funktion arbeitet nur mit dem, was tatsächlich in der Datenbank
 * steht. Fehlt ein Feld, bleibt es `null`; die UI kennzeichnet es dann als
 * nicht verfügbar.
 */

import { addTage, tageDiff } from "@/lib/format";

export type SchlafPhaseId = "wach" | "leicht" | "tief" | "rem";

export interface SchlafSegmentRoh {
  von: string | number;
  bis: string | number;
  phase: SchlafPhaseId;
}

export interface SchlafHrPunktRoh {
  t: string | number;
  hr: number;
}

export interface SchlafRoh {
  datum: string;
  dauerS: number | null;
  tiefS: number | null;
  leichtS: number | null;
  remS: number | null;
  wachS: number | null;
  einschlafZeit: string | null;
  aufwachZeit: string | null;
  score: number | null;
  hrv: number | null;
  ruheHr: number | null;
  atemfrequenz: number | null;
  spo2: number | null;
  phasenSegmente: SchlafSegmentRoh[];
  hrVerlauf: SchlafHrPunktRoh[];
}

export interface SchlafHistorieZeile {
  datum: string;
  dauerS: number | null;
  score: number | null;
  hrv: number | null;
  ruheHr: number | null;
}

export interface SchlafSegment {
  von: number; // epoch ms
  bis: number;
  phase: SchlafPhaseId;
}

export interface SchlafHrPunkt {
  t: number;
  hr: number;
}

export interface SchlafPhase {
  id: SchlafPhaseId;
  label: string;
  dauerS: number | null;
  prozent: number | null;
}

export interface SchlafVergleich {
  key: "dauer" | "score" | "hrv" | "ruheHr";
  label: string;
  einheit: string;
  aktuell: number | null;
  avg7: number | null;
  avg30: number | null;
  delta7: number | null;
  delta30: number | null;
}

export interface SchlafAnalyse {
  datum: string;
  dauerS: number | null;
  bettzeitS: number | null;
  einschlafZeit: string | null;
  aufwachZeit: string | null;
  effizienz: number | null;
  score: number | null;
  scoreQuelle: "garmin" | "eigene" | null;
  phasen: SchlafPhase[];
  hypnogramm: SchlafSegment[];
  hrVerlauf: SchlafHrPunkt[];
  ruheHr: number | null;
  hrv: number | null;
  atemfrequenz: number | null;
  spo2: number | null;
  vergleiche: SchlafVergleich[];
  fazit: string;
  empfehlungen: string[];
  fehlendeFelder: string[];
  epTage: number | null;
}

const PHASE_LABEL: Record<SchlafPhaseId, string> = {
  wach: "Wach",
  leicht: "Leichtschlaf",
  tief: "Tiefschlaf",
  rem: "REM",
};

function zahl(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;
}

function zeitMs(v: string | number | null | undefined): number | null {
  if (v == null) return null;
  const ms = typeof v === "number" ? v : new Date(v).getTime();
  return Number.isFinite(ms) ? ms : null;
}

function mittel(werte: (number | null | undefined)[]): number | null {
  const gueltig = werte.filter((v): v is number => v != null && Number.isFinite(v));
  if (gueltig.length === 0) return null;
  return gueltig.reduce((s, v) => s + v, 0) / gueltig.length;
}

function gerundet(v: number | null, dezimal = 0): number | null {
  if (v == null) return null;
  const f = 10 ** dezimal;
  return Math.round(v * f) / f;
}

/** Eigene, transparente Bewertung — nur falls Garmin keinen Score liefert. */
export function eigeneSchlafbewertung(input: {
  dauerS: number | null;
  effizienz: number | null;
  tiefProzent: number | null;
  remProzent: number | null;
}): number | null {
  if (input.dauerS == null) return null;
  const stunden = input.dauerS / 3600;
  let punkte = 0;
  let gewicht = 0;

  const dauerNote =
    stunden >= 8 ? 100 : stunden >= 7 ? 82 : stunden >= 6 ? 62 : stunden >= 5 ? 42 : 22;
  punkte += dauerNote * 0.45;
  gewicht += 0.45;

  if (input.effizienz != null) {
    const effNote =
      input.effizienz >= 90
        ? 100
        : input.effizienz >= 85
          ? 82
          : input.effizienz >= 80
            ? 62
            : 40;
    punkte += effNote * 0.25;
    gewicht += 0.25;
  }

  if (input.tiefProzent != null) {
    const tiefNote =
      input.tiefProzent >= 15 && input.tiefProzent <= 25
        ? 100
        : input.tiefProzent >= 10
          ? 75
          : 45;
    punkte += tiefNote * 0.18;
    gewicht += 0.18;
  }

  if (input.remProzent != null) {
    const remNote =
      input.remProzent >= 18 && input.remProzent <= 28
        ? 100
        : input.remProzent >= 12
          ? 72
          : 45;
    punkte += remNote * 0.12;
    gewicht += 0.12;
  }

  return gewicht > 0 ? Math.round(punkte / gewicht) : null;
}

export function analysiereSchlaf(
  roh: SchlafRoh,
  historie: SchlafHistorieZeile[],
  epDatum: string,
  heute: string
): SchlafAnalyse {
  const einschlafMs = zeitMs(roh.einschlafZeit);
  const aufwachMs = zeitMs(roh.aufwachZeit);
  const bettzeitS =
    einschlafMs != null && aufwachMs != null && aufwachMs > einschlafMs
      ? (aufwachMs - einschlafMs) / 1000
      : null;

  const dauerS = zahl(roh.dauerS);
  const tiefS = zahl(roh.tiefS);
  const remS = zahl(roh.remS);
  let leichtS = zahl(roh.leichtS);
  const wachS = zahl(roh.wachS);

  // Nur wenn Leichtschlaf nicht explizit gespeichert ist, aber Dauer,
  // Tiefschlaf und REM bekannt sind, lässt er sich sauber ableiten.
  if (leichtS == null && dauerS != null && tiefS != null && remS != null) {
    const rest = dauerS - tiefS - remS;
    if (rest > 0) leichtS = rest;
  }

  const phasenSumme = [tiefS, leichtS, remS, wachS]
    .filter((v): v is number => v != null)
    .reduce((s, v) => s + v, 0);
  const phase = (id: SchlafPhaseId, dauer: number | null): SchlafPhase => ({
    id,
    label: PHASE_LABEL[id],
    dauerS: dauer,
    prozent:
      dauer != null && phasenSumme > 0 ? Math.round((dauer / phasenSumme) * 1000) / 10 : null,
  });
  const phasen = [
    phase("tief", tiefS),
    phase("leicht", leichtS),
    phase("rem", remS),
    phase("wach", wachS),
  ];

  const effizienz =
    dauerS != null && bettzeitS != null && bettzeitS > 0
      ? Math.round((dauerS / bettzeitS) * 1000) / 10
      : dauerS != null && wachS != null && dauerS + wachS > 0
        ? Math.round((dauerS / (dauerS + wachS)) * 1000) / 10
        : null;

  const scoreGarmin = zahl(roh.score);
  const scoreEigene = eigeneSchlafbewertung({
    dauerS,
    effizienz,
    tiefProzent: phasen.find((p) => p.id === "tief")?.prozent ?? null,
    remProzent: phasen.find((p) => p.id === "rem")?.prozent ?? null,
  });
  const score = scoreGarmin ?? scoreEigene;
  const scoreQuelle = scoreGarmin != null ? "garmin" : scoreEigene != null ? "eigene" : null;

  const hypnogramm: SchlafSegment[] = roh.phasenSegmente
    .map((s) => {
      const von = zeitMs(s.von);
      const bis = zeitMs(s.bis);
      return von != null && bis != null && bis > von
        ? { von, bis, phase: s.phase }
        : null;
    })
    .filter((s): s is SchlafSegment => s != null)
    .sort((a, b) => a.von - b.von);

  const hrVerlauf: SchlafHrPunkt[] = roh.hrVerlauf
    .map((p) => {
      const t = zeitMs(p.t);
      return t != null && p.hr > 0 && p.hr < 250 ? { t, hr: Math.round(p.hr) } : null;
    })
    .filter((p): p is SchlafHrPunkt => p != null)
    .sort((a, b) => a.t - b.t);

  const relevanteHistorie = historie.filter((h) => h.datum !== roh.datum);
  const imFenster = (tage: number) =>
    relevanteHistorie.filter(
      (h) => tageDiff(h.datum, roh.datum) > 0 && tageDiff(h.datum, roh.datum) <= tage
    );
  const fenster7 = imFenster(7);
  const fenster30 = imFenster(30);

  const vergleich = (
    key: SchlafVergleich["key"],
    label: string,
    einheit: string,
    aktuell: number | null,
    feld: (h: SchlafHistorieZeile) => number | null
  ): SchlafVergleich => {
    const avg7 = mittel(fenster7.map(feld));
    const avg30 = mittel(fenster30.map(feld));
    return {
      key,
      label,
      einheit,
      aktuell: gerundet(aktuell, key === "dauer" ? 0 : key === "hrv" ? 0 : 0),
      avg7: gerundet(avg7, key === "dauer" ? 0 : 0),
      avg30: gerundet(avg30, key === "dauer" ? 0 : 0),
      delta7: aktuell != null && avg7 != null ? gerundet(aktuell - avg7, 0) : null,
      delta30: aktuell != null && avg30 != null ? gerundet(aktuell - avg30, 0) : null,
    };
  };

  const vergleiche: SchlafVergleich[] = [
    vergleich("dauer", "Schlafdauer", "h", dauerS, (h) => h.dauerS),
    vergleich("score", "Schlaf-Score", "Pkt.", score, (h) => h.score),
    vergleich("hrv", "HRV", "ms", roh.hrv, (h) => h.hrv),
    vergleich("ruheHr", "Ruhe-HF", "bpm", roh.ruheHr, (h) => h.ruheHr),
  ];

  const epTage = tageDiff(heute, epDatum);
  const fehlendeFelder: string[] = [];
  if (dauerS == null) fehlendeFelder.push("Schlafdauer");
  if (einschlafMs == null || aufwachMs == null) fehlendeFelder.push("Einschlaf-/Aufwachzeit");
  if (effizienz == null) fehlendeFelder.push("Schlafeffizienz");
  if (phasen.every((p) => p.dauerS == null)) fehlendeFelder.push("Schlafphasen");
  if (hypnogramm.length === 0) fehlendeFelder.push("Hypnogramm");
  if (hrVerlauf.length === 0) fehlendeFelder.push("HF-Verlauf in der Nacht");
  if (roh.hrv == null) fehlendeFelder.push("HRV");
  if (roh.atemfrequenz == null) fehlendeFelder.push("Atemfrequenz");
  if (roh.spo2 == null) fehlendeFelder.push("SpO2");

  const fazit = schlafFazit({ dauerS, score, effizienz, epTage });
  const empfehlungen = schlafEmpfehlungen({
    dauerS,
    score,
    effizienz,
    tiefProzent: phasen.find((p) => p.id === "tief")?.prozent ?? null,
    remProzent: phasen.find((p) => p.id === "rem")?.prozent ?? null,
    hrv: roh.hrv,
    hrvAvg7: vergleiche.find((v) => v.key === "hrv")?.avg7 ?? null,
    ruheHr: roh.ruheHr,
    ruheHrAvg7: vergleiche.find((v) => v.key === "ruheHr")?.avg7 ?? null,
    epTage,
  });

  return {
    datum: roh.datum,
    dauerS,
    bettzeitS,
    einschlafZeit: roh.einschlafZeit,
    aufwachZeit: roh.aufwachZeit,
    effizienz,
    score,
    scoreQuelle,
    phasen,
    hypnogramm,
    hrVerlauf,
    ruheHr: roh.ruheHr,
    hrv: roh.hrv,
    atemfrequenz: roh.atemfrequenz,
    spo2: roh.spo2,
    vergleiche,
    fazit,
    empfehlungen,
    fehlendeFelder,
    epTage: epTage >= 0 ? epTage : null,
  };
}

function schlafFazit(input: {
  dauerS: number | null;
  score: number | null;
  effizienz: number | null;
  epTage: number | null;
}): string {
  if (input.dauerS == null && input.score == null) {
    return "Für die letzte Nacht liegen noch keine auswertbaren Schlafdaten vor. Synchronisiere, sobald die Uhr die Nacht übertragen hat.";
  }
  const stunden = input.dauerS != null ? Math.round((input.dauerS / 3600) * 10) / 10 : null;
  let text: string;
  if (input.score != null && input.score >= 80) {
    text = `Erholsame Nacht${stunden != null ? ` mit ${stunden} h Schlaf` : ""}. Die Erholung passt — das Training kann wie geplant laufen.`;
  } else if (input.score != null && input.score >= 65) {
    text = `Solide Nacht${stunden != null ? ` mit ${stunden} h Schlaf` : ""}. Für eine harte Einheit reicht es, wenn Readiness und Beine mitspielen.`;
  } else if (input.score != null) {
    text = `Die Nacht war eher flach${stunden != null ? ` (${stunden} h)` : ""}. Heute lieber locker bleiben und die nächste harte Einheit verschieben.`;
  } else {
    text = `Schlafdauer erfasst${stunden != null ? `: ${stunden} h` : ""}. Ein Schlaf-Score fehlt in der Quelle.`;
  }
  if (input.effizienz != null && input.effizienz < 85) {
    text += ` Die Schlafeffizienz liegt bei ${Math.round(input.effizienz)} % — mehr Zeit im Bett heisst nicht automatisch mehr Erholung.`;
  }
  if (input.epTage != null && input.epTage <= 14) {
    text += ` Noch ${input.epTage} Tage bis zur EP: Schlaf ist jetzt Teil des Tapers.`;
  }
  return text;
}

function schlafEmpfehlungen(input: {
  dauerS: number | null;
  score: number | null;
  effizienz: number | null;
  tiefProzent: number | null;
  remProzent: number | null;
  hrv: number | null;
  hrvAvg7: number | null;
  ruheHr: number | null;
  ruheHrAvg7: number | null;
  epTage: number | null;
}): string[] {
  const out: string[] = [];
  const stunden = input.dauerS != null ? input.dauerS / 3600 : null;

  if (stunden != null && stunden < 7) {
    out.push(
      "Schlafdefizit abbauen: heute 30–60 Min früher ins Bett und am Wochenende keine Nachhol-Orgie, sondern gleichmässige Zeiten."
    );
  }
  if (input.effizienz != null && input.effizienz < 85) {
    out.push(
      "Schlafumgebung optimieren: kühles, dunkles Zimmer, kein Bildschirm 30 Min vor dem Schlafen, abends keine schweren Mahlzeiten."
    );
  }
  if (input.tiefProzent != null && input.tiefProzent < 12) {
    out.push(
      "Tiefschlaf fördern: Alkohol und spätes Koffein weglassen, abends locker dehnen und die Schlafenszeit konstant halten."
    );
  }
  if (input.remProzent != null && input.remProzent < 15) {
    out.push(
      "REM-Schlaf schützen: unregelmässige Schlafzeiten und Stress am Abend reduzieren; keine harten Einheiten direkt vor dem Schlafen."
    );
  }
  if (
    input.hrv != null &&
    input.hrvAvg7 != null &&
    input.hrv < input.hrvAvg7 * 0.9
  ) {
    out.push(
      `HRV unter dem 7-Tage-Schnitt (${Math.round(input.hrv)} vs. ${Math.round(input.hrvAvg7)} ms): heute keine harte Einheit, nur Z2 oder Ruhetag.`
    );
  }
  if (
    input.ruheHr != null &&
    input.ruheHrAvg7 != null &&
    input.ruheHr > input.ruheHrAvg7 + 3
  ) {
    out.push(
      `Ruhe-HF erhöht (${Math.round(input.ruheHr)} statt ${Math.round(input.ruheHrAvg7)} bpm): Erholung priorisieren und die Intensität im Taper nicht erhöhen.`
    );
  }
  if (input.epTage != null && input.epTage <= 10) {
    out.push(
      "Taper-Erinnerung: letzte harte Einheit und Kraft spätestens 7 Tage vor der EP; in den letzten 3–4 Tagen nur lockere Läufe, Mobility und Dehnen."
    );
  }
  if (input.epTage != null && input.epTage <= 3) {
    out.push(
      "EP-Checkliste nutzen: Tasche, Unterlagen, Wecker und kohlenhydratreiches Frühstück am Vorabend vorbereiten — nichts Neues am Prüfungstag."
    );
  }
  if (out.length === 0) {
    out.push(
      "Beibehalten: feste Schlafenszeiten, ausreichend trinken und den Schlaf in der Taper-Phase nicht durch neue Reize stören."
    );
    out.push(
      "Am Prüfungstag ca. 2–3 h vor dem Start leicht und kohlenhydratbetont frühstücken; Kaffee nur wie gewohnt."
    );
  }
  return out.slice(0, 3);
}

/** Nur für Tests/Anzeige: 7-Tage-Fenster relativ zum Datum. */
export function fensterVon(datum: string, tage: number): string {
  return addTage(datum, -tage);
}
