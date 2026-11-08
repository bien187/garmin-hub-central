/**
 * Athlet „me" — Ben. Ursprüngliche App bien187/garmin-hub („Grenadier HQ").
 *
 * Ziel: Eignungsprüfung Grenadier am 18./19.11.2026. Training mit Gym,
 * festen Gym-Tagen (Mo/Do/So), Lastläufen mit Rucksack/Weste, Klimmzugstange.
 * Phasen sind kalendarisch fix (Stand der Original-App, Taper ab 05.11.).
 */
import { definiereAthlet } from "./schema.ts";

export default definiereAthlet({
  id: "me",
  anzeigename: "Ben",
  ziel: {
    art: "ep",
    titel: "Eignungsprüfung Grenadier",
    kurz: "EP",
    datum: "2026-11-18",
    datumTag2: "2026-11-19",
    vorbereitungAb: "2026-07-13",
    regenerationTage: 3,
    rsDirektDanach: false,
  },
  profil: {
    name: "Ben",
    gewichtKg: 88,
    groesseCm: 185,
    ruhepuls: 46,
    hfMax: 197,
    wochenBudgetH: 5.5,
    lastZuschlagSproKmPro10kg: 8.5,
    stiefelMalusSproKm: 10,
    platzhalter: false,
  },
  training: {
    generator: "ep-gym",
    niveau: "sehr_fit",
    phasenModell: "fest",
    phasen: [
      {
        nr: 1,
        name: "Aerobe Basis",
        von: "2026-01-01",
        bis: "2026-08-02",
        fokus: [
          "80 % aller Läufe strikt Z2 (137–152 bpm)",
          "1× Intervalle (Z5) und 1× langer Lauf bis 80 Min. pro Woche",
          "Klimmzüge: Do schwer, WE Volumen, täglich Grease the Groove",
          "EP-Liegestütz-Technik 2×/Woche",
          "Rumpf im Sekundentakt 3×/Woche",
          "Exzentrische Bein-Konditionierung, Elektrolyte täglich",
        ],
      },
      {
        nr: 2,
        name: "Last & Hügel",
        von: "2026-08-03",
        bis: "2026-09-27",
        fokus: [
          "1 Lastlauf/Woche: Start 6–8 kg, +2 kg/Woche bis 20 kg",
          "Ab Woche 10 in Kampfstiefeln",
          "Hügel-Intervalle 8–10 × 60–90 s",
          "Klimmzüge mit Zusatzgewicht",
          "Step-ups, Ausfallschritte, Waden mit Gewichtsweste",
        ],
      },
      {
        nr: 3,
        name: "Spezifisch",
        von: "2026-09-28",
        bis: "2026-11-04",
        fokus: [
          "Lastläufe nur noch mit 20-kg-Rucksack + Stiefel, 5 km auf Zeit",
          "2 komplette Probe-EPs (alle 5 Disziplinen in EP-Reihenfolge)",
          "Schwachstellen gezielt nachschärfen",
          "Weste ≠ Rucksack-Mechanik: jetzt zwingend mit echtem Rucksack",
        ],
      },
      {
        nr: 4,
        name: "Taper",
        von: "2026-11-05",
        bis: "2026-11-19",
        fokus: [
          "05.–08.11.: Umfang −40 %, letzte Intensität am Sa 07.11.",
          "Mo 09.11. letzte schwere Beineinheit, Di 10.11. letzter Zieltempo-Lauf (max. 20 Min Z4)",
          "11.–15.11.: nur Z2 bis 30 Min flach, Klimmzüge/Liegestütze submaximal",
          "16./17.11.: Spazieren, Mobilität, frei — Schlaf, Elektrolyte, Kohlenhydrate",
          "Keine Probe-EP, kein Lastlauf, keine neuen Übungen",
        ],
      },
    ],
    trainingstage: { feste: [0, 3, 6], rumpfTag: null, flexibel: false },
    maxEinheitMin: null,
    ausruestung: { gym: true, klimmzugstange: true, erhoehung: true, gewichtsweste: true, marschgewichtKg: 20 },
    prioritaeten: [
      "Lastlauf 5 km mit 20 kg",
      "Klimmzüge",
      "Rumpf im Sekundentakt",
      "EP-Liegestütze",
      "aerobe Basis (Z2)",
    ],
    zielwerte: {
      lastlauf: {
        von: 1800,
        bis: 1980,
        beschreibung:
          "5 km mit 20-kg-Rucksack, Kampfstiefeln und Tarnanzug, Zeitlimite 40 Min. Note 5.0 bis 30:00, Ziel ≤ 33:00.",
      },
      klimmzuege: { von: 9, bis: 10, beschreibung: "Ristgriff, keine Zeitlimite, sauber ausgeführt. Ziel: 9–10 Wiederholungen." },
      liegestuetze: {
        von: 30,
        bis: 40,
        beschreibung:
          "Spezialform: Start in Bauchlage mit Händen auf dem Rücken, oben abwechselnde Handberührung. 60 Sekunden.",
      },
      rumpf_seitlich: { von: 95, bis: 110, beschreibung: "Im Sekundentakt (Metronom 60 bpm), maximal 120 s. Ziel: 95–110 s." },
      rumpf_dorsal: { von: 120, bis: 135, beschreibung: "Im Sekundentakt (Metronom 60 bpm), maximal 150 s. Ziel: 120–135 s." },
    },
    rekrutierung: null,
    ausgangswerte: null,
  },
  features: {
    demo: true,
    epModul: true,
    rsMesswerte: false,
    rennrad: false,
    radAnalyse: false,
    leistungsanalyse: false,
    ausruestungEinstellungen: false,
    wocheNachSyncNeuBewerten: false,
  },
  dashboard: { ausgeblendet: [] },
  design: {
    beschreibung: "Persönliches Trainings-HQ für die Eignungsprüfung der Schweizer Armee-Grenadiere.",
    easterEgg: null,
    akzent: null,
    uhr: "FR 265",
    hinweisHmWaden: "Höhenmeter schlagen direkt auf die Waden durch — relevant für deine Krampf-Historie ab ~1000 Hm.",
  },
  garmin: { kontoFingerprint: "5eb75f76c8627788" },
  deployment: {
    branch: "athlete/me",
    vercelProjekt: "garmin-hub",
    vercelProjektId: "prj_B5oU0uZADSuQeOSIEPiOGX4LjbA8",
    domains: ["garmin-hub.vercel.app"],
    datenbank: { anbieter: "supabase", fingerprint: "d03796b225204390" },
    migrationBeimBuild: false,
  },
});
