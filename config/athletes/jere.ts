/**
 * Athlet „jere" — Jere-Edition (ursprünglich bien187/garmin-hub-jere).
 *
 * Ziel: Eignungsprüfung am Do 14. / Fr 15.01.2027. Nur Körpergewicht, keine
 * festen Trainingstage (Zeitfenster pro Tag), jede Einheit ≤ 45 Min,
 * Rennrad an seinen üblichen Tagen. Begründung aller Abweichungen:
 * docs/athleten/JERE.md.
 */
import { definiereAthlet } from "./schema.ts";

export default definiereAthlet({
  id: "jere",
  anzeigename: "Jere",
  ziel: {
    art: "ep",
    titel: "Eignungsprüfung Grenadier",
    kurz: "EP",
    datum: "2027-01-14",
    datumTag2: "2027-01-15",
    vorbereitungAb: "2026-11-09",
    regenerationTage: 2,
    rsDirektDanach: true,
  },
  profil: {
    // Neutrale Platzhalter, bis Jere sie in den Einstellungen bestätigt
    name: "Jere",
    gewichtKg: 75,
    groesseCm: 180,
    ruhepuls: 60,
    hfMax: 195,
    wochenBudgetH: 7, // Rennrad-Schwerpunkt (seit 08.11.2026)
    lastZuschlagSproKmPro10kg: 8.5,
    stiefelMalusSproKm: 10,
    platzhalter: true,
    geburtsjahr: null,
    startGewichtKg: null,
    zielGewichtKg: null,
  },
  training: {
    generator: "ep-bodyweight",
    niveau: "sehr_fit",
    phasenModell: "abgeleitet",
    phasen: null,
    trainingstage: { feste: [], rumpfTag: null, flexibel: true },
    maxEinheitMin: 45,
    ausruestung: { gym: false, klimmzugstange: false, erhoehung: false, gewichtsweste: false, marschgewichtKg: null },
    prioritaeten: [
      "Prioritäten aus den EP-Noten der letzten Messungen (fehlende Werte = mittlerer Bedarf)",
      "EP-Liegestütze",
      "Rumpf seitlich/dorsal im Sekundentakt",
      "5 km Zieltempo",
    ],
    zielwerte: {
      lastlauf: {
        von: 1800,
        bis: 1950,
        beschreibung:
          "5 km mit 20-kg-Rucksack (Einheitsgewicht), Ordonnanzstiefeln und Tarnanzug, hauptsächlich Strassen, leichte Höhenunterschiede, Zeitlimite 40 Min. Note 5.0 bis 30:00, Ziel ≤ 32:30.",
      },
      klimmzuege: {
        von: 10,
        bis: 15,
        beschreibung:
          "Ristgriff, aus gestreckten Armen bis Kinn auf Stangenhöhe, langsam ablassen, keine Zeitlimite. Note 5.0 ab 10 Wiederholungen.",
      },
      liegestuetze: {
        von: 35,
        bis: 40,
        beschreibung:
          "Spezialform: Start in Bauchlage mit Händen auf dem Rücken, oben abwechselnde Handberührung. 60 Sekunden. Note 5.0 ab 35.",
      },
      rumpf_seitlich: {
        von: 110,
        bis: 120,
        beschreibung: "Hüfte im Sekundentakt heben und senken (Metronom 60 bpm), maximal 120 s. Ziel: 120 s (Note 5.0).",
      },
      rumpf_dorsal: {
        von: 135,
        bis: 150,
        beschreibung: "Oberkörper im Sekundentakt senken und heben (Metronom 60 bpm), maximal 150 s. Ziel: 150 s (Note 5.0).",
      },
    },
    rekrutierung: null,
    ausgangswerte: {
      klimmzuegeMin: 15,
      liegestuetzeVon: 30,
      liegestuetzeBis: 40,
      quelle: "Selbstangabe beim Projektstart (nicht gemessen)",
    },
  },
  features: {
    gewicht: false, // keine Waage (Smart Weight Tracking nur bei Ben)
    demo: false,
    epModul: true,
    rsMesswerte: false,
    rsTrainingssystem: false,
    rennrad: true,
    radAnalyse: true,
    datenSeite: true,
    leistungsanalyse: true,
    ausruestungEinstellungen: true,
    wocheNachSyncNeuBewerten: true,
    wrapped: true,
  },
  dashboard: { ausgeblendet: [] },
  design: {
    untertitel: "EP-Vorbereitung · Grenadier",
    beschreibung: "Jeres persönliches Trainings-HQ für die Eignungsprüfung der Schweizer Armee (14./15. Januar 2027).",
    easterEgg: "Jere du Sigma",
    akzent: null,
    uhr: null,
    hinweisHmWaden: "Höhenmeter schlagen direkt auf die Waden durch — bei viel Hm die nächste Laufeinheit lockerer halten.",
  },
  // Jeres Zugangsdaten liegen nur als Sensitive-Variablen in Vercel: Fingerprints
  // aus dem ersten Build-Log übernehmen (der Guard gibt sie aus).
  // Body-Map: noch keine Selbstauskunft — Standardwerte des Modells
  koerper: { referenzSaetze: null, erholungTage: {} },
  garmin: { kontoFingerprint: "354db5bf096954a4" }, // aus dem ersten Produktions-Build (01.12.2026)
  deployment: {
    branch: "athlete/jere",
    persoenlicherBranch: null,
    vercelProjekt: "garmin-hub-jere",
    vercelProjektId: "prj_SqADh2UsrqMux7Q5aICSppAWR4r4",
    domains: ["garmin-hub-jere.vercel.app"],
    datenbank: { anbieter: "neon", fingerprint: "0433a1e3f0498d90" }, // aus dem Build-Log (01.12.2026)
    migrationBeimBuild: true,
  },
});
