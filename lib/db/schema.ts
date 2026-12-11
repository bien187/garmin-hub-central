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

/** Krafttrainings-Sätze (aus get_activity_exercise_sets) */
export const strengthSets = pgTable("strength_sets", {
  id: text("id").primaryKey(), // `${activityId}-${index}`
  activityId: bigint("activity_id", { mode: "number" }).notNull(),
  uebungName: text("uebung_name").notNull(), // Garmin-Kategorie (z. B. TRICEPS_EXTENSION)
  /** genauer Garmin-Übungsname, z. B. OVERHEAD_TRICEPS_EXTENSION (drizzle/0007) */
  garminName: text("garmin_name"),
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
  // Höhenkorrigierte Pace bei Referenzpuls + Zeit im Pulsfenster (das
  // Gewicht, mit dem der Tag in die Wochenauswertung eingeht)
  paceRefHrSKm: doublePrecision("pace_ref_hr_s_km"),
  paceRefHrSekunden: doublePrecision("pace_ref_hr_sekunden"),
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
  phase: integer("phase").notNull(), // Woche im 4-Wochen-Block (1–4); ältere Einträge: frühere Phase
  typ: text("typ").notNull(), // lauf_z2, intervalle, huegel_intervalle, langer_lauf, kraft, klimmzuege, ruhe (ältere Einträge auch weitere Typen)
  titel: text("titel").notNull(),
  beschreibung: text("beschreibung"),
  struktur: jsonb("struktur"), // WorkoutStruktur (lib/garmin/workout-json.ts)
  erwarteterTrimp: doublePrecision("erwarteter_trimp"),
  garminWorkoutId: bigint("garmin_workout_id", { mode: "number" }),
  garminScheduleId: bigint("garmin_schedule_id", { mode: "number" }),
  // Explizites Flag statt Namens-Matching: false = nicht an Garmin senden
  // (z.B. Gym-Einheiten). Pro Einheit in der UI umschaltbar.
  syncToGarmin: boolean("sync_to_garmin").notNull().default(true),
  status: text("status").notNull().default("geplant"), // geplant | gepusht | absolviert | verpasst | ersetzt (rs-gym)
  matchedActivityId: bigint("matched_activity_id", { mode: "number" }),
  /** rs-gym (Joël): geplante Dauer in Minuten — Basis für die Wochenbudget-Anzeige; sonst 0 */
  dauerMin: integer("dauer_min").notNull().default(0),
  /** rs-gym: feste Einheit (Oberkörpertraining Mo/Do) — der Generator baut sie nie um */
  fest: boolean("fest").notNull().default(false),
  /** rs-gym: ursprüngliches Datum, wenn die Einheit manuell verschoben wurde */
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
 * Manuell erfasste Testresultate des früheren Programms. Wird nicht mehr
 * gelesen oder geschrieben; die Tabelle bleibt bestehen (keine destruktive
 * Migration, historische Daten bleiben erhalten).
 */
export const epBenchmarks = pgTable("ep_benchmarks", {
  id: text("id").primaryKey(), // uuid
  datum: date("datum").notNull(),
  disziplin: text("disziplin").notNull(),
  wert: doublePrecision("wert").notNull(), // Sekunden bzw. Wiederholungen
  notiz: text("notiz"),
});

/**
 * RS-Werte-Tab (Joël): manuelle Messwerte (Plank, Liegestütze, Globaltest,
 * Gewicht, Befinden). Tabellenname „benchmarks" aus garmin-hub-joel, damit
 * seine bestehenden Werte erhalten bleiben. Für andere Athleten leer.
 */
export const rsMesswerte = pgTable("benchmarks", {
  id: text("id").primaryKey(), // uuid
  datum: date("datum").notNull(),
  typ: text("typ").notNull(),
  wert: doublePrecision("wert").notNull(),
  notiz: text("notiz"),
  /** Zeitpunkt der Messung (Gewicht: morgens/abends macht einen Unterschied) */
  erfasstAm: timestamp("erfasst_am", { withTimezone: true }),
});

/**
 * RS-Trainingssystem (features.rsTrainingssystem, Joël): Trainingstagebuch,
 * eine Zeile pro absolvierter Einheit. `antworten` folgt dem Fragenkatalog
 * des Typs (lib/engine/rs/tagebuch.ts). Für andere Athleten leer.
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
 * RS-Trainingssystem: Beschwerden unabhängig von Garmin. Die Verknüpfung zu
 * vorangegangenen Einheiten wird beim Lesen berechnet (lib/engine/rs/beschwerden.ts).
 */
export const beschwerden = pgTable("beschwerden", {
  id: text("id").primaryKey(), // uuid
  zeitpunkt: timestamp("zeitpunkt", { withTimezone: true }).notNull(),
  intensitaet: integer("intensitaet").notNull(), // 0–10
  lokalisation: text("lokalisation").notNull(),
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
 * RS-Trainingssystem: Trainingsanpassungen als Vorschlag. Erst „angenommen"
 * ersetzt die geplante Einheit (Original bekommt Status `ersetzt`).
 */
export const planVorschlaege = pgTable("plan_vorschlaege", {
  id: text("id").primaryKey(), // uuid
  datum: date("datum").notNull(),
  plannedWorkoutId: text("planned_workout_id").notNull(),
  art: text("art").notNull(), // reduziert | alternativ | ruhe
  begruendung: jsonb("begruendung").$type<string[]>().notNull(),
  ersatz: jsonb("ersatz").notNull(), // PlanEinheit (lib/engine/generatoren/rs-gym.ts)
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
  key: text("key").primaryKey(), // activities | health | sleep | log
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

/* ------------------------------------------------------------------ Schlaf
 * Garmin ordnet eine Nacht dem Aufwachdatum zu („letzte Nacht" = heute).
 * Die Python-Bridge schreibt nur sleep_nights (Garmin-Direktwerte + raw);
 * lib/server/sleep-service.ts bereitet raw einmal pro Sync in
 * sleep_epochen/sleep_zeitreihen auf (Parser: lib/engine/schlaf-parser.ts).
 * Fehlende Werte sind NULL, nie 0.
 */

/** Eine Nacht: Garmin-Zusammenfassung, abgeleitete Kennzahlen, Rohantwort */
export const sleepNights = pgTable("sleep_nights", {
  datum: date("datum").primaryKey(), // Aufwachdatum
  // Echte UTC-Instants aus sleepStart/EndTimestampGMT; Anzeige in Europe/Zurich
  schlafStart: timestamp("schlaf_start", { withTimezone: true }),
  schlafEnde: timestamp("schlaf_ende", { withTimezone: true }),
  garminScore: doublePrecision("garmin_score"), // sleepScores.overall.value
  schlafDauerS: doublePrecision("schlaf_dauer_s"), // sleepTimeSeconds (ohne Wach)
  tiefS: doublePrecision("tief_s"),
  leichtS: doublePrecision("leicht_s"),
  remS: doublePrecision("rem_s"),
  wachS: doublePrecision("wach_s"),
  // Abgeleitet beim Aufbereiten (Definitionen im README „Datenmodell Schlaf")
  anzahlWachphasen: integer("anzahl_wachphasen"),
  einschlafzeitS: doublePrecision("einschlafzeit_s"),
  effizienzProz: doublePrecision("effizienz_proz"),
  raw: jsonb("raw"), // get_sleep_data kompakt (≤ ~1 MB) + optional zusatz
  hrvBaseline: jsonb("hrv_baseline"), // get_hrv_data().hrvSummary
  zuletztSynchronisiert: timestamp("zuletzt_synchronisiert", { withTimezone: true })
    .notNull()
    .defaultNow(),
  // = zuletzt_synchronisiert der aufbereiteten raw-Version; kleiner/NULL → offen
  aufbereitetAm: timestamp("aufbereitet_am", { withTimezone: true }),
});

/** Schlafphasen-, Wach- und Unruhe-Segmente (eine Zeile pro Phasenwechsel) */
export const sleepEpochen = pgTable(
  "sleep_epochen",
  {
    datum: date("datum").notNull(),
    art: text("art").notNull(), // phase | wach | bewegung
    start: timestamp("start", { withTimezone: true }).notNull(),
    dauerS: doublePrecision("dauer_s").notNull(),
    // phase: 0 Tief, 1 Leicht, 2 REM · wach: 3 · bewegung: Unruhe 1–3
    level: integer("level").notNull(),
  },
  (t) => [primaryKey({ columns: [t.datum, t.art, t.start] })]
);

/** Nacht-Zeitreihen, auf Minutenmittel reduziert */
export const sleepZeitreihen = pgTable(
  "sleep_zeitreihen",
  {
    datum: date("datum").notNull(),
    metrik: text("metrik").notNull(), // hr | spo2 | atemfrequenz | hrv | stress | body_battery | bewegung
    // [sekunden_seit_schlaf_start, wert], max. 1 Punkt pro Minute; negative
    // Sekunden = vor dem Einschlafen (Bewegung beginnt ≈1 h früher)
    punkte: jsonb("punkte").$type<[number, number][]>().notNull(),
    rohAnzahl: integer("roh_anzahl").notNull(), // gültige Rohpunkte vor der Reduktion
    rohAufloesungS: doublePrecision("roh_aufloesung_s"), // Median-Abstand der Rohpunkte
    // get_sleep_data oder der Tages-Endpunkt, aus dem die Reihe ersatzweise stammt
    quelle: text("quelle").notNull().default("get_sleep_data"),
  },
  (t) => [primaryKey({ columns: [t.datum, t.metrik] })]
);

/**
 * Gewichtsmessungen (Garmin Index S2 und andere Quellen) — eine Zeile pro
 * Wägung, Schlüssel = Garmin-samplePk. Werte unverändert aus Garmin
 * (Massen in kg umgerechnet), `raw` = Garmin-Antwort zur Messung.
 * Schreibt nur der Sync (api/_lib/sync_logic.py, sync_gewicht).
 */
export const gewichtMessungen = pgTable(
  "gewicht_messungen",
  {
    id: text("id").primaryKey(),
    zeitpunkt: timestamp("zeitpunkt", { withTimezone: true }).notNull(),
    datum: date("datum").notNull(), // Kalendertag laut Garmin (Ortszeit)
    gewichtKg: doublePrecision("gewicht_kg").notNull(),
    bmi: doublePrecision("bmi"),
    koerperfettProz: doublePrecision("koerperfett_proz"),
    koerperwasserProz: doublePrecision("koerperwasser_proz"),
    muskelmasseKg: doublePrecision("muskelmasse_kg"),
    knochenmasseKg: doublePrecision("knochenmasse_kg"),
    viszeralfett: doublePrecision("viszeralfett"),
    stoffwechselalter: doublePrecision("stoffwechselalter"),
    physiqueRating: doublePrecision("physique_rating"),
    quelle: text("quelle"), // sourceType, z. B. INDEX_SCALE
    raw: jsonb("raw"),
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("gewicht_messungen_datum_idx").on(t.datum)]
);

/**
 * Manuell ergänzte Messbedingungen je Wägung („Wie war deine Messung?").
 * Eigene Tabelle: der Garmin-Sync fasst sie nie an. null = keine Angabe.
 */
export const gewichtBedingungen = pgTable("gewicht_bedingungen", {
  messungId: text("messung_id")
    .primaryKey()
    .references(() => gewichtMessungen.id, { onDelete: "cascade" }),
  nuechtern: boolean("nuechtern"),
  vorFruehstueck: boolean("vor_fruehstueck"),
  nachToilette: boolean("nach_toilette"),
  mahlzeitVorMin: integer("mahlzeit_vor_min"),
  fluessigkeitVorMin: integer("fluessigkeit_vor_min"),
  trainingVorMin: integer("training_vor_min"),
  badSauna: boolean("bad_sauna"),
  aktualisiertAm: timestamp("aktualisiert_am", { withTimezone: true }).notNull().defaultNow(),
});

/* ------------------------------------------------------------ Garmin Wrapped
 * Jahresrückblick (features.wrapped). Jede Instanz hat ihre eigene Datenbank;
 * `athlet_id` steht trotzdem im Schlüssel, damit Status und Cache nie
 * zwischen Athleten verwechselt werden, falls zwei Instanzen je dieselbe
 * Datenbank sähen. Berechnete Werte sind jsonb mit Engine-Version und
 * Datenstand (Signatur der Eingangsdaten) — nachvollziehbar und idempotent.
 */

/** Öffnungsstatus je Athlet und Kalenderjahr (erster Klick auf „Jetzt starten") */
export const wrappedStatus = pgTable(
  "wrapped_status",
  {
    athletId: text("athlet_id").notNull(),
    jahr: integer("jahr").notNull(),
    geoeffnetAm: timestamp("geoeffnet_am", { withTimezone: true }).notNull().defaultNow(),
    /** Freigabe der Vergleichswerte dieses Jahres für die anderen Athleten; null = nicht freigegeben */
    vergleichFreigegebenAm: timestamp("vergleich_freigegeben_am", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.athletId, t.jahr] })]
);

/** Berechnetes Wrapped je Athlet und Jahr (Cache, jederzeit neu berechenbar) */
export const wrappedJahre = pgTable(
  "wrapped_jahre",
  {
    athletId: text("athlet_id").notNull(),
    jahr: integer("jahr").notNull(),
    engineVersion: integer("engine_version").notNull(),
    /** Signatur der Eingangsdaten; ändert sie sich, wird neu berechnet */
    datenstand: text("datenstand").notNull(),
    vorlaeufig: boolean("vorlaeufig").notNull(),
    /** WrappedDaten: Sport, Rekorde, Konstanz, Persona, Lifetime — ohne Gesundheit */
    daten: jsonb("daten").notNull(),
    /** WrappedGesundheit: privat, verlässt die Instanz nie */
    gesundheit: jsonb("gesundheit"),
    /** VergleichExport: nur freigegebene Aggregate (Whitelist) */
    vergleichExport: jsonb("vergleich_export"),
    /** Hash des Exports (ETag für die Partner-Instanzen) */
    exportHash: text("export_hash"),
    /** letzte Berechnung */
    berechnetAm: timestamp("berechnet_am", { withTimezone: true }).notNull().defaultNow(),
    /** letzte inhaltliche Änderung (gleiche Daten → bleibt stehen) */
    geaendertAm: timestamp("geaendert_am", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.athletId, t.jahr] })]
);

/** Zuletzt abgerufene Vergleichsexporte der anderen Instanzen (nur freigegebene Aggregate) */
export const wrappedVergleich = pgTable(
  "wrapped_vergleich",
  {
    partnerId: text("partner_id").notNull(),
    jahr: integer("jahr").notNull(),
    /** Herkunft (Basis-URL der Partnerinstanz) */
    quelle: text("quelle").notNull(),
    daten: jsonb("daten").notNull(),
    exportHash: text("export_hash").notNull(),
    abgerufenAm: timestamp("abgerufen_am", { withTimezone: true }).notNull().defaultNow(),
    geaendertAm: timestamp("geaendert_am", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.partnerId, t.jahr] })]
);
