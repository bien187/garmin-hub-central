/**
 * Gym-Bereich (persönliche Erweiterung, Branch `ben`, docs/GYM.md).
 *
 * Bewusst getrennt von `schema.ts`: Die Tabellen entstehen über die
 * handgeschriebene, idempotente Migration `drizzle/gym/0001_gym.sql` (nicht
 * über drizzle-kit), damit Migrationsnummern nie mit `main` kollidieren.
 * `lib/db/__tests__/schema-gym.test.ts` prüft, dass beide übereinstimmen.
 *
 * Drei Ebenen:
 *  1. Rohdaten — `gym_garmin_roh`: unveränderte Garmin-Antworten, nur anhängen.
 *  2. Normalisiert — Workouts, Übungen, Sätze, Pläne/Vorlagen, Aliase,
 *     Korrekturprotokoll. Korrekturen ändern nur diese Ebene.
 *  3. Analytics — nicht gespeichert, rein aus Ebene 2 berechnet (lib/gym/engine).
 */
import {
  bigint,
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { activities } from "./schema";

/* ------------------------------------------------------------------ */
/* Ebene 1 — Rohdaten                                                  */
/* ------------------------------------------------------------------ */

/**
 * Vollständige Antwort von `get_activity_exercise_sets` je Abruf. Geschrieben
 * von der Bridge (api/_lib/sync_logic.py) im selben Garmin-Aufruf, der
 * `strength_sets` füllt. Nie geändert: Ändert sich etwas in Garmin Connect,
 * kommt eine neue Version (anderer Hash) dazu.
 */
export const gymGarminRoh = pgTable(
  "gym_garmin_roh",
  {
    activityId: bigint("activity_id", { mode: "number" })
      .notNull()
      .references(() => activities.id),
    /** sha256 der kanonischen JSON-Antwort */
    hash: text("hash").notNull(),
    abgerufenAm: timestamp("abgerufen_am", { withTimezone: true }).notNull().defaultNow(),
    antwort: jsonb("antwort").notNull(),
  },
  (t) => [primaryKey({ columns: [t.activityId, t.hash] })]
);

/* ------------------------------------------------------------------ */
/* Ebene 2 — Pläne, Vorlagen, Übungen                                  */
/* ------------------------------------------------------------------ */

/** Trainingsplan (Sammlung von Vorlagen); archiviert statt gelöscht */
export const gymPlaene = pgTable("gym_plaene", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  notiz: text("notiz"),
  erstelltAm: timestamp("erstellt_am", { withTimezone: true }).notNull().defaultNow(),
  /** null = aktiv */
  archiviertAm: timestamp("archiviert_am", { withTimezone: true }),
});

/** Workout-Vorlage, z. B. „Fullbody A" */
export const gymVorlagen = pgTable("gym_vorlagen", {
  id: text("id").primaryKey(),
  planId: text("plan_id")
    .notNull()
    .references(() => gymPlaene.id),
  name: text("name").notNull(),
  /** Kurzzeichen für Kalender/Badges, z. B. „A" */
  kurz: text("kurz"),
  position: integer("position").notNull().default(0),
  notiz: text("notiz"),
  erstelltAm: timestamp("erstellt_am", { withTimezone: true }).notNull().defaultNow(),
  archiviertAm: timestamp("archiviert_am", { withTimezone: true }),
});

/**
 * Übung einer Vorlage. Entfernen = archivieren (frühere Workouts verweisen
 * weiter darauf). Wiederholungs- und Satzbereiche sind Orientierung, kein Zwang.
 */
export const gymVorlageUebungen = pgTable(
  "gym_vorlage_uebungen",
  {
    id: text("id").primaryKey(),
    vorlageId: text("vorlage_id")
      .notNull()
      .references(() => gymVorlagen.id),
    position: integer("position").notNull(),
    /** Bibliotheks-ID (lib/gym/bibliothek) oder eigene Übung (`eigen-…`) */
    uebungId: text("uebung_id").notNull(),
    saetzeVon: integer("saetze_von"),
    saetzeBis: integer("saetze_bis"),
    wdhVon: integer("wdh_von"),
    wdhBis: integer("wdh_bis"),
    /** persönliche Referenz, kein Zielgewicht */
    referenzGewichtKg: doublePrecision("referenz_gewicht_kg"),
    geraeteEinstellung: text("geraete_einstellung"),
    notiz: text("notiz"),
    archiviertAm: timestamp("archiviert_am", { withTimezone: true }),
  },
  (t) => [index("gym_vorlage_uebungen_vorlage_idx").on(t.vorlageId)]
);

/** Eigene Übungen zusätzlich zur Bibliothek */
export const gymUebungenEigen = pgTable("gym_uebungen_eigen", {
  id: text("id").primaryKey(), // `eigen-<uuid>`
  name: text("name").notNull(),
  aliase: jsonb("aliase").$type<string[]>().notNull().default([]),
  /** MuskelId (lib/engine/muscle.ts) */
  primaer: text("primaer").notNull(),
  sekundaer: jsonb("sekundaer").$type<string[]>().notNull().default([]),
  equipment: text("equipment").notNull(),
  kategorie: text("kategorie").notNull(),
  beschreibung: text("beschreibung"),
  erstelltAm: timestamp("erstellt_am", { withTimezone: true }).notNull().defaultNow(),
  archiviertAm: timestamp("archiviert_am", { withTimezone: true }),
});

/** Persönliche Angaben je Übung (Bibliothek oder eigene) */
export const gymUebungProfil = pgTable("gym_uebung_profil", {
  uebungId: text("uebung_id").primaryKey(),
  favorit: boolean("favorit").notNull().default(false),
  notiz: text("notiz"),
  geraeteEinstellung: text("geraete_einstellung"),
  referenzGewichtKg: doublePrecision("referenz_gewicht_kg"),
  aktualisiertAm: timestamp("aktualisiert_am", { withTimezone: true }).notNull().defaultNow(),
});

/* ------------------------------------------------------------------ */
/* Ebene 2 — absolvierte Workouts                                      */
/* ------------------------------------------------------------------ */

/**
 * Ein Krafttraining = genau eine Garmin-Aktivität (`activity_id` UNIQUE:
 * kein Workout doppelt). `vorlage_snapshot` hält die Vorlage zum Zeitpunkt
 * der Zuordnung fest — spätere Planänderungen verändern die Historie nicht.
 */
export const gymWorkouts = pgTable(
  "gym_workouts",
  {
    id: text("id").primaryKey(),
    activityId: bigint("activity_id", { mode: "number" })
      .notNull()
      .references(() => activities.id),
    /** Version der Rohdaten (gym_garmin_roh.hash), aus der normalisiert wurde */
    rohHash: text("roh_hash").notNull(),
    /** Kalendertag in Europe/Zurich */
    datum: date("datum").notNull(),
    startZeit: timestamp("start_zeit", { withTimezone: true }).notNull(),
    dauerS: doublePrecision("dauer_s"),
    planId: text("plan_id").references(() => gymPlaene.id),
    vorlageId: text("vorlage_id").references(() => gymVorlagen.id),
    vorlageSnapshot: jsonb("vorlage_snapshot"),
    /** WORKOUT_STATUS (lib/gym/status.ts) */
    status: text("status").notNull().default("pruefen"),
    /** technischer Ähnlichkeitswert 0–100, keine Wahrscheinlichkeit */
    matchScore: doublePrecision("match_score"),
    matchDetails: jsonb("match_details"),
    /** 0 = noch nicht zugeordnet; kleiner als MATCHER_VERSION → neu zuordnen (ausser manuell) */
    matcherVersion: integer("matcher_version").notNull().default(0),
    /** WORKOUT_HINWEIS, z. B. Garmin-Daten nach Bestätigung geändert */
    hinweis: text("hinweis"),
    erstelltAm: timestamp("erstellt_am", { withTimezone: true }).notNull().defaultNow(),
    aktualisiertAm: timestamp("aktualisiert_am", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("gym_workouts_activity_idx").on(t.activityId),
    index("gym_workouts_datum_idx").on(t.datum),
  ]
);

/**
 * Übung innerhalb eines Workouts. `garmin_*` hält die ursprüngliche
 * Erkennung (wahrscheinlichster Kandidat) zum Nachvollziehen fest; die
 * vollständige Erkennung steht unverändert in Ebene 1.
 */
export const gymWorkoutUebungen = pgTable(
  "gym_workout_uebungen",
  {
    id: text("id").primaryKey(),
    workoutId: text("workout_id")
      .notNull()
      .references(() => gymWorkouts.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    /** zugeordnete Übung (Bibliothek/eigene); null = noch offen */
    uebungId: text("uebung_id"),
    vorlageUebungId: text("vorlage_uebung_id").references(() => gymVorlageUebungen.id),
    garminKategorie: text("garmin_kategorie"),
    garminName: text("garmin_name"),
    garminWahrscheinlichkeit: doublePrecision("garmin_wahrscheinlichkeit"),
    /** UEBUNG_STATUS: absolviert | ausgelassen | ungeplant */
    status: text("status").notNull().default("ungeplant"),
    /** ZUORDNUNG: automatisch | pruefen | offen | manuell */
    zuordnung: text("zuordnung").notNull().default("offen"),
    score: doublePrecision("score"),
  },
  (t) => [index("gym_workout_uebungen_workout_idx").on(t.workoutId)]
);

/**
 * Satz. `garmin_satz_index` = Position unter den aktiven Garmin-Sätzen (wie
 * `strength_sets`); UNIQUE je Workout verhindert doppelte Sätze. null =
 * manuell ergänzter Satz.
 */
export const gymSaetze = pgTable(
  "gym_saetze",
  {
    id: text("id").primaryKey(),
    workoutId: text("workout_id")
      .notNull()
      .references(() => gymWorkouts.id, { onDelete: "cascade" }),
    workoutUebungId: text("workout_uebung_id")
      .notNull()
      .references(() => gymWorkoutUebungen.id, { onDelete: "cascade" }),
    garminSatzIndex: integer("garmin_satz_index"),
    position: integer("position").notNull(),
    wdh: integer("wdh"),
    gewichtKg: doublePrecision("gewicht_kg"),
    dauerS: doublePrecision("dauer_s"),
    startZeit: timestamp("start_zeit", { withTimezone: true }),
    /** von Hand korrigiert (Original bleibt in Ebene 1) */
    korrigiert: boolean("korrigiert").notNull().default(false),
  },
  (t) => [
    uniqueIndex("gym_saetze_garmin_idx").on(t.workoutId, t.garminSatzIndex),
    index("gym_saetze_uebung_idx").on(t.workoutUebungId),
  ]
);

/* ------------------------------------------------------------------ */
/* Ebene 2 — Lernen und Nachvollziehbarkeit                            */
/* ------------------------------------------------------------------ */

/**
 * Gelernte Korrekturen: Garmin-Erkennung → Übung. `vorlage_id` = '' gilt
 * global, sonst nur im Kontext dieser Vorlage (z. B. „PUSH_UP" heisst in
 * Fullbody A „Chest Press", echte Liegestütze bleiben unverfälscht).
 */
export const gymAliase = pgTable(
  "gym_aliase",
  {
    id: text("id").primaryKey(),
    /** normalisierter Garmin-Schlüssel, z. B. `BENCH_PRESS/BARBELL_BENCH_PRESS` */
    garminSchluessel: text("garmin_schluessel").notNull(),
    vorlageId: text("vorlage_id").notNull().default(""),
    uebungId: text("uebung_id").notNull(),
    /** wie oft bestätigt — stärkeres Signal beim Matching */
    anzahl: integer("anzahl").notNull().default(1),
    aktualisiertAm: timestamp("aktualisiert_am", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("gym_aliase_schluessel_idx").on(t.garminSchluessel, t.vorlageId)]
);

/** Protokoll jeder manuellen Änderung an Ebene 2 (alt → neu) */
export const gymKorrekturen = pgTable(
  "gym_korrekturen",
  {
    id: text("id").primaryKey(),
    workoutId: text("workout_id").references(() => gymWorkouts.id),
    /** Tabelle der geänderten Zeile, z. B. `gym_saetze` */
    ziel: text("ziel").notNull(),
    zielId: text("ziel_id").notNull(),
    feld: text("feld").notNull(),
    alt: jsonb("alt"),
    neu: jsonb("neu"),
    zeitpunkt: timestamp("zeitpunkt", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("gym_korrekturen_workout_idx").on(t.workoutId)]
);
