import {
  bigint,
  boolean,
  date,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

/** Garmin-Aktivitäten (Rohdaten + wichtigste Summenwerte) */
export const activities = pgTable("activities", {
  id: bigint("id", { mode: "number" }).primaryKey(), // Garmin-Activity-ID
  typ: text("typ").notNull(), // z.B. running, trail_running, strength_training
  name: text("name"),
  startZeit: timestamp("start_zeit", { withTimezone: true }).notNull(),
  dauerS: doublePrecision("dauer_s").notNull(),
  distanzM: doublePrecision("distanz_m"),
  hmAuf: doublePrecision("hm_auf"),
  hmAb: doublePrecision("hm_ab"),
  avgHr: doublePrecision("avg_hr"),
  maxHr: doublePrecision("max_hr"),
  avgPace: doublePrecision("avg_pace"), // s/km
  kalorien: doublePrecision("kalorien"),
  avgKadenz: doublePrecision("avg_kadenz"),
  trainingseffektAerob: doublePrecision("trainingseffekt_aerob"),
  trainingseffektAnaerob: doublePrecision("trainingseffekt_anaerob"),
  vo2maxWert: doublePrecision("vo2max_wert"),
  geraet: text("geraet"),
  polyline: text("polyline"), // encoded polyline
  raw: jsonb("raw"),
  // Soft-Delete: gesetzt = im Hub ausgeblendet. Der Garmin-Sync-Upsert
  // fasst diese Spalte nie an → gelöschte Aktivitäten kommen nicht zurück
  // (die Zeile selbst ist die Ausschlussliste).
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  // Zeitpunkt des letzten Garmin-Abgleichs (Sync/Resync)
  syncedAt: timestamp("synced_at", { withTimezone: true }),
  // Manuell zugewiesenes Muskel-Template (überschreibt die abgeleitete
  // Belastung — z.B. für Gym-Einheiten ohne Übungsdetails). Bleibt beim
  // Resync erhalten, da nicht Teil des Garmin-Upserts.
  manualMuscleTemplate: text("manual_muscle_template"),
});

/** Zeitreihen-Streams pro Aktivität (für Flyover + Detailanalysen) */
export const activityStreams = pgTable("activity_streams", {
  activityId: bigint("activity_id", { mode: "number" }).primaryKey(),
  /** Parallele Arrays gleicher Länge */
  zeitS: jsonb("zeit_s").$type<number[]>(),
  lat: jsonb("lat").$type<(number | null)[]>(),
  lng: jsonb("lng").$type<(number | null)[]>(),
  ele: jsonb("ele").$type<(number | null)[]>(),
  hr: jsonb("hr").$type<(number | null)[]>(),
  paceSKm: jsonb("pace_s_km").$type<(number | null)[]>(),
  kadenz: jsonb("kadenz").$type<(number | null)[]>(),
  distanzM: jsonb("distanz_m").$type<(number | null)[]>(),
});

/**
 * Aus den Streams abgeleitete Kennzahlen pro Aktivität. Eigene Tabelle,
 * damit der Garmin-Upsert sie nie überschreibt.
 */
export const activityMetrics = pgTable("activity_metrics", {
  activityId: bigint("activity_id", { mode: "number" }).primaryKey(),
  /** Median-Pace (s/km) bei Referenzpuls — Fortschrittsindikator */
  paceBeiRefHf: doublePrecision("pace_bei_ref_hf"),
  /** Referenzpuls, mit dem gerechnet wurde (Profil kann sich ändern) */
  refHf: integer("ref_hf"),
  /** Anteil der Laufzeit über der Z2-Obergrenze, 0–1 */
  anteilUeberZ2: doublePrecision("anteil_ueber_z2"),
});

/** Krafttrainings-Sätze (aus get_activity_exercise_sets) */
export const strengthSets = pgTable("strength_sets", {
  id: text("id").primaryKey(), // `${activityId}-${index}`
  activityId: bigint("activity_id", { mode: "number" }).notNull(),
  uebungName: text("uebung_name").notNull(), // Garmin-Exercise-Key
  saetze: integer("saetze").notNull().default(1),
  wdh: integer("wdh"),
  gewichtKg: doublePrecision("gewicht_kg"),
  dauerS: doublePrecision("dauer_s"),
  muskelgruppen: jsonb("muskelgruppen").$type<string[]>(),
});

/** Tägliche Gesundheitsdaten */
export const dailyHealth = pgTable("daily_health", {
  datum: date("datum").primaryKey(),
  ruhepuls: doublePrecision("ruhepuls"),
  hrvLetzteNacht: doublePrecision("hrv_letzte_nacht"),
  hrvStatus: text("hrv_status"),
  schlafDauerS: doublePrecision("schlaf_dauer_s"),
  schlafScore: doublePrecision("schlaf_score"),
  tiefschlafS: doublePrecision("tiefschlaf_s"),
  remS: doublePrecision("rem_s"),
  stressAvg: doublePrecision("stress_avg"),
  bodyBatteryMin: doublePrecision("body_battery_min"),
  bodyBatteryMax: doublePrecision("body_battery_max"),
  schritte: integer("schritte"),
  trainingReadiness: doublePrecision("training_readiness"),
  raw: jsonb("raw"),
});

/**
 * Schlafnächte (eine Zeile pro Aufwachdatum). Die Python-Bridge schreibt die
 * Garmin-Direktwerte + die kompakte Rohantwort (`raw` = get_sleep_data);
 * Epochen, Zeitreihen und die abgeleiteten Spalten (effizienz_proz,
 * einschlafzeit_s, anzahl_wachphasen) füllt die TypeScript-Aufbereitung
 * (lib/server/sleep-service.ts). Fehlende Werte sind NULL, nie 0.
 */
export const sleepNights = pgTable("sleep_nights", {
  datum: date("datum").primaryKey(), // Aufwachdatum
  schlafStart: timestamp("schlaf_start", { withTimezone: true }),
  schlafEnde: timestamp("schlaf_ende", { withTimezone: true }),
  garminScore: doublePrecision("garmin_score"), // sleepScores.overall.value
  schlafDauerS: doublePrecision("schlaf_dauer_s"), // sleepTimeSeconds (ohne Wach)
  tiefS: doublePrecision("tief_s"),
  leichtS: doublePrecision("leicht_s"),
  remS: doublePrecision("rem_s"),
  wachS: doublePrecision("wach_s"),
  anzahlWachphasen: integer("anzahl_wachphasen"),
  einschlafzeitS: doublePrecision("einschlafzeit_s"),
  effizienzProz: doublePrecision("effizienz_proz"),
  raw: jsonb("raw"),
  hrvBaseline: jsonb("hrv_baseline"), // get_hrv_data().hrvSummary
  zuletztSynchronisiert: timestamp("zuletzt_synchronisiert", { withTimezone: true })
    .notNull()
    .defaultNow(),
  aufbereitetAm: timestamp("aufbereitet_am", { withTimezone: true }),
});

/**
 * Schlafphasen-Segmente einer Nacht. art: phase (Level 0 Tief, 1 Leicht,
 * 2 REM) | wach (Level 3) | bewegung (unruhiger Moment, Level 1–3).
 */
export const sleepEpochen = pgTable(
  "sleep_epochen",
  {
    datum: date("datum").notNull(),
    art: text("art").notNull(),
    start: timestamp("start", { withTimezone: true }).notNull(),
    dauerS: doublePrecision("dauer_s").notNull(),
    level: integer("level").notNull(),
  },
  (t) => [primaryKey({ columns: [t.datum, t.art, t.start] })]
);

/**
 * Nächtliche Messreihen (hr, spo2, atemfrequenz, hrv, stress, body_battery,
 * bewegung) als Minutenmittel: punkte = [[sekunden_seit_schlaf_start, wert], …].
 */
export const sleepZeitreihen = pgTable(
  "sleep_zeitreihen",
  {
    datum: date("datum").notNull(),
    metrik: text("metrik").notNull(),
    punkte: jsonb("punkte").$type<[number, number][]>().notNull(),
    rohAnzahl: integer("roh_anzahl").notNull(),
    rohAufloesungS: doublePrecision("roh_aufloesung_s"),
    quelle: text("quelle").notNull().default("get_sleep_data"),
  },
  (t) => [primaryKey({ columns: [t.datum, t.metrik] })]
);

/** Von der Engine materialisierte Tageswerte */
export const computedDaily = pgTable("computed_daily", {
  datum: date("datum").primaryKey(),
  trimpGesamt: doublePrecision("trimp_gesamt").notNull().default(0),
  ctl: doublePrecision("ctl").notNull().default(0),
  atl: doublePrecision("atl").notNull().default(0),
  tsb: doublePrecision("tsb").notNull().default(0),
  acwr: doublePrecision("acwr"),
  laufKm: doublePrecision("lauf_km").notNull().default(0),
  hm: doublePrecision("hm").notNull().default(0),
  effizienzIndex: doublePrecision("effizienz_index"),
});

/** Muskel-Restbelastung pro Tag (materialisiert) */
export const muscleState = pgTable(
  "muscle_state",
  {
    datum: date("datum").notNull(),
    muskelId: text("muskel_id").notNull(),
    restbelastungProzent: doublePrecision("restbelastung_prozent").notNull(),
  },
  (t) => [primaryKey({ columns: [t.datum, t.muskelId] })]
);

/** Geplante Trainingseinheiten */
export const plannedWorkouts = pgTable("planned_workouts", {
  id: text("id").primaryKey(), // uuid
  datum: date("datum").notNull(),
  typ: text("typ").notNull(), // lauf_z2, run_walk, langer_lauf, intervalle, marsch, alternativ, kraft_gym, kraft_core, ruhe
  titel: text("titel").notNull(),
  beschreibung: text("beschreibung"),
  struktur: jsonb("struktur"), // WorkoutStruktur (lib/garmin/workout-json.ts)
  erwarteterTrimp: doublePrecision("erwarteter_trimp"),
  /** geplante Dauer in Minuten — Basis für die Wochenbudget-Anzeige */
  dauerMin: integer("dauer_min").notNull().default(0),
  garminWorkoutId: bigint("garmin_workout_id", { mode: "number" }),
  garminScheduleId: bigint("garmin_schedule_id", { mode: "number" }),
  // Explizites Flag statt Namens-Matching: false = nicht an Garmin senden
  // (z.B. Gym-Einheiten). Pro Einheit in der UI umschaltbar.
  syncToGarmin: boolean("sync_to_garmin").notNull().default(true),
  status: text("status").notNull().default("geplant"), // geplant | gepusht | absolviert | verpasst | ersetzt
  matchedActivityId: bigint("matched_activity_id", { mode: "number" }),
  // Feste Einheit (bestehendes Oberkörpertraining Mo/Do): wird vom Generator
  // angelegt, aber nie umgebaut — Übungen, Reihenfolge, Dosis bleiben Joëls.
  fest: boolean("fest").notNull().default(false),
  // Ursprüngliches Datum, wenn die Einheit manuell verschoben wurde
  verschobenVon: date("verschoben_von"),
});

/** Gespeicherte Routen (Routen-Builder) */
export const courses = pgTable("courses", {
  id: text("id").primaryKey(), // uuid
  name: text("name").notNull(),
  geojson: jsonb("geojson").notNull(),
  distanzM: doublePrecision("distanz_m").notNull(),
  hmAuf: doublePrecision("hm_auf").notNull().default(0),
  hmAb: doublePrecision("hm_ab").notNull().default(0),
  garminCourseId: bigint("garmin_course_id", { mode: "number" }),
  erstelltAm: timestamp("erstellt_am", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Manuell erfasste Messwerte, die Garmin nicht liefert.
 * typ: liegestuetze (Wdh) | plank (s) | rumpf_global (s, Globaltest-Form) |
 *      gewicht (kg) | befinden (1–5)
 */
export const benchmarks = pgTable("benchmarks", {
  id: text("id").primaryKey(), // uuid
  datum: date("datum").notNull(),
  typ: text("typ").notNull(),
  wert: doublePrecision("wert").notNull(),
  notiz: text("notiz"),
  /** Zeitpunkt der Messung (Gewicht: morgens/abends macht einen Unterschied) */
  erfasstAm: timestamp("erfasst_am", { withTimezone: true }),
});

/**
 * Trainingstagebuch: eine Zeile pro absolvierter Einheit. Verknüpft mit der
 * geplanten Einheit und/oder der Garmin-Aktivität. `antworten` folgt dem
 * Fragenkatalog des Typs (lib/engine/tagebuch.ts), validiert per zod.
 */
export const trainingsTagebuch = pgTable("trainings_tagebuch", {
  id: text("id").primaryKey(), // uuid
  plannedWorkoutId: text("planned_workout_id"),
  activityId: bigint("activity_id", { mode: "number" }),
  datum: date("datum").notNull(),
  typ: text("typ").notNull(), // lauf | kraft | marsch | mobility | ausdauer
  antworten: jsonb("antworten").notNull(),
  erstelltAm: timestamp("erstellt_am", { withTimezone: true }).notNull().defaultNow(),
  aktualisiertAm: timestamp("aktualisiert_am", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Beschwerden unabhängig von Garmin (Plattfuss, Schienbein, Fussgelenk …).
 * Treten oft 1–3 Tage nach dem Laufen auf; die Verknüpfung zu vorangegangenen
 * Einheiten wird beim Lesen berechnet, nicht gespeichert.
 */
export const beschwerden = pgTable("beschwerden", {
  id: text("id").primaryKey(), // uuid
  zeitpunkt: timestamp("zeitpunkt", { withTimezone: true }).notNull(),
  intensitaet: integer("intensitaet").notNull(), // 0–10
  lokalisation: text("lokalisation").notNull(), // lib/engine/beschwerden.ts
  seite: text("seite").notNull(), // links | rechts | beide
  art: text("art").notNull(), // muskelkater | ziehen | stechen | druck | schwellung | sonstiges
  dauerTage: doublePrecision("dauer_tage"),
  alltag: integer("alltag").notNull().default(0), // 0 keine … 3 stark
  trainingAuswirkung: text("training_auswirkung").notNull().default("keine"), // keine | reduziert | ausgefallen
  warnsignale: jsonb("warnsignale").$type<string[]>(), // zunehmend | gangbild | schwellung | knochenschmerz
  notiz: text("notiz"),
  erstelltAm: timestamp("erstellt_am", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Trainingsanpassungen als Vorschlag: die Engine schreibt, der Benutzer
 * entscheidet. Erst „angenommen" ersetzt die geplante Einheit (Original
 * bekommt Status `ersetzt`, bleibt erhalten).
 */
export const planVorschlaege = pgTable("plan_vorschlaege", {
  id: text("id").primaryKey(), // uuid
  datum: date("datum").notNull(),
  plannedWorkoutId: text("planned_workout_id").notNull(),
  art: text("art").notNull(), // reduziert | alternativ | ruhe
  begruendung: jsonb("begruendung").$type<string[]>().notNull(),
  ersatz: jsonb("ersatz").notNull(), // PlanEinheit (lib/engine/plan.ts)
  status: text("status").notNull().default("offen"), // offen | angenommen | abgelehnt
  vorgeschlagenAm: timestamp("vorgeschlagen_am", { withTimezone: true }).notNull().defaultNow(),
  entschiedenAm: timestamp("entschieden_am", { withTimezone: true }),
});

/** Verschlüsselte garth-Token */
export const garminTokens = pgTable("garmin_tokens", {
  id: text("id").primaryKey().default("default"),
  tokenEnc: text("token_enc").notNull(), // AES-GCM: base64(nonce|ciphertext)
  aktualisiert: timestamp("aktualisiert", { withTimezone: true }).notNull().defaultNow(),
});

/** Sync-Fortschritt pro Datentyp */
export const syncState = pgTable("sync_state", {
  key: text("key").primaryKey(), // activities | health | log
  value: jsonb("value").notNull(),
  aktualisiert: timestamp("aktualisiert", { withTimezone: true }).notNull().defaultNow(),
});

/** App-Einstellungen (Profil etc.) als Key-Value */
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

/** Fixed-Window-Rate-Limits (Brute-Force-Schutz Login, Garmin-Schonung) */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(), // z.B. "login", "sync", "push"
  count: integer("count").notNull().default(0),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull().defaultNow(),
});
