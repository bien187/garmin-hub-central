/**
 * Athletenkonfiguration — Schema, Typen und Validierung.
 *
 * Jede Instanz des Garmin Hub wird für GENAU EINEN Athleten gebaut. Alles,
 * was sich zwischen den Athleten unterscheidet (Ziel, Termine, Profil,
 * Trainingslogik, Ausrüstung, Features, Texte, Deployment), steht in
 * `config/athletes/<id>.ts` und wird hier validiert. Eine unvollständige
 * oder widersprüchliche Konfiguration wirft beim Laden — der Build bricht ab,
 * statt still mit falschen Werten zu laufen.
 *
 * Bewusst ohne Imports aus `@/…`: Diese Datei und die Athletendateien laufen
 * auch direkt unter Node (Deploy-Guard `scripts/athlet/pruefe.ts`).
 * Keine Secrets in Konfigurationen — Datenbank und Garmin-Konto werden nur
 * über nicht umkehrbare Fingerprints referenziert (siehe `fingerprint.ts`).
 */
import { z } from "zod";

/** Alle bekannten Athleten-IDs. Neue Athleten hier UND in `index.ts` eintragen. */
export const ATHLETEN_IDS = ["me", "joel", "jere"] as const;
export type AthletId = (typeof ATHLETEN_IDS)[number];

const isoDatum = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Datum als YYYY-MM-DD");
const wochentag = z.number().int().min(0).max(6); // 0 = Montag … 6 = Sonntag
const fingerprint = z
  .string()
  .regex(/^[0-9a-f]{16}$/, "Fingerprint: 16 Hex-Zeichen (sha256-Präfix, siehe config/athletes/fingerprint.ts)");

/** Dashboard-Abschnitte (components/dashboard/dashboard-ansicht.tsx) */
export const DASHBOARD_KACHELN = [
  "ziel",
  "bereitschaft",
  "gesundheit",
  "schlaf",
  "aktivitaeten",
  "woche",
  "gewicht",
  "ep-noten",
  "entwicklung",
  "zusammenhaenge",
  "gesamtbilanz",
] as const;
export type DashboardKachel = (typeof DASHBOARD_KACHELN)[number];

export const DISZIPLIN_IDS = ["lastlauf", "klimmzuege", "liegestuetze", "rumpf_seitlich", "rumpf_dorsal"] as const;

const phaseSchema = z.object({
  nr: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  name: z.string().min(1),
  von: isoDatum,
  bis: isoDatum,
  fokus: z.array(z.string().min(1)).min(1),
});

const zielSchema = z.object({
  /**
   * "ep" = Eignungsprüfung (Notentabelle, Taper, Probe-EP);
   * "rs" = Einrücken in die RS ohne benotete Prüfung;
   * "fitness" = kein Zieltermin, laufende Trainingsblöcke (Personal Fitness & Running Performance)
   */
  art: z.enum(["ep", "rs", "fitness"]),
  /** Überschrift im Dashboard-Countdown, z. B. „Eignungsprüfung Grenadier" */
  titel: z.string().min(1),
  /** Kurzform für Countdown/Plan, z. B. „EP" oder „RS" */
  kurz: z.string().min(1),
  /** Haupttermin (EP Tag 1 bzw. Einrückungstag); null bei "fitness" */
  datum: isoDatum.nullable(),
  /** Zweiter Prüfungstag (EP) oder null */
  datumTag2: isoDatum.nullable(),
  /** Beginn der Vorbereitung bzw. des Programms — Anker für Phasen/Blöcke und Entlastungsrhythmus (Montag) */
  vorbereitungAb: isoDatum,
  /** Tage Regenerationsvorgabe nach dem letzten Prüfungstag */
  regenerationTage: z.number().int().min(0).max(14),
  /** Die RS beginnt direkt nach der Prüfung (steuert Texte nach der EP) */
  rsDirektDanach: z.boolean(),
});

const profilSchema = z.object({
  name: z.string().min(1),
  gewichtKg: z.number().min(30).max(250),
  groesseCm: z.number().min(120).max(230),
  ruhepuls: z.number().min(25).max(120),
  hfMax: z.number().min(120).max(230),
  /** Wochenbudget Trainingszeit (Konsistenz-Kachel) */
  wochenBudgetH: z.number().min(0.5).max(30),
  lastZuschlagSproKmPro10kg: z.number().min(0).max(60),
  stiefelMalusSproKm: z.number().min(0).max(60),
  /** true = Werte sind Platzhalter, bis der Athlet sie bestätigt */
  platzhalter: z.boolean(),
  /** Jahrgang (RS-Trainingssystem: Plausibilitäten), null = nicht erfasst */
  geburtsjahr: z.number().int().min(1940).max(2020).nullable(),
  /** Gewicht am Trainingsstart (RS-Gewichtsverlauf), null = keins */
  startGewichtKg: z.number().min(30).max(250).nullable(),
  /** Zwischenziel Gewicht bis zum Zieltermin (RS-Gewichtsverlauf), null = keins */
  zielGewichtKg: z.number().min(30).max(250).nullable(),
});

const ausruestungSchema = z.object({
  gym: z.boolean(),
  klimmzugstange: z.boolean(),
  /** stabile Erhöhung (Bank/Stuhl) */
  erhoehung: z.boolean(),
  gewichtsweste: z.boolean(),
  /** verfügbares Marschgewicht (Rucksack) in kg, null = keins */
  marschgewichtKg: z.number().min(0).max(40).nullable(),
});

const trainingSchema = z.object({
  /**
   * Trainingsplan-Generator:
   *  - "fitness-block": fester Wochenrhythmus (Mo Gym · Di Intervalle · Mi Z2 · Do Gym ·
   *                     Fr Ruhe · Sa/So frei) in 4-Wochen-Blöcken — lib/engine/plan.ts (Ben)
   *  - "ep-bodyweight": EP Grenadier nur Körpergewicht, flexible Tage, ≤ maxEinheitMin (Jere)
   *  - "rs-gym":        RS-Vorbereitung mit Gym-/Rumpf-Tagen und 2 Läufen (Joël)
   * Die beiden letzten bilden die Zielplan-Familie (lib/engine/generatoren/zielplan.ts).
   */
  generator: z.enum(["fitness-block", "ep-bodyweight", "rs-gym"]),
  niveau: z.enum(["sehr_fit", "fit", "einsteiger"]),
  /** Phasen: "fest" = Kalendergrenzen aus `phasen`; "abgeleitet" = aus Zeitraum + Niveau berechnet; "keine" = Blöcke ohne Zieltermin */
  phasenModell: z.enum(["fest", "abgeleitet", "keine"]),
  /** Nur bei phasenModell "fest": genau 4 Phasen, lückenlos */
  phasen: z.array(phaseSchema).nullable(),
  trainingstage: z.object({
    /** feste Gym-/Krafttage (0 = Mo); leer = keine festen Tage */
    feste: z.array(wochentag),
    /** Rumpf-Tag zuhause (rs-gym), sonst null */
    rumpfTag: wochentag.nullable(),
    /** flexible Zeitfenster je Tag statt fester Tage */
    flexibel: z.boolean(),
  }),
  /** Obergrenze pro Einheit in Minuten, null = keine */
  maxEinheitMin: z.number().int().min(15).max(240).nullable(),
  ausruestung: ausruestungSchema,
  /** Trainingsprioritäten, wichtigste zuerst (Disziplinen bzw. Schwerpunkte) */
  prioritaeten: z.array(z.string().min(1)).min(1),
  /** Persönliche Zielbereiche je EP-Disziplin (offizielle Stufen bleiben unverändert) */
  zielwerte: z
    .record(z.enum(DISZIPLIN_IDS), z.object({ von: z.number(), bis: z.number(), beschreibung: z.string().min(1) }))
    .nullable(),
  /** Ausgangslage aus dem Rekrutierungs-Sporttest (Referenz, kein Ziel) — RS-Werte-Tab */
  rekrutierung: z
    .object({
      datum: isoDatum,
      gewichtKg: z.number().min(30).max(250),
      gesamtpunkte: z.number().int().min(0),
      wertung: z.string().min(1),
      disziplinen: z.array(z.object({ name: z.string().min(1), resultat: z.string().min(1), punkte: z.number().int() })).min(1),
    })
    .nullable(),
  /** Selbst angegebene Ausgangswerte (keine Messungen) */
  ausgangswerte: z
    .object({
      klimmzuegeMin: z.number().nullable(),
      liegestuetzeVon: z.number().nullable(),
      liegestuetzeBis: z.number().nullable(),
      quelle: z.string(),
    })
    .nullable(),
});

const featuresSchema = z.object({
  /** Smart Weight Tracking: Garmin-Waage (Index S2), Messprotokoll, Körperzusammensetzung, Gewichts-Sync — Ben */
  gewicht: z.boolean(),
  /** öffentliche Demo unter /demo (fiktive Daten) */
  demo: z.boolean(),
  /** EP-Modul: EP-Noten, Benchmarks mit Notentabelle, Probe-EP, Checkliste, Taper */
  epModul: z.boolean(),
  /** RS-Werte-Tab (Plank, Liegestütze, Globaltest, Gewicht, Befinden) — Joel */
  rsMesswerte: z.boolean(),
  /**
   * RS-Trainingssystem — Joël: Verträglichkeitsprüfung, Tagesempfehlung,
   * Trainingstagebuch, Beschwerden, Plan-Vorschläge, Einheiten verschieben,
   * manuelles Gewicht mit Ernährung. Nur mit Generator rs-gym.
   */
  rsTrainingssystem: z.boolean(),
  /** Rennrad an üblichen Tagen einplanen — Jere */
  rennrad: z.boolean(),
  /** radspezifische Auswertung vergangener Fahrten (km/h, Anstiege, Watt) — alle (ursprünglich Jere) */
  radAnalyse: z.boolean(),
  /** Seite „Daten" (Umfang, Summen, Bestwerte, VO2max, Gesundheitstrends) — Jere */
  datenSeite: z.boolean(),
  /** Leistungsanalyse (Plan → Benchmarks) */
  leistungsanalyse: z.boolean(),
  /** Einstellungen → Ausrüstung & Ausgangslage */
  ausruestungEinstellungen: z.boolean(),
  /** Restwoche nach jedem Sync neu verteilen */
  wocheNachSyncNeuBewerten: z.boolean(),
  /**
   * Garmin Wrapped: Jahresrückblick als Story auf dem Dashboard (Teaser-Kachel,
   * Archiv-Kachel, Vollbild-Player) und Vergleich freigegebener Jahreswerte mit
   * den anderen Instanzen — alle drei (docs/WRAPPED.md)
   */
  wrapped: z.boolean(),
});

const designSchema = z.object({
  /** Untertitel unter „Garmin Hub" (Seitenleiste, Login) */
  untertitel: z.string().min(1),
  /** Meta-/Manifest-Beschreibung */
  beschreibung: z.string().min(1),
  /** kleiner Text neben dem Dashboard-Titel (nur auf `/`), null = keiner */
  easterEgg: z.string().nullable(),
  /** Akzentfarbe überschreiben (CSS-Farbe) — null = Design-Tokens aus globals.css */
  akzent: z.string().nullable(),
  /** Uhrenmodell in Texten („auf der FR 265"), null = neutral „auf deiner Uhr" */
  uhr: z.string().nullable(),
  /** Deutung der Korrelation Höhenmeter → Waden (persönlicher Bezug möglich) */
  hinweisHmWaden: z.string().min(1),
});

const deploymentSchema = z.object({
  /** permanenter Git-Branch dieser Instanz */
  branch: z.string().regex(/^athlete\/[a-z0-9-]+$/),
  /**
   * Persönliche Erweiterungs-Branch (z. B. `ben`, docs/BEN.md): darf
   * zusätzlich zu `branch` produktiv deployt werden, bekommt gemeinsame
   * Änderungen nur über `branch` und wird nie nach main gemergt. null = keine.
   */
  persoenlicherBranch: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]*$/, "ohne Schrägstrich (nie athlete/… oder feature/…)")
    .refine((b) => b !== "main", "main ist nie eine persönliche Branch")
    .nullable(),
  vercelProjekt: z.string().min(1),
  vercelProjektId: z.string().regex(/^prj_[A-Za-z0-9]+$/),
  /** erlaubte Produktions-Domains (ohne Protokoll) */
  domains: z.array(z.string().regex(/^[a-z0-9.-]+$/)).min(1),
  datenbank: z.object({
    anbieter: z.enum(["supabase", "neon"]),
    /** sha256-Präfix von host/datenbank/benutzer; null = noch nicht erfasst (Guard warnt) */
    fingerprint: fingerprint.nullable(),
  }),
  /** `pnpm db:migrate` vor dem Build ausführen (idempotente Migrationen) */
  migrationBeimBuild: z.boolean(),
});

/** Muskelgruppen der Body-Map (lib/engine/muscle.ts MUSKELGRUPPEN — Test hält beide gleich) */
export const MUSKEL_IDS = [
  "nacken_trapez",
  "schultern",
  "hintere_schulter",
  "brust",
  "bizeps",
  "trizeps",
  "unterarme",
  "bauch",
  "seitlicher_rumpf",
  "unterer_ruecken",
  "ruecken_mitte",
  "oberer_ruecken_lat",
  "gesaess",
  "quadrizeps",
  "hamstrings",
  "adduktoren",
  "waden",
  "schienbeine",
] as const;

/**
 * Body-Map: Kalibrierung aus der Selbstauskunft des Athleten (Fragebogen).
 * Fehlende Werte = Standard des Modells (lib/engine/muscle.ts).
 */
const koerperSchema = z
  .object({
    /** Harte Arbeitssätze (nahe am Versagen), die einen Muskel in EINER Einheit voll erschöpfen; null = Standard 10 */
    referenzSaetze: z.number().int().min(3).max(20).nullable(),
    /** Tage bis „voll belastbar" nach einer harten Einheit, je Muskelgruppe */
    erholungTage: z.partialRecord(z.enum(MUSKEL_IDS), z.number().min(0.5).max(7)),
  })
  .strict();

const garminSchema = z.object({
  /** sha256-Präfix der Garmin-E-Mail (klein geschrieben); null = noch nicht erfasst */
  kontoFingerprint: fingerprint.nullable(),
});

export const athletenSchema = z
  .object({
    id: z.enum(ATHLETEN_IDS),
    anzeigename: z.string().min(1),
    ziel: zielSchema,
    profil: profilSchema,
    training: trainingSchema,
    features: featuresSchema,
    dashboard: z.object({
      /** Kacheln, die dieser Athlet ausblendet (Countdown ist immer sichtbar) */
      ausgeblendet: z.array(z.enum(DASHBOARD_KACHELN)),
    }),
    design: designSchema,
    koerper: koerperSchema,
    garmin: garminSchema,
    deployment: deploymentSchema,
  })
  .strict()
  .superRefine((a, ctx) => {
    const fehler = (pfad: (string | number)[], message: string) =>
      ctx.addIssue({ code: "custom", path: pfad, message });

    if (a.deployment.branch !== `athlete/${a.id}`) fehler(["deployment", "branch"], `muss athlete/${a.id} sein`);
    if (a.ziel.art === "fitness") {
      if (a.ziel.datum != null || a.ziel.datumTag2 != null) fehler(["ziel", "datum"], "fitness hat keinen Zieltermin");
      if (a.training.phasenModell !== "keine") fehler(["training", "phasenModell"], "fitness plant in Blöcken: \"keine\"");
    } else if (a.ziel.datum == null) {
      fehler(["ziel", "datum"], `Ziel ${a.ziel.art} braucht einen Termin`);
    } else {
      if (a.ziel.vorbereitungAb >= a.ziel.datum) fehler(["ziel", "vorbereitungAb"], "muss vor dem Zieltermin liegen");
      if (a.ziel.datumTag2 && a.ziel.datumTag2 <= a.ziel.datum) fehler(["ziel", "datumTag2"], "muss nach Tag 1 liegen");
      if (a.training.phasenModell === "keine") fehler(["training", "phasenModell"], "Zieltermin braucht Phasen");
    }
    if (a.ziel.art === "ep" && !a.features.epModul) fehler(["features", "epModul"], "Ziel EP braucht das EP-Modul");
    if (a.ziel.art !== "ep" && a.features.epModul) fehler(["features", "epModul"], "nur Ziel EP hat eine benotete Prüfung");
    if (a.ziel.art === "rs" && a.ziel.datumTag2) fehler(["ziel", "datumTag2"], "RS hat keinen zweiten Prüfungstag");
    if (a.profil.ruhepuls >= a.profil.hfMax) fehler(["profil", "ruhepuls"], "muss unter hfMax liegen");

    const g = a.training.generator;
    if (g.startsWith("ep-") && a.ziel.art !== "ep") fehler(["training", "generator"], "EP-Generator braucht Ziel EP");
    if (g === "rs-gym" && a.ziel.art !== "rs") fehler(["training", "generator"], "RS-Generator braucht Ziel RS");
    if (g === "ep-bodyweight") {
      if (a.training.ausruestung.gym) fehler(["training", "ausruestung", "gym"], "Bodyweight-Generator plant nie mit Gym");
      if (a.training.maxEinheitMin == null) fehler(["training", "maxEinheitMin"], "Bodyweight-Generator braucht eine Obergrenze");
      if (!a.training.trainingstage.flexibel) fehler(["training", "trainingstage", "flexibel"], "Bodyweight-Generator plant flexibel");
    }
    if (g === "fitness-block" && a.ziel.art !== "fitness") fehler(["training", "generator"], "fitness-block braucht Ziel fitness");
    if (g !== "fitness-block" && a.ziel.art === "fitness") fehler(["training", "generator"], "Ziel fitness braucht fitness-block");
    if ((g === "fitness-block" || g === "rs-gym") && !a.training.ausruestung.gym)
      fehler(["training", "ausruestung", "gym"], `${g} braucht Gym-Zugang`);
    if (g === "rs-gym" && a.training.trainingstage.rumpfTag == null)
      fehler(["training", "trainingstage", "rumpfTag"], "rs-gym braucht einen Rumpf-Tag");
    if (a.features.rennrad && g !== "ep-bodyweight")
      fehler(["features", "rennrad"], "Rennrad-Planung gibt es nur im Bodyweight-Generator");

    if (a.training.phasenModell === "fest") {
      const p = a.training.phasen;
      if (!p || p.length !== 4) fehler(["training", "phasen"], "fest: genau 4 Phasen angeben");
      else
        p.forEach((ph, i) => {
          if (ph.nr !== i + 1) fehler(["training", "phasen", i, "nr"], `erwartet ${i + 1}`);
          if (ph.von > ph.bis) fehler(["training", "phasen", i], "von nach bis");
          if (i > 0 && !folgtDirekt(p[i - 1].bis, ph.von)) fehler(["training", "phasen", i, "von"], "Phasen müssen lückenlos sein");
        });
    } else if (a.training.phasen != null) {
      fehler(["training", "phasen"], "abgeleitet: phasen muss null sein");
    }
    if (a.ziel.art === "ep" && !a.training.zielwerte) fehler(["training", "zielwerte"], "EP braucht Zielwerte");
    if (a.features.rsTrainingssystem && g !== "rs-gym")
      fehler(["features", "rsTrainingssystem"], "RS-Trainingssystem gibt es nur mit Generator rs-gym");
    if (g === "rs-gym" && !a.features.rsTrainingssystem)
      fehler(["features", "rsTrainingssystem"], "rs-gym plant über das RS-Trainingssystem");
    if (a.features.rsTrainingssystem && (a.profil.startGewichtKg == null || a.profil.zielGewichtKg == null))
      fehler(["profil", "zielGewichtKg"], "RS-Trainingssystem braucht Start- und Zielgewicht");
    if (a.features.rsMesswerte && !a.training.rekrutierung)
      fehler(["training", "rekrutierung"], "RS-Werte-Tab braucht die Rekrutierungs-Ausgangslage");
  });

function folgtDirekt(bis: string, von: string): boolean {
  const d = new Date(bis + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10) === von;
}

export type AthletenKonfiguration = z.infer<typeof athletenSchema>;
export type Phase = z.infer<typeof phaseSchema>;

/**
 * Validiert eine Athletenkonfiguration und friert sie ein. Wirft mit einer
 * lesbaren Liste aller Fehler — so fällt eine falsche Konfiguration beim
 * Import (Build, Test, Deploy-Guard) sofort auf.
 */
export function definiereAthlet(roh: AthletenKonfiguration): Readonly<AthletenKonfiguration> {
  const r = athletenSchema.safeParse(roh);
  if (!r.success) {
    const liste = r.error.issues.map((i) => `  - ${i.path.join(".") || "(wurzel)"}: ${i.message}`).join("\n");
    throw new Error(`Ungültige Athletenkonfiguration "${(roh as { id?: string }).id ?? "?"}":\n${liste}`);
  }
  return tiefFrieren(r.data);
}

function tiefFrieren<T>(o: T): T {
  if (o && typeof o === "object") {
    for (const v of Object.values(o)) tiefFrieren(v);
    Object.freeze(o);
  }
  return o;
}
