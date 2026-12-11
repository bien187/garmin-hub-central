-- ERZEUGT von scripts/db/erzeuge-angleichen.mjs — nicht von Hand ändern.
--> statement-breakpoint
-- Idempotent: legt fehlende Tabellen, Spalten, Indexe und Fremdschlüssel an, ändert/löscht nie etwas.
--> statement-breakpoint
-- NOT NULL ohne Default wird bei nachträglich ergänzten Spalten nicht erzwungen (bestehende Zeilen).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "activities" (
	"id" bigint NOT NULL,
	"typ" text NOT NULL,
	"name" text,
	"start_zeit" timestamp with time zone NOT NULL,
	"dauer_s" double precision NOT NULL,
	"distanz_m" double precision,
	"hm_auf" double precision,
	"hm_ab" double precision,
	"avg_hr" double precision,
	"max_hr" double precision,
	"avg_pace" double precision,
	"kalorien" double precision,
	"avg_kadenz" double precision,
	"trainingseffekt_aerob" double precision,
	"trainingseffekt_anaerob" double precision,
	"vo2max_wert" double precision,
	"geraet" text,
	"polyline" text,
	"raw" jsonb,
	"deleted_at" timestamp with time zone,
	"synced_at" timestamp with time zone,
	"manual_muscle_template" text,
	PRIMARY KEY (id)
);
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "id" bigint;
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "typ" text;
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "name" text;
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "start_zeit" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "dauer_s" double precision;
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "distanz_m" double precision;
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "hm_auf" double precision;
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "hm_ab" double precision;
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "avg_hr" double precision;
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "max_hr" double precision;
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "avg_pace" double precision;
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "kalorien" double precision;
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "avg_kadenz" double precision;
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "trainingseffekt_aerob" double precision;
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "trainingseffekt_anaerob" double precision;
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "vo2max_wert" double precision;
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "geraet" text;
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "polyline" text;
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "raw" jsonb;
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "deleted_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "synced_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "manual_muscle_template" text;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "activity_streams" (
	"activity_id" bigint NOT NULL,
	"zeit_s" jsonb,
	"lat" jsonb,
	"lng" jsonb,
	"ele" jsonb,
	"hr" jsonb,
	"pace_s_km" jsonb,
	"kadenz" jsonb,
	"distanz_m" jsonb,
	PRIMARY KEY (activity_id)
);
--> statement-breakpoint
ALTER TABLE "activity_streams" ADD COLUMN IF NOT EXISTS "activity_id" bigint;
--> statement-breakpoint
ALTER TABLE "activity_streams" ADD COLUMN IF NOT EXISTS "zeit_s" jsonb;
--> statement-breakpoint
ALTER TABLE "activity_streams" ADD COLUMN IF NOT EXISTS "lat" jsonb;
--> statement-breakpoint
ALTER TABLE "activity_streams" ADD COLUMN IF NOT EXISTS "lng" jsonb;
--> statement-breakpoint
ALTER TABLE "activity_streams" ADD COLUMN IF NOT EXISTS "ele" jsonb;
--> statement-breakpoint
ALTER TABLE "activity_streams" ADD COLUMN IF NOT EXISTS "hr" jsonb;
--> statement-breakpoint
ALTER TABLE "activity_streams" ADD COLUMN IF NOT EXISTS "pace_s_km" jsonb;
--> statement-breakpoint
ALTER TABLE "activity_streams" ADD COLUMN IF NOT EXISTS "kadenz" jsonb;
--> statement-breakpoint
ALTER TABLE "activity_streams" ADD COLUMN IF NOT EXISTS "distanz_m" jsonb;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app_settings" (
	"key" text NOT NULL,
	"value" jsonb NOT NULL,
	PRIMARY KEY (key)
);
--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN IF NOT EXISTS "key" text;
--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN IF NOT EXISTS "value" jsonb;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "benchmarks" (
	"id" text NOT NULL,
	"datum" date NOT NULL,
	"typ" text NOT NULL,
	"wert" double precision NOT NULL,
	"notiz" text,
	"erfasst_am" timestamp with time zone,
	PRIMARY KEY (id)
);
--> statement-breakpoint
ALTER TABLE "benchmarks" ADD COLUMN IF NOT EXISTS "id" text;
--> statement-breakpoint
ALTER TABLE "benchmarks" ADD COLUMN IF NOT EXISTS "datum" date;
--> statement-breakpoint
ALTER TABLE "benchmarks" ADD COLUMN IF NOT EXISTS "typ" text;
--> statement-breakpoint
ALTER TABLE "benchmarks" ADD COLUMN IF NOT EXISTS "wert" double precision;
--> statement-breakpoint
ALTER TABLE "benchmarks" ADD COLUMN IF NOT EXISTS "notiz" text;
--> statement-breakpoint
ALTER TABLE "benchmarks" ADD COLUMN IF NOT EXISTS "erfasst_am" timestamp with time zone;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "beschwerden" (
	"id" text NOT NULL,
	"zeitpunkt" timestamp with time zone NOT NULL,
	"intensitaet" integer NOT NULL,
	"lokalisation" text NOT NULL,
	"seite" text NOT NULL,
	"art" text NOT NULL,
	"dauer_tage" double precision,
	"alltag" integer DEFAULT 0 NOT NULL,
	"training_auswirkung" text DEFAULT 'keine'::text NOT NULL,
	"warnsignale" jsonb,
	"notiz" text,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	PRIMARY KEY (id)
);
--> statement-breakpoint
ALTER TABLE "beschwerden" ADD COLUMN IF NOT EXISTS "id" text;
--> statement-breakpoint
ALTER TABLE "beschwerden" ADD COLUMN IF NOT EXISTS "zeitpunkt" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "beschwerden" ADD COLUMN IF NOT EXISTS "intensitaet" integer;
--> statement-breakpoint
ALTER TABLE "beschwerden" ADD COLUMN IF NOT EXISTS "lokalisation" text;
--> statement-breakpoint
ALTER TABLE "beschwerden" ADD COLUMN IF NOT EXISTS "seite" text;
--> statement-breakpoint
ALTER TABLE "beschwerden" ADD COLUMN IF NOT EXISTS "art" text;
--> statement-breakpoint
ALTER TABLE "beschwerden" ADD COLUMN IF NOT EXISTS "dauer_tage" double precision;
--> statement-breakpoint
ALTER TABLE "beschwerden" ADD COLUMN IF NOT EXISTS "alltag" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "beschwerden" ADD COLUMN IF NOT EXISTS "training_auswirkung" text DEFAULT 'keine'::text NOT NULL;
--> statement-breakpoint
ALTER TABLE "beschwerden" ADD COLUMN IF NOT EXISTS "warnsignale" jsonb;
--> statement-breakpoint
ALTER TABLE "beschwerden" ADD COLUMN IF NOT EXISTS "notiz" text;
--> statement-breakpoint
ALTER TABLE "beschwerden" ADD COLUMN IF NOT EXISTS "erstellt_am" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "computed_daily" (
	"datum" date NOT NULL,
	"trimp_gesamt" double precision DEFAULT 0 NOT NULL,
	"ctl" double precision DEFAULT 0 NOT NULL,
	"atl" double precision DEFAULT 0 NOT NULL,
	"tsb" double precision DEFAULT 0 NOT NULL,
	"acwr" double precision,
	"lauf_km" double precision DEFAULT 0 NOT NULL,
	"hm" double precision DEFAULT 0 NOT NULL,
	"effizienz_index" double precision,
	"pace_ref_hr_s_km" double precision,
	"pace_ref_hr_sekunden" double precision,
	PRIMARY KEY (datum)
);
--> statement-breakpoint
ALTER TABLE "computed_daily" ADD COLUMN IF NOT EXISTS "datum" date;
--> statement-breakpoint
ALTER TABLE "computed_daily" ADD COLUMN IF NOT EXISTS "trimp_gesamt" double precision DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "computed_daily" ADD COLUMN IF NOT EXISTS "ctl" double precision DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "computed_daily" ADD COLUMN IF NOT EXISTS "atl" double precision DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "computed_daily" ADD COLUMN IF NOT EXISTS "tsb" double precision DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "computed_daily" ADD COLUMN IF NOT EXISTS "acwr" double precision;
--> statement-breakpoint
ALTER TABLE "computed_daily" ADD COLUMN IF NOT EXISTS "lauf_km" double precision DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "computed_daily" ADD COLUMN IF NOT EXISTS "hm" double precision DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "computed_daily" ADD COLUMN IF NOT EXISTS "effizienz_index" double precision;
--> statement-breakpoint
ALTER TABLE "computed_daily" ADD COLUMN IF NOT EXISTS "pace_ref_hr_s_km" double precision;
--> statement-breakpoint
ALTER TABLE "computed_daily" ADD COLUMN IF NOT EXISTS "pace_ref_hr_sekunden" double precision;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "courses" (
	"id" text NOT NULL,
	"name" text NOT NULL,
	"geojson" jsonb NOT NULL,
	"distanz_m" double precision NOT NULL,
	"hm_auf" double precision DEFAULT 0 NOT NULL,
	"hm_ab" double precision DEFAULT 0 NOT NULL,
	"garmin_course_id" bigint,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	PRIMARY KEY (id)
);
--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN IF NOT EXISTS "id" text;
--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN IF NOT EXISTS "name" text;
--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN IF NOT EXISTS "geojson" jsonb;
--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN IF NOT EXISTS "distanz_m" double precision;
--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN IF NOT EXISTS "hm_auf" double precision DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN IF NOT EXISTS "hm_ab" double precision DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN IF NOT EXISTS "garmin_course_id" bigint;
--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN IF NOT EXISTS "erstellt_am" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "daily_health" (
	"datum" date NOT NULL,
	"ruhepuls" double precision,
	"hrv_letzte_nacht" double precision,
	"hrv_status" text,
	"schlaf_dauer_s" double precision,
	"schlaf_score" double precision,
	"tiefschlaf_s" double precision,
	"rem_s" double precision,
	"stress_avg" double precision,
	"body_battery_min" double precision,
	"body_battery_max" double precision,
	"schritte" integer,
	"training_readiness" double precision,
	"raw" jsonb,
	PRIMARY KEY (datum)
);
--> statement-breakpoint
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "datum" date;
--> statement-breakpoint
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "ruhepuls" double precision;
--> statement-breakpoint
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "hrv_letzte_nacht" double precision;
--> statement-breakpoint
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "hrv_status" text;
--> statement-breakpoint
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "schlaf_dauer_s" double precision;
--> statement-breakpoint
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "schlaf_score" double precision;
--> statement-breakpoint
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "tiefschlaf_s" double precision;
--> statement-breakpoint
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "rem_s" double precision;
--> statement-breakpoint
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "stress_avg" double precision;
--> statement-breakpoint
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "body_battery_min" double precision;
--> statement-breakpoint
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "body_battery_max" double precision;
--> statement-breakpoint
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "schritte" integer;
--> statement-breakpoint
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "training_readiness" double precision;
--> statement-breakpoint
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "raw" jsonb;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ep_benchmarks" (
	"id" text NOT NULL,
	"datum" date NOT NULL,
	"disziplin" text NOT NULL,
	"wert" double precision NOT NULL,
	"notiz" text,
	PRIMARY KEY (id)
);
--> statement-breakpoint
ALTER TABLE "ep_benchmarks" ADD COLUMN IF NOT EXISTS "id" text;
--> statement-breakpoint
ALTER TABLE "ep_benchmarks" ADD COLUMN IF NOT EXISTS "datum" date;
--> statement-breakpoint
ALTER TABLE "ep_benchmarks" ADD COLUMN IF NOT EXISTS "disziplin" text;
--> statement-breakpoint
ALTER TABLE "ep_benchmarks" ADD COLUMN IF NOT EXISTS "wert" double precision;
--> statement-breakpoint
ALTER TABLE "ep_benchmarks" ADD COLUMN IF NOT EXISTS "notiz" text;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "garmin_tokens" (
	"id" text DEFAULT 'default'::text NOT NULL,
	"token_enc" text NOT NULL,
	"aktualisiert" timestamp with time zone DEFAULT now() NOT NULL,
	PRIMARY KEY (id)
);
--> statement-breakpoint
ALTER TABLE "garmin_tokens" ADD COLUMN IF NOT EXISTS "id" text DEFAULT 'default'::text NOT NULL;
--> statement-breakpoint
ALTER TABLE "garmin_tokens" ADD COLUMN IF NOT EXISTS "token_enc" text;
--> statement-breakpoint
ALTER TABLE "garmin_tokens" ADD COLUMN IF NOT EXISTS "aktualisiert" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "gewicht_bedingungen" (
	"messung_id" text NOT NULL,
	"nuechtern" boolean,
	"vor_fruehstueck" boolean,
	"nach_toilette" boolean,
	"mahlzeit_vor_min" integer,
	"fluessigkeit_vor_min" integer,
	"training_vor_min" integer,
	"bad_sauna" boolean,
	"aktualisiert_am" timestamp with time zone DEFAULT now() NOT NULL,
	PRIMARY KEY (messung_id)
);
--> statement-breakpoint
ALTER TABLE "gewicht_bedingungen" ADD COLUMN IF NOT EXISTS "messung_id" text;
--> statement-breakpoint
ALTER TABLE "gewicht_bedingungen" ADD COLUMN IF NOT EXISTS "nuechtern" boolean;
--> statement-breakpoint
ALTER TABLE "gewicht_bedingungen" ADD COLUMN IF NOT EXISTS "vor_fruehstueck" boolean;
--> statement-breakpoint
ALTER TABLE "gewicht_bedingungen" ADD COLUMN IF NOT EXISTS "nach_toilette" boolean;
--> statement-breakpoint
ALTER TABLE "gewicht_bedingungen" ADD COLUMN IF NOT EXISTS "mahlzeit_vor_min" integer;
--> statement-breakpoint
ALTER TABLE "gewicht_bedingungen" ADD COLUMN IF NOT EXISTS "fluessigkeit_vor_min" integer;
--> statement-breakpoint
ALTER TABLE "gewicht_bedingungen" ADD COLUMN IF NOT EXISTS "training_vor_min" integer;
--> statement-breakpoint
ALTER TABLE "gewicht_bedingungen" ADD COLUMN IF NOT EXISTS "bad_sauna" boolean;
--> statement-breakpoint
ALTER TABLE "gewicht_bedingungen" ADD COLUMN IF NOT EXISTS "aktualisiert_am" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "gewicht_messungen" (
	"id" text NOT NULL,
	"zeitpunkt" timestamp with time zone NOT NULL,
	"datum" date NOT NULL,
	"gewicht_kg" double precision NOT NULL,
	"bmi" double precision,
	"koerperfett_proz" double precision,
	"koerperwasser_proz" double precision,
	"muskelmasse_kg" double precision,
	"knochenmasse_kg" double precision,
	"viszeralfett" double precision,
	"stoffwechselalter" double precision,
	"physique_rating" double precision,
	"quelle" text,
	"raw" jsonb,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL,
	PRIMARY KEY (id)
);
--> statement-breakpoint
ALTER TABLE "gewicht_messungen" ADD COLUMN IF NOT EXISTS "id" text;
--> statement-breakpoint
ALTER TABLE "gewicht_messungen" ADD COLUMN IF NOT EXISTS "zeitpunkt" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "gewicht_messungen" ADD COLUMN IF NOT EXISTS "datum" date;
--> statement-breakpoint
ALTER TABLE "gewicht_messungen" ADD COLUMN IF NOT EXISTS "gewicht_kg" double precision;
--> statement-breakpoint
ALTER TABLE "gewicht_messungen" ADD COLUMN IF NOT EXISTS "bmi" double precision;
--> statement-breakpoint
ALTER TABLE "gewicht_messungen" ADD COLUMN IF NOT EXISTS "koerperfett_proz" double precision;
--> statement-breakpoint
ALTER TABLE "gewicht_messungen" ADD COLUMN IF NOT EXISTS "koerperwasser_proz" double precision;
--> statement-breakpoint
ALTER TABLE "gewicht_messungen" ADD COLUMN IF NOT EXISTS "muskelmasse_kg" double precision;
--> statement-breakpoint
ALTER TABLE "gewicht_messungen" ADD COLUMN IF NOT EXISTS "knochenmasse_kg" double precision;
--> statement-breakpoint
ALTER TABLE "gewicht_messungen" ADD COLUMN IF NOT EXISTS "viszeralfett" double precision;
--> statement-breakpoint
ALTER TABLE "gewicht_messungen" ADD COLUMN IF NOT EXISTS "stoffwechselalter" double precision;
--> statement-breakpoint
ALTER TABLE "gewicht_messungen" ADD COLUMN IF NOT EXISTS "physique_rating" double precision;
--> statement-breakpoint
ALTER TABLE "gewicht_messungen" ADD COLUMN IF NOT EXISTS "quelle" text;
--> statement-breakpoint
ALTER TABLE "gewicht_messungen" ADD COLUMN IF NOT EXISTS "raw" jsonb;
--> statement-breakpoint
ALTER TABLE "gewicht_messungen" ADD COLUMN IF NOT EXISTS "synced_at" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "muscle_state" (
	"datum" date NOT NULL,
	"muskel_id" text NOT NULL,
	"restbelastung_prozent" double precision NOT NULL,
	PRIMARY KEY (datum, muskel_id)
);
--> statement-breakpoint
ALTER TABLE "muscle_state" ADD COLUMN IF NOT EXISTS "datum" date;
--> statement-breakpoint
ALTER TABLE "muscle_state" ADD COLUMN IF NOT EXISTS "muskel_id" text;
--> statement-breakpoint
ALTER TABLE "muscle_state" ADD COLUMN IF NOT EXISTS "restbelastung_prozent" double precision;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "plan_vorschlaege" (
	"id" text NOT NULL,
	"datum" date NOT NULL,
	"planned_workout_id" text NOT NULL,
	"art" text NOT NULL,
	"begruendung" jsonb NOT NULL,
	"ersatz" jsonb NOT NULL,
	"status" text DEFAULT 'offen'::text NOT NULL,
	"vorgeschlagen_am" timestamp with time zone DEFAULT now() NOT NULL,
	"entschieden_am" timestamp with time zone,
	PRIMARY KEY (id)
);
--> statement-breakpoint
ALTER TABLE "plan_vorschlaege" ADD COLUMN IF NOT EXISTS "id" text;
--> statement-breakpoint
ALTER TABLE "plan_vorschlaege" ADD COLUMN IF NOT EXISTS "datum" date;
--> statement-breakpoint
ALTER TABLE "plan_vorschlaege" ADD COLUMN IF NOT EXISTS "planned_workout_id" text;
--> statement-breakpoint
ALTER TABLE "plan_vorschlaege" ADD COLUMN IF NOT EXISTS "art" text;
--> statement-breakpoint
ALTER TABLE "plan_vorschlaege" ADD COLUMN IF NOT EXISTS "begruendung" jsonb;
--> statement-breakpoint
ALTER TABLE "plan_vorschlaege" ADD COLUMN IF NOT EXISTS "ersatz" jsonb;
--> statement-breakpoint
ALTER TABLE "plan_vorschlaege" ADD COLUMN IF NOT EXISTS "status" text DEFAULT 'offen'::text NOT NULL;
--> statement-breakpoint
ALTER TABLE "plan_vorschlaege" ADD COLUMN IF NOT EXISTS "vorgeschlagen_am" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
ALTER TABLE "plan_vorschlaege" ADD COLUMN IF NOT EXISTS "entschieden_am" timestamp with time zone;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "planned_workouts" (
	"id" text NOT NULL,
	"datum" date NOT NULL,
	"phase" integer NOT NULL,
	"typ" text NOT NULL,
	"titel" text NOT NULL,
	"beschreibung" text,
	"struktur" jsonb,
	"erwarteter_trimp" double precision,
	"garmin_workout_id" bigint,
	"status" text DEFAULT 'geplant'::text NOT NULL,
	"matched_activity_id" bigint,
	"garmin_schedule_id" bigint,
	"sync_to_garmin" boolean DEFAULT true NOT NULL,
	"dauer_min" integer DEFAULT 0 NOT NULL,
	"fest" boolean DEFAULT false NOT NULL,
	"verschoben_von" date,
	PRIMARY KEY (id)
);
--> statement-breakpoint
ALTER TABLE "planned_workouts" ADD COLUMN IF NOT EXISTS "id" text;
--> statement-breakpoint
ALTER TABLE "planned_workouts" ADD COLUMN IF NOT EXISTS "datum" date;
--> statement-breakpoint
ALTER TABLE "planned_workouts" ADD COLUMN IF NOT EXISTS "phase" integer;
--> statement-breakpoint
ALTER TABLE "planned_workouts" ADD COLUMN IF NOT EXISTS "typ" text;
--> statement-breakpoint
ALTER TABLE "planned_workouts" ADD COLUMN IF NOT EXISTS "titel" text;
--> statement-breakpoint
ALTER TABLE "planned_workouts" ADD COLUMN IF NOT EXISTS "beschreibung" text;
--> statement-breakpoint
ALTER TABLE "planned_workouts" ADD COLUMN IF NOT EXISTS "struktur" jsonb;
--> statement-breakpoint
ALTER TABLE "planned_workouts" ADD COLUMN IF NOT EXISTS "erwarteter_trimp" double precision;
--> statement-breakpoint
ALTER TABLE "planned_workouts" ADD COLUMN IF NOT EXISTS "garmin_workout_id" bigint;
--> statement-breakpoint
ALTER TABLE "planned_workouts" ADD COLUMN IF NOT EXISTS "status" text DEFAULT 'geplant'::text NOT NULL;
--> statement-breakpoint
ALTER TABLE "planned_workouts" ADD COLUMN IF NOT EXISTS "matched_activity_id" bigint;
--> statement-breakpoint
ALTER TABLE "planned_workouts" ADD COLUMN IF NOT EXISTS "garmin_schedule_id" bigint;
--> statement-breakpoint
ALTER TABLE "planned_workouts" ADD COLUMN IF NOT EXISTS "sync_to_garmin" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
ALTER TABLE "planned_workouts" ADD COLUMN IF NOT EXISTS "dauer_min" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "planned_workouts" ADD COLUMN IF NOT EXISTS "fest" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "planned_workouts" ADD COLUMN IF NOT EXISTS "verschoben_von" date;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "rate_limits" (
	"key" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"window_start" timestamp with time zone DEFAULT now() NOT NULL,
	PRIMARY KEY (key)
);
--> statement-breakpoint
ALTER TABLE "rate_limits" ADD COLUMN IF NOT EXISTS "key" text;
--> statement-breakpoint
ALTER TABLE "rate_limits" ADD COLUMN IF NOT EXISTS "count" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "rate_limits" ADD COLUMN IF NOT EXISTS "window_start" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sleep_epochen" (
	"datum" date NOT NULL,
	"art" text NOT NULL,
	"start" timestamp with time zone NOT NULL,
	"dauer_s" double precision NOT NULL,
	"level" integer NOT NULL,
	PRIMARY KEY (datum, art, start)
);
--> statement-breakpoint
ALTER TABLE "sleep_epochen" ADD COLUMN IF NOT EXISTS "datum" date;
--> statement-breakpoint
ALTER TABLE "sleep_epochen" ADD COLUMN IF NOT EXISTS "art" text;
--> statement-breakpoint
ALTER TABLE "sleep_epochen" ADD COLUMN IF NOT EXISTS "start" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "sleep_epochen" ADD COLUMN IF NOT EXISTS "dauer_s" double precision;
--> statement-breakpoint
ALTER TABLE "sleep_epochen" ADD COLUMN IF NOT EXISTS "level" integer;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sleep_nights" (
	"datum" date NOT NULL,
	"schlaf_start" timestamp with time zone,
	"schlaf_ende" timestamp with time zone,
	"garmin_score" double precision,
	"schlaf_dauer_s" double precision,
	"tief_s" double precision,
	"leicht_s" double precision,
	"rem_s" double precision,
	"wach_s" double precision,
	"anzahl_wachphasen" integer,
	"einschlafzeit_s" double precision,
	"effizienz_proz" double precision,
	"raw" jsonb,
	"hrv_baseline" jsonb,
	"zuletzt_synchronisiert" timestamp with time zone DEFAULT now() NOT NULL,
	"aufbereitet_am" timestamp with time zone,
	PRIMARY KEY (datum)
);
--> statement-breakpoint
ALTER TABLE "sleep_nights" ADD COLUMN IF NOT EXISTS "datum" date;
--> statement-breakpoint
ALTER TABLE "sleep_nights" ADD COLUMN IF NOT EXISTS "schlaf_start" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "sleep_nights" ADD COLUMN IF NOT EXISTS "schlaf_ende" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "sleep_nights" ADD COLUMN IF NOT EXISTS "garmin_score" double precision;
--> statement-breakpoint
ALTER TABLE "sleep_nights" ADD COLUMN IF NOT EXISTS "schlaf_dauer_s" double precision;
--> statement-breakpoint
ALTER TABLE "sleep_nights" ADD COLUMN IF NOT EXISTS "tief_s" double precision;
--> statement-breakpoint
ALTER TABLE "sleep_nights" ADD COLUMN IF NOT EXISTS "leicht_s" double precision;
--> statement-breakpoint
ALTER TABLE "sleep_nights" ADD COLUMN IF NOT EXISTS "rem_s" double precision;
--> statement-breakpoint
ALTER TABLE "sleep_nights" ADD COLUMN IF NOT EXISTS "wach_s" double precision;
--> statement-breakpoint
ALTER TABLE "sleep_nights" ADD COLUMN IF NOT EXISTS "anzahl_wachphasen" integer;
--> statement-breakpoint
ALTER TABLE "sleep_nights" ADD COLUMN IF NOT EXISTS "einschlafzeit_s" double precision;
--> statement-breakpoint
ALTER TABLE "sleep_nights" ADD COLUMN IF NOT EXISTS "effizienz_proz" double precision;
--> statement-breakpoint
ALTER TABLE "sleep_nights" ADD COLUMN IF NOT EXISTS "raw" jsonb;
--> statement-breakpoint
ALTER TABLE "sleep_nights" ADD COLUMN IF NOT EXISTS "hrv_baseline" jsonb;
--> statement-breakpoint
ALTER TABLE "sleep_nights" ADD COLUMN IF NOT EXISTS "zuletzt_synchronisiert" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
ALTER TABLE "sleep_nights" ADD COLUMN IF NOT EXISTS "aufbereitet_am" timestamp with time zone;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sleep_zeitreihen" (
	"datum" date NOT NULL,
	"metrik" text NOT NULL,
	"punkte" jsonb NOT NULL,
	"roh_anzahl" integer NOT NULL,
	"roh_aufloesung_s" double precision,
	"quelle" text DEFAULT 'get_sleep_data'::text NOT NULL,
	PRIMARY KEY (datum, metrik)
);
--> statement-breakpoint
ALTER TABLE "sleep_zeitreihen" ADD COLUMN IF NOT EXISTS "datum" date;
--> statement-breakpoint
ALTER TABLE "sleep_zeitreihen" ADD COLUMN IF NOT EXISTS "metrik" text;
--> statement-breakpoint
ALTER TABLE "sleep_zeitreihen" ADD COLUMN IF NOT EXISTS "punkte" jsonb;
--> statement-breakpoint
ALTER TABLE "sleep_zeitreihen" ADD COLUMN IF NOT EXISTS "roh_anzahl" integer;
--> statement-breakpoint
ALTER TABLE "sleep_zeitreihen" ADD COLUMN IF NOT EXISTS "roh_aufloesung_s" double precision;
--> statement-breakpoint
ALTER TABLE "sleep_zeitreihen" ADD COLUMN IF NOT EXISTS "quelle" text DEFAULT 'get_sleep_data'::text NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "strength_sets" (
	"id" text NOT NULL,
	"activity_id" bigint NOT NULL,
	"uebung_name" text NOT NULL,
	"saetze" integer DEFAULT 1 NOT NULL,
	"wdh" integer,
	"gewicht_kg" double precision,
	"dauer_s" double precision,
	"muskelgruppen" jsonb,
	"garmin_name" text,
	PRIMARY KEY (id)
);
--> statement-breakpoint
ALTER TABLE "strength_sets" ADD COLUMN IF NOT EXISTS "id" text;
--> statement-breakpoint
ALTER TABLE "strength_sets" ADD COLUMN IF NOT EXISTS "activity_id" bigint;
--> statement-breakpoint
ALTER TABLE "strength_sets" ADD COLUMN IF NOT EXISTS "uebung_name" text;
--> statement-breakpoint
ALTER TABLE "strength_sets" ADD COLUMN IF NOT EXISTS "saetze" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE "strength_sets" ADD COLUMN IF NOT EXISTS "wdh" integer;
--> statement-breakpoint
ALTER TABLE "strength_sets" ADD COLUMN IF NOT EXISTS "gewicht_kg" double precision;
--> statement-breakpoint
ALTER TABLE "strength_sets" ADD COLUMN IF NOT EXISTS "dauer_s" double precision;
--> statement-breakpoint
ALTER TABLE "strength_sets" ADD COLUMN IF NOT EXISTS "muskelgruppen" jsonb;
--> statement-breakpoint
ALTER TABLE "strength_sets" ADD COLUMN IF NOT EXISTS "garmin_name" text;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sync_state" (
	"key" text NOT NULL,
	"value" jsonb NOT NULL,
	"aktualisiert" timestamp with time zone DEFAULT now() NOT NULL,
	PRIMARY KEY (key)
);
--> statement-breakpoint
ALTER TABLE "sync_state" ADD COLUMN IF NOT EXISTS "key" text;
--> statement-breakpoint
ALTER TABLE "sync_state" ADD COLUMN IF NOT EXISTS "value" jsonb;
--> statement-breakpoint
ALTER TABLE "sync_state" ADD COLUMN IF NOT EXISTS "aktualisiert" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "trainings_tagebuch" (
	"id" text NOT NULL,
	"planned_workout_id" text,
	"activity_id" bigint,
	"datum" date NOT NULL,
	"typ" text NOT NULL,
	"antworten" jsonb NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"aktualisiert_am" timestamp with time zone DEFAULT now() NOT NULL,
	PRIMARY KEY (id)
);
--> statement-breakpoint
ALTER TABLE "trainings_tagebuch" ADD COLUMN IF NOT EXISTS "id" text;
--> statement-breakpoint
ALTER TABLE "trainings_tagebuch" ADD COLUMN IF NOT EXISTS "planned_workout_id" text;
--> statement-breakpoint
ALTER TABLE "trainings_tagebuch" ADD COLUMN IF NOT EXISTS "activity_id" bigint;
--> statement-breakpoint
ALTER TABLE "trainings_tagebuch" ADD COLUMN IF NOT EXISTS "datum" date;
--> statement-breakpoint
ALTER TABLE "trainings_tagebuch" ADD COLUMN IF NOT EXISTS "typ" text;
--> statement-breakpoint
ALTER TABLE "trainings_tagebuch" ADD COLUMN IF NOT EXISTS "antworten" jsonb;
--> statement-breakpoint
ALTER TABLE "trainings_tagebuch" ADD COLUMN IF NOT EXISTS "erstellt_am" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
ALTER TABLE "trainings_tagebuch" ADD COLUMN IF NOT EXISTS "aktualisiert_am" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "wrapped_jahre" (
	"athlet_id" text NOT NULL,
	"jahr" integer NOT NULL,
	"engine_version" integer NOT NULL,
	"datenstand" text NOT NULL,
	"vorlaeufig" boolean NOT NULL,
	"daten" jsonb NOT NULL,
	"gesundheit" jsonb,
	"vergleich_export" jsonb,
	"export_hash" text,
	"berechnet_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL,
	PRIMARY KEY (athlet_id, jahr)
);
--> statement-breakpoint
ALTER TABLE "wrapped_jahre" ADD COLUMN IF NOT EXISTS "athlet_id" text;
--> statement-breakpoint
ALTER TABLE "wrapped_jahre" ADD COLUMN IF NOT EXISTS "jahr" integer;
--> statement-breakpoint
ALTER TABLE "wrapped_jahre" ADD COLUMN IF NOT EXISTS "engine_version" integer;
--> statement-breakpoint
ALTER TABLE "wrapped_jahre" ADD COLUMN IF NOT EXISTS "datenstand" text;
--> statement-breakpoint
ALTER TABLE "wrapped_jahre" ADD COLUMN IF NOT EXISTS "vorlaeufig" boolean;
--> statement-breakpoint
ALTER TABLE "wrapped_jahre" ADD COLUMN IF NOT EXISTS "daten" jsonb;
--> statement-breakpoint
ALTER TABLE "wrapped_jahre" ADD COLUMN IF NOT EXISTS "gesundheit" jsonb;
--> statement-breakpoint
ALTER TABLE "wrapped_jahre" ADD COLUMN IF NOT EXISTS "vergleich_export" jsonb;
--> statement-breakpoint
ALTER TABLE "wrapped_jahre" ADD COLUMN IF NOT EXISTS "export_hash" text;
--> statement-breakpoint
ALTER TABLE "wrapped_jahre" ADD COLUMN IF NOT EXISTS "berechnet_am" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
ALTER TABLE "wrapped_jahre" ADD COLUMN IF NOT EXISTS "geaendert_am" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "wrapped_status" (
	"athlet_id" text NOT NULL,
	"jahr" integer NOT NULL,
	"geoeffnet_am" timestamp with time zone DEFAULT now() NOT NULL,
	"vergleich_freigegeben_am" timestamp with time zone,
	PRIMARY KEY (athlet_id, jahr)
);
--> statement-breakpoint
ALTER TABLE "wrapped_status" ADD COLUMN IF NOT EXISTS "athlet_id" text;
--> statement-breakpoint
ALTER TABLE "wrapped_status" ADD COLUMN IF NOT EXISTS "jahr" integer;
--> statement-breakpoint
ALTER TABLE "wrapped_status" ADD COLUMN IF NOT EXISTS "geoeffnet_am" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
ALTER TABLE "wrapped_status" ADD COLUMN IF NOT EXISTS "vergleich_freigegeben_am" timestamp with time zone;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "wrapped_vergleich" (
	"partner_id" text NOT NULL,
	"jahr" integer NOT NULL,
	"quelle" text NOT NULL,
	"daten" jsonb NOT NULL,
	"export_hash" text NOT NULL,
	"abgerufen_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL,
	PRIMARY KEY (partner_id, jahr)
);
--> statement-breakpoint
ALTER TABLE "wrapped_vergleich" ADD COLUMN IF NOT EXISTS "partner_id" text;
--> statement-breakpoint
ALTER TABLE "wrapped_vergleich" ADD COLUMN IF NOT EXISTS "jahr" integer;
--> statement-breakpoint
ALTER TABLE "wrapped_vergleich" ADD COLUMN IF NOT EXISTS "quelle" text;
--> statement-breakpoint
ALTER TABLE "wrapped_vergleich" ADD COLUMN IF NOT EXISTS "daten" jsonb;
--> statement-breakpoint
ALTER TABLE "wrapped_vergleich" ADD COLUMN IF NOT EXISTS "export_hash" text;
--> statement-breakpoint
ALTER TABLE "wrapped_vergleich" ADD COLUMN IF NOT EXISTS "abgerufen_am" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
ALTER TABLE "wrapped_vergleich" ADD COLUMN IF NOT EXISTS "geaendert_am" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS gewicht_messungen_datum_idx ON public.gewicht_messungen USING btree (datum);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS muscle_state_datum_muskel_id_pk ON public.muscle_state USING btree (datum, muskel_id);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS sleep_epochen_datum_art_start_pk ON public.sleep_epochen USING btree (datum, art, start);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS sleep_zeitreihen_datum_metrik_pk ON public.sleep_zeitreihen USING btree (datum, metrik);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS wrapped_jahre_athlet_id_jahr_pk ON public.wrapped_jahre USING btree (athlet_id, jahr);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS wrapped_status_athlet_id_jahr_pk ON public.wrapped_status USING btree (athlet_id, jahr);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS wrapped_vergleich_partner_id_jahr_pk ON public.wrapped_vergleich USING btree (partner_id, jahr);
--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gewicht_bedingungen_messung_id_gewicht_messungen_id_fk') THEN ALTER TABLE "gewicht_bedingungen" ADD CONSTRAINT "gewicht_bedingungen_messung_id_gewicht_messungen_id_fk" FOREIGN KEY (messung_id) REFERENCES gewicht_messungen(id) ON DELETE CASCADE; END IF; END $$;
