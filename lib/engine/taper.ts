/**
 * Taper rückwärts vom festen EP-Termin.
 *
 * Die Funktion ist absichtlich rein und deterministisch: Sie bekommt die
 * Einheiten einer Woche, das Prüfungsdatum und die HF-Zonen und liefert die
 * angepasste Woche plus Begründungen. So lässt sich der Termin später an
 * einer Stelle ändern, ohne die Plan-Logik umzubauen.
 */

import { addTage, tageDiff } from "@/lib/format";
import type { HrZonenInput, PlanEinheit } from "./plan";
import { z2Lauf } from "./plan";

export interface TaperKonfiguration {
  /** Ab so vielen Tagen vor der EP sind harte Einheiten und Kraft verboten */
  letzteHarteEinheitTage: number;
  /** Letzte Tage: nur lockere Ausdauer, Mobility, kurze Läufe */
  letzteLockererTage: number;
  /** Maximale Dauer eines lockeren Laufs in der Taper-Phase (Minuten) */
  maxLockerMinuten: number;
  /** Am Vorabend höchstens so viele Minuten Bewegung */
  vorabendMaxMinuten: number;
  /** Ruhetage nach der Prüfung */
  regenerationTage: number;
}

export const TAPER_KONFIG: TaperKonfiguration = {
  letzteHarteEinheitTage: 7,
  letzteLockererTage: 4,
  maxLockerMinuten: 30,
  vorabendMaxMinuten: 30,
  regenerationTage: 2,
};

const HARTE_TYPEN = [
  "intervalle",
  "huegel_intervalle",
  "lastlauf",
  "langer_lauf",
  "probe_ep",
];

const KRAFT_TYPEN = ["kraft", "klimmzuege", "liegestuetze", "rumpf", "gtg"];

const LAUF_TYPEN = [...HARTE_TYPEN, "lauf_z2"];

function istHart(typ: string): boolean {
  return HARTE_TYPEN.includes(typ);
}

function istKraft(typ: string): boolean {
  return KRAFT_TYPEN.includes(typ);
}

function istLauf(typ: string): boolean {
  return LAUF_TYPEN.includes(typ);
}

function minutenAusTitel(titel: string, standard: number): number {
  const m = titel.match(/(\d{2,3})\s*min/i);
  const wert = m ? parseInt(m[1], 10) : NaN;
  return Number.isFinite(wert) ? wert : standard;
}

export interface TaperErgebnis {
  einheiten: PlanEinheit[];
  hinweise: string[];
}

export type TaperEinheit = PlanEinheit & { id?: string };

/**
 * Wendet den Taper auf alle Einheiten einer Woche an. Einheiten ausserhalb
 * des Taper-Fensters bleiben unverändert. Liegt die EP im übergebenen
 * Zeitfenster, wird sie als fixe Einheit eingesetzt (auch wenn für den Tag
 * noch nichts geplant war).
 */
export function wendeTaperAn(
  einheiten: TaperEinheit[],
  epDatum: string,
  zonen: HrZonenInput,
  konfig: TaperKonfiguration = TAPER_KONFIG
): TaperErgebnis {
  const hinweise: string[] = [];
  const proTag = new Map<string, TaperEinheit[]>();
  for (const e of einheiten) {
    const liste = proTag.get(e.datum) ?? [];
    liste.push(e);
    proTag.set(e.datum, liste);
  }

  const daten = [...proTag.keys()].sort();

  // Die EP selbst nur einsetzen, wenn sie im übergebenen Zeitfenster liegt.
  // Sonst würde jede Wochengenerierung einen EP-Eintrag weit in der Zukunft
  // anlegen. Regenerationstage folgen direkt nach der EP.
  const epImFenster =
    daten.length > 0 && epDatum >= daten[0] && epDatum <= daten[daten.length - 1];
  if (epImFenster) {
    if (!proTag.has(epDatum)) proTag.set(epDatum, []);
    for (let i = 1; i <= konfig.regenerationTage; i++) {
      const d = addTage(epDatum, i);
      if (!proTag.has(d)) proTag.set(d, []);
    }
  }

  const ergebnis: TaperEinheit[] = [];
  const alleDaten = [...proTag.keys()].sort();

  for (const datum of alleDaten) {
    const tagEinheiten = proTag.get(datum) ?? [];
    const tageBisEp = tageDiff(datum, epDatum); // positiv = vor der EP
    const tageNachEp = tageDiff(epDatum, datum); // positiv = nach der EP

    /* EP-Tag: kein Training, nur der fixe Termin. */
    if (datum === epDatum) {
      const bestehendeEp = tagEinheiten.find((e) => e.typ === "ep_pruefung");
      ergebnis.push({
        ...(bestehendeEp ?? {}),
        id: bestehendeEp?.id,
        datum,
        typ: "ep_pruefung",
        titel: "EP (Prüfung)",
        beschreibung:
          "Fixer Prüfungstermin. Kein Training davor — höchstens leichtes Aufwärmen. Checkliste im Eintrag öffnen.",
        erwarteterTrimp: 0,
        anpassungsGrund: "EP-Tag: kein Training, keine Zusatzbelastung.",
      });
      continue;
    }

    /* 1–2 Tage nach der EP: Regeneration. */
    if (tageNachEp > 0 && tageNachEp <= konfig.regenerationTage) {
      ergebnis.push({
        id: tagEinheiten[0]?.id,
        datum,
        typ: "ruhe",
        titel: `Regeneration nach EP (Tag ${tageNachEp})`,
        beschreibung:
          "Beine hoch, locker bewegen, viel trinken und essen. Kein Training, keine neuen Reize.",
        erwarteterTrimp: 0,
        anpassungsGrund: "Nach der EP: 1–2 Tage Regeneration vor dem Wiedereinstieg.",
      });
      continue;
    }

    /* Tag vor der EP: frei oder maximal 20–30 Min sehr locker/Mobility. */
    if (tageBisEp === 1) {
      ergebnis.push({
        id: tagEinheiten[0]?.id,
        datum,
        typ: "ruhe",
        titel: "EP-Vorabend: Ruhe / Mobility",
        beschreibung: `Komplett frei oder maximal ${konfig.vorabendMaxMinuten} Min sehr locker (Mobility, Spazieren, leichtes Dehnen). Nichts Neues, keine exzentrische Belastung.`,
        erwarteterTrimp: 0,
        anpassungsGrund: "Taper: Beine schonen — morgen ist die EP.",
      });
      hinweise.push("EP-Vorabend: komplett frei oder nur 20–30 Min sehr locker/Mobility.");
      continue;
    }

    /* Letzte 3–4 Tage: nur lockere Ausdauer, Mobility, kurze Läufe. */
    if (tageBisEp > 1 && tageBisEp <= konfig.letzteLockererTage) {
      const ersetzt = lockererTag(
        tagEinheiten,
        datum,
        Math.min(30, Math.max(20, konfig.maxLockerMinuten)),
        zonen,
        "Taper: keine neuen Reize — nur locker, keine exzentrische Belastung."
      );
      if (ersetzt) ergebnis.push(ersetzt);
      continue;
    }

    /* Letzte 7 Tage: keine harten Einheiten, keine schwere Kraft. */
    if (tageBisEp > 0 && tageBisEp <= konfig.letzteHarteEinheitTage) {
      const angepasst = ohneHarteReize(tagEinheiten, datum, zonen, konfig);
      ergebnis.push(...angepasst);
      continue;
    }

    /* Alles ausserhalb des Taper-Fensters bleibt unverändert. */
    ergebnis.push(...tagEinheiten);
  }

  if (hinweise.length === 0) {
    hinweise.push(
      "Taper aktiv: letzte harte Einheit und Kraft spätestens 7 Tage vor der EP."
    );
  }

  return { einheiten: ergebnis.sort((a, b) => a.datum.localeCompare(b.datum)), hinweise };
}

/** Ein einziger kurzer Lockerlauf (oder Mobility, wenn nur Kraft geplant war). */
function lockererTag(
  einheiten: TaperEinheit[],
  datum: string,
  minuten: number,
  zonen: HrZonenInput,
  grund: string
): TaperEinheit | null {
  if (einheiten.length === 0) return null;
  const lauf = einheiten.find((e) => istLauf(e.typ));
  if (lauf) {
    const min = Math.min(minuten, Math.max(20, minutenAusTitel(lauf.titel, minuten)));
    const titel = `Taper: Lockerer Lauf ${min} Min`;
    return {
      id: lauf.id,
      datum,
      typ: "lauf_z2",
      titel,
      beschreibung:
        "Sehr locker, nur Z2, keine Steigerungen und kein Bergablaufen. Beine frisch halten.",
      struktur: z2Lauf(min, zonen, titel),
      erwarteterTrimp: Math.round(min * 1.05),
      anpassungsGrund: grund,
    };
  }

  const erstes = einheiten[0];
  return {
    id: erstes?.id,
    datum,
    typ: "ruhe",
    titel: "Taper: Mobility & Dehnen 20 Min",
    beschreibung:
      "Keine Kraft, keine neuen Übungen. Nur lockere Mobilität, Dehnen und Spazieren.",
    erwarteterTrimp: 0,
    anpassungsGrund: "Taper: keine neuen Reize und keine exzentrische Belastung.",
  };
}

/** Tage 5–7 vor der EP: Harte Läufe und Kraft werden entschärft/entfernt. */
function ohneHarteReize(
  einheiten: TaperEinheit[],
  datum: string,
  zonen: HrZonenInput,
  konfig: TaperKonfiguration
): TaperEinheit[] {
  if (einheiten.length === 0) return [];

  const hatLauf = einheiten.some((e) => istLauf(e.typ));
  const hatHart = einheiten.some((e) => istHart(e.typ));
  const hatKraft = einheiten.some((e) => istKraft(e.typ));

  // Ein kurzer Lockerlauf ersetzt die harte Einheit; die Kraft fällt weg.
  if (hatLauf || hatHart) {
    const lauf = einheiten.find((e) => istLauf(e.typ));
    const min = Math.min(
      konfig.maxLockerMinuten,
      Math.max(20, minutenAusTitel(lauf?.titel ?? "", 30))
    );
    const titel = `Taper: Lockerer Lauf ${min} Min`;
    const ersatz: TaperEinheit = {
      id: lauf?.id ?? einheiten[0]?.id,
      datum,
      typ: "lauf_z2",
      titel,
      beschreibung:
        "Locker in Z2, ohne harte Abschnitte. Kein Bergablaufen, keine neuen Übungen.",
      struktur: z2Lauf(min, zonen, titel),
      erwarteterTrimp: Math.round(min * 1.05),
      anpassungsGrund: "Taper: letzte harte Einheit liegt mindestens 7 Tage vor der EP.",
    };
    return [ersatz];
  }

  // Reine Kraft-/Rumpftage werden zu Mobility — die letzte Krafteinheit
  // soll spätestens eine Woche vor der Prüfung stattfinden.
  if (hatKraft) {
    return [
      {
        id: einheiten[0]?.id,
        datum,
        typ: "ruhe",
        titel: "Taper: Keine schwere Kraft",
        beschreibung:
          "Kraft pausiert. Stattdessen lockere Mobilität, Dehnen oder Spazieren.",
        erwarteterTrimp: 0,
        anpassungsGrund: "Taper: letzte Krafteinheit spätestens 7 Tage vor der EP.",
      },
    ];
  }

  return einheiten;
}
