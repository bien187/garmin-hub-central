/**
 * Athlet „me" — Ben. Ursprüngliche App bien187/garmin-hub.
 *
 * Seit 20.11.2026 „Personal Fitness & Running Performance" (die EP vom
 * 18./19.11. ist absolviert): Laufleistung, Ausdauer und allgemeine Fitness.
 * Fester Wochenrhythmus in 4-Wochen-Blöcken ab 23.11.2026 (Generator
 * fitness-block), Smart Weight Tracking mit der Garmin-Waage.
 */
import { definiereAthlet } from "./schema.ts";

export default definiereAthlet({
  id: "me",
  anzeigename: "Ben",
  ziel: {
    art: "fitness",
    titel: "Personal Fitness & Running Performance",
    kurz: "Fitness",
    datum: null,
    datumTag2: null,
    vorbereitungAb: "2026-11-23",
    regenerationTage: 0,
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
    geburtsjahr: null,
    startGewichtKg: null,
    zielGewichtKg: null,
  },
  training: {
    generator: "fitness-block",
    niveau: "sehr_fit",
    phasenModell: "keine",
    phasen: null,
    // Mo/Do Gym, Di Intervalle, Mi Zone 2, Fr Ruhe, Sa/So frei (Rhythmus im Generator)
    trainingstage: { feste: [0, 3], rumpfTag: null, flexibel: false },
    maxEinheitMin: null,
    ausruestung: { gym: true, klimmzugstange: true, erhoehung: true, gewichtsweste: true, marschgewichtKg: 20 },
    prioritaeten: [
      "Laufleistung (Aerobic Performance, Intervalle)",
      "Ausdauer (Zone 2, langer Lauf)",
      "allgemeine Fitness (Gym 2× pro Woche)",
    ],
    zielwerte: null,
    rekrutierung: null,
    ausgangswerte: null,
  },
  features: {
    gewicht: true,
    demo: true,
    epModul: false,
    rsMesswerte: false,
    rsTrainingssystem: false,
    rennrad: false,
    radAnalyse: false,
    datenSeite: false,
    leistungsanalyse: false,
    ausruestungEinstellungen: false,
    wocheNachSyncNeuBewerten: false,
    // Gym-Bereich: persönliche Erweiterung auf der Branch `ben` (docs/GYM.md)
    gym: true,
  },
  dashboard: { ausgeblendet: [] },
  design: {
    untertitel: "Personal Fitness & Running Performance",
    beschreibung:
      "Personal Fitness & Running Performance — dein persönliches Fitness-Cockpit mit Garmin-Daten, Trainingsplan und Fortschritt.",
    easterEgg: null,
    akzent: null,
    uhr: "FR 265",
    hinweisHmWaden: "Höhenmeter schlagen direkt auf die Waden durch — relevant für deine Krampf-Historie ab ~1000 Hm.",
  },
  garmin: { kontoFingerprint: "5eb75f76c8627788" },
  deployment: {
    branch: "athlete/me",
    // Produktion baut `ben` (= athlete/me + Gym-Bereich); athlete/me bleibt als Basis
    persoenlicherBranch: "ben",
    vercelProjekt: "garmin-hub",
    vercelProjektId: "prj_B5oU0uZADSuQeOSIEPiOGX4LjbA8",
    domains: ["garmin-hub.vercel.app"],
    datenbank: { anbieter: "supabase", fingerprint: "d03796b225204390" },
    // Folgemigrationen der gemeinsamen Codebasis (0004, 0005 …: nur leere
    // Tabellen/Spalten mit Default) laufen idempotent im Build.
    migrationBeimBuild: true,
  },
});
