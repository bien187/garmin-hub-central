/**
 * Inhalt der EP-Checkliste — bewusst getrennt von der UI, damit sich
 * Punkte, Beispiele und Formulierungen an einer Stelle pflegen lassen.
 */

export interface EpChecklistItem {
  id: string;
  text: string;
  detail?: string;
}

export interface EpChecklistGruppe {
  id: string;
  titel: string;
  hinweis?: string;
  items: EpChecklistItem[];
}

export const EP_CHECKLISTE: EpChecklistGruppe[] = [
  {
    id: "vorabend",
    titel: "Am Vorabend",
    items: [
      { id: "tasche", text: "Tasche packen", detail: "Rucksack, Kampfstiefel, Tarnanzug, Handtuch, Wechselkleidung." },
      { id: "unterlagen", text: "Ausweis / Unterlagen bereitlegen", detail: "ID, Aufgebot, Anmeldeunterlagen, falls verlangt." },
      { id: "kleidung", text: "Kleidung vorbereiten", detail: "Alles flach hinlegen — keine Suche am Morgen." },
      { id: "wecker", text: "Wecker stellen", detail: "Genug Puffer für Frühstück und Anfahrt." },
      { id: "frueh-schlafen", text: "Früh schlafen", detail: "Ziel: 8–9 h im Bett, Bildschirm 30 Min vorher aus." },
      { id: "anfahrt", text: "Anfahrt prüfen", detail: "Route, ÖV/ Auto, Parkplatz und Fahrzeit inkl. Reserve." },
      {
        id: "mahlzeit",
        text: "Kohlenhydratreiche, leichte Mahlzeit",
        detail: "z. B. Reis oder Teigwaren mit Hähnchen und Gemüse; nicht schwer, nicht scharf, nichts Neues.",
      },
    ],
  },
  {
    id: "morgens",
    titel: "Morgens",
    hinweis: "Ca. 2–3 h vor dem Start essen. Nur Bewährtes — keine Experimente am Prüfungstag.",
    items: [
      {
        id: "fruehstueck",
        text: "Frühstück: leicht verdaulich, kohlenhydratbetont",
        detail: "z. B. Haferflocken mit Banane und Honig, Toast mit Marmelade, Reisbrei. Kein fettiges oder stark gewürztes Essen.",
      },
      { id: "wasser", text: "Wasser / Elektrolyte trinken", detail: "500–700 ml bis zum Start, bei Hitze mehr. Elektrolytgetränk nur, wenn erprobt." },
      { id: "kaffee", text: "Kaffee nur wie gewohnt", detail: "Kein extra Koffein — sonst unruhiger Magen und Nervosität." },
    ],
  },
  {
    id: "vor-ort",
    titel: "Vor Ort",
    items: [
      { id: "frueh-da", text: "Frühzeitig ankommen", detail: "15–20 Min Puffer einplanen." },
      { id: "anmeldung", text: "Anmeldung / Ausweis zeigen", detail: "Unterlagen griffbereit." },
      { id: "toilette", text: "Toilette aufsuchen", detail: "Vor dem Aufwärmen — nicht erst kurz vor dem Start." },
      { id: "aufwaermen", text: "Aufwärmen / Mobilisation", detail: "Locker, ohne neues Dehnen oder exzentrische Übungen." },
      { id: "wasserflasche", text: "Wasserflasche bereitstellen", detail: "An den Rand legen, wo du sie nach der Prüfung siehst." },
      { id: "snack", text: "Snack für zwischendurch", detail: "Banane oder Riegel — bewährt, leicht verdaulich, kein neues Produkt." },
      { id: "handy", text: "Handy lautlos", detail: "Keine Ablenkung, keine hektischen Nachrichten." },
      { id: "ruhe", text: "Ruhe und Atemübungen", detail: "2–3 Min ruhig atmen: 4 s ein, 6 s aus. Schultern locker lassen." },
    ],
  },
  {
    id: "ernaehrung",
    titel: "Ernährung",
    hinweis: "Konkrete, erprobte Vorschläge — am Prüfungstag nichts Ungewohntes.",
    items: [
      { id: "essen-vorabend", text: "Vorabend: Kohlenhydrate + mässig Protein", detail: "Reis/Teigwaren/Kartoffeln mit Hähnchen oder Tofu, dazu Gemüse. Nicht zu viel Fett und Ballaststoffe." },
      { id: "essen-fruehstueck", text: "Frühstück: schnelle Kohlenhydrate + etwas Eiweiss", detail: "Haferbrei mit Banane, Toast mit Honig, dazu ein Glas Milch oder Joghurt." },
      { id: "essen-snack", text: "Snack vor Ort: Banane oder Riegel", detail: "Ca. 30–45 Min vor dem Start, mit Wasser. Kein Energydrink." },
      { id: "essen-danach", text: "Nach der Prüfung: Eiweiss + Kohlenhydrate", detail: "z. B. Milchshake, Sandwich mit Käse und ein Stück Obst; dazu 500 ml Wasser." },
    ],
  },
  {
    id: "danach",
    titel: "Danach",
    items: [
      { id: "nach-essen", text: "Essen", detail: "Innerhalb von 1–2 h etwas Kohlenhydrat- und Eiweisshaltiges." },
      { id: "nach-trinken", text: "Trinken", detail: "500–750 ml Wasser oder Elektrolyte über den Nachmittag." },
      { id: "nach-erholung", text: "Kurze Erholung", detail: "Beine hoch, lockere Bewegung, früh schlafen. Keine neue harte Einheit." },
    ],
  },
];

export function alleChecklistIds(): string[] {
  return EP_CHECKLISTE.flatMap((g) => g.items.map((i) => i.id));
}
