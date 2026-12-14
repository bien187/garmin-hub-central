/**
 * Athlet „joel" — Joël (ursprünglich bien187/garmin-hub-joel).
 *
 * Ziel: Einrücken in die Rekrutenschule als Stingersoldat am 15.02.2027.
 * KEINE benotete Prüfung → kein EP-Modul (keine Notentabelle, kein Taper,
 * keine Probe-EP). Gym-Tage Mo/Do, Rumpf-Tag Mi zuhause, 2 Läufe, 5–6 h
 * pro Woche. Phasen aus den Restwochen (Basis/Aufbau/Militärspezifisch/
 * Einrücken). Begründung: docs/athleten/JOEL.md.
 */
import { definiereAthlet } from "./schema.ts";

export default definiereAthlet({
  id: "joel",
  anzeigename: "Joël",
  ziel: {
    art: "rs",
    titel: "Rekrutenschule Stingersoldat",
    kurz: "RS",
    datum: "2027-02-15",
    datumTag2: null,
    vorbereitungAb: "2026-11-11", // Start des RS-Trainingssystems (Phase 1)
    regenerationTage: 0,
    rsDirektDanach: false,
  },
  profil: {
    name: "Joël",
    gewichtKg: 106,
    groesseCm: 188,
    ruhepuls: 60,
    hfMax: 195,
    wochenBudgetH: 5.5,
    lastZuschlagSproKmPro10kg: 8.5,
    stiefelMalusSproKm: 10,
    platzhalter: false,
    geburtsjahr: 2007,
    startGewichtKg: 106, // Gewicht am Start des RS-Trainingssystems (11.11.2026)
    zielGewichtKg: 99.9, // Zwischenziel „unter 100 kg" bis zum RS-Eintritt
  },
  training: {
    generator: "rs-gym",
    niveau: "fit",
    phasenModell: "abgeleitet",
    phasen: null,
    trainingstage: { feste: [0, 3], rumpfTag: 2, flexibel: false },
    maxEinheitMin: null,
    ausruestung: { gym: true, klimmzugstange: false, erhoehung: true, gewichtsweste: false, marschgewichtKg: 15 },
    prioritaeten: ["Rumpfkraft-Ausdauer (Globaltest 46 s)", "Cardio (Pendellauf 5:25)", "Kraft im Gym"],
    zielwerte: null,
    // Rekrutierungs-Sporttest 31.03.2026 (aus garmin-hub-joel lib/benchmarks.ts)
    rekrutierung: {
      datum: "2026-03-31",
      gewichtKg: 113,
      gesamtpunkte: 53,
      wertung: "Genügend",
      disziplinen: [
        { name: "Standweitsprung", resultat: "2.15 m", punkte: 11 },
        { name: "Medizinballstoss", resultat: "6.4 m", punkte: 14 },
        { name: "Globaltest Rumpfkraft", resultat: "46 s", punkte: 7 },
        { name: "Koordinationstest", resultat: "44.5 s", punkte: 14 },
        { name: "Pendellauf", resultat: "5:25 min", punkte: 7 },
      ],
    },
    ausgangswerte: null,
  },
  features: {
    gewicht: false, // keine Waage (Smart Weight Tracking nur bei Ben)
    demo: false,
    epModul: false,
    rsMesswerte: true,
    rsTrainingssystem: true,
    rennrad: false,
    radAnalyse: true,
    datenSeite: false,
    leistungsanalyse: false,
    ausruestungEinstellungen: false,
    wocheNachSyncNeuBewerten: false,
    wrapped: true,
  },
  dashboard: { ausgeblendet: [] },
  design: {
    untertitel: "RS-Vorbereitung · Stingersoldat",
    beschreibung: "Persönliches Trainings-HQ für die Vorbereitung auf die Rekrutenschule als Stingersoldat.",
    easterEgg: null,
    akzent: null,
    uhr: null,
    hinweisHmWaden: "Höhenmeter schlagen direkt auf die Waden durch — bei viel Hm die nächste Laufeinheit lockerer halten.",
  },
  // Body-Map: Fragebogen 14.12.2026 — 2–3 Arbeitssätze je Übung bis zum Versagen, 4–6 je Muskel
  // und Einheit (rot = „deutlicher Muskelkater", Muskelkater am 2. Tag)
  koerper: {
    referenzSaetze: 5,
    erholungTage: {
      brust: 3,
      oberer_ruecken_lat: 2,
      ruecken_mitte: 2,
      nacken_trapez: 2,
      unterer_ruecken: 1,
      schultern: 2,
      hintere_schulter: 2,
      bizeps: 3,
      trizeps: 3,
      unterarme: 2,
      bauch: 2,
      seitlicher_rumpf: 2,
      quadrizeps: 3,
      hamstrings: 2,
      gesaess: 2,
      waden: 1,
    },
  },
  garmin: { kontoFingerprint: "caa480fbe0ab843d" },
  deployment: {
    branch: "athlete/joel",
    persoenlicherBranch: null,
    vercelProjekt: "garmin-hub-joel",
    vercelProjektId: "prj_MT9dWs26ygVZqLY6iJoBL3EGLbxT",
    domains: ["garmin-hub-joel.vercel.app"],
    datenbank: { anbieter: "supabase", fingerprint: "7b3bb61a76eda570" },
    // Angleichung an das gemeinsame Schema ist eingespielt (docs/MIGRATION.md);
    // Folgemigrationen (0004, 0005 …) laufen idempotent und additiv im Build.
    migrationBeimBuild: true,
  },
});
