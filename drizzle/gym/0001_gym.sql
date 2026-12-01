-- Gym-Bereich (persönliche Erweiterung, Branch ben, docs/GYM.md).
-- Handgeschrieben und idempotent (IF NOT EXISTS), nur ergänzend; Schema in
-- lib/db/schema-gym.ts (Übereinstimmung prüft lib/db/__tests__/schema-gym.test.ts).
CREATE TABLE IF NOT EXISTS "gym_garmin_roh" (
	"activity_id" bigint NOT NULL REFERENCES "activities"("id"),
	"hash" text NOT NULL,
	"abgerufen_am" timestamp with time zone DEFAULT now() NOT NULL,
	"antwort" jsonb NOT NULL,
	PRIMARY KEY ("activity_id", "hash")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "gym_plaene" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"notiz" text,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"archiviert_am" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "gym_vorlagen" (
	"id" text PRIMARY KEY NOT NULL,
	"plan_id" text NOT NULL REFERENCES "gym_plaene"("id"),
	"name" text NOT NULL,
	"kurz" text,
	"position" integer DEFAULT 0 NOT NULL,
	"notiz" text,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"archiviert_am" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "gym_vorlage_uebungen" (
	"id" text PRIMARY KEY NOT NULL,
	"vorlage_id" text NOT NULL REFERENCES "gym_vorlagen"("id"),
	"position" integer NOT NULL,
	"uebung_id" text NOT NULL,
	"saetze_von" integer,
	"saetze_bis" integer,
	"wdh_von" integer,
	"wdh_bis" integer,
	"referenz_gewicht_kg" double precision,
	"geraete_einstellung" text,
	"notiz" text,
	"archiviert_am" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "gym_vorlage_uebungen_vorlage_idx" ON "gym_vorlage_uebungen" ("vorlage_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "gym_uebungen_eigen" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"aliase" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"primaer" text NOT NULL,
	"sekundaer" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"equipment" text NOT NULL,
	"kategorie" text NOT NULL,
	"beschreibung" text,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"archiviert_am" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "gym_uebung_profil" (
	"uebung_id" text PRIMARY KEY NOT NULL,
	"favorit" boolean DEFAULT false NOT NULL,
	"notiz" text,
	"geraete_einstellung" text,
	"referenz_gewicht_kg" double precision,
	"aktualisiert_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "gym_workouts" (
	"id" text PRIMARY KEY NOT NULL,
	"activity_id" bigint NOT NULL REFERENCES "activities"("id"),
	"roh_hash" text NOT NULL,
	"datum" date NOT NULL,
	"start_zeit" timestamp with time zone NOT NULL,
	"dauer_s" double precision,
	"plan_id" text REFERENCES "gym_plaene"("id"),
	"vorlage_id" text REFERENCES "gym_vorlagen"("id"),
	"vorlage_snapshot" jsonb,
	"status" text DEFAULT 'pruefen' NOT NULL,
	"match_score" double precision,
	"match_details" jsonb,
	"matcher_version" integer DEFAULT 0 NOT NULL,
	"hinweis" text,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"aktualisiert_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "gym_workouts_activity_idx" ON "gym_workouts" ("activity_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "gym_workouts_datum_idx" ON "gym_workouts" ("datum");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "gym_workout_uebungen" (
	"id" text PRIMARY KEY NOT NULL,
	"workout_id" text NOT NULL REFERENCES "gym_workouts"("id") ON DELETE CASCADE,
	"position" integer NOT NULL,
	"uebung_id" text,
	"vorlage_uebung_id" text REFERENCES "gym_vorlage_uebungen"("id"),
	"garmin_kategorie" text,
	"garmin_name" text,
	"garmin_wahrscheinlichkeit" double precision,
	"status" text DEFAULT 'ungeplant' NOT NULL,
	"zuordnung" text DEFAULT 'offen' NOT NULL,
	"score" double precision
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "gym_workout_uebungen_workout_idx" ON "gym_workout_uebungen" ("workout_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "gym_saetze" (
	"id" text PRIMARY KEY NOT NULL,
	"workout_id" text NOT NULL REFERENCES "gym_workouts"("id") ON DELETE CASCADE,
	"workout_uebung_id" text NOT NULL REFERENCES "gym_workout_uebungen"("id") ON DELETE CASCADE,
	"garmin_satz_index" integer,
	"position" integer NOT NULL,
	"wdh" integer,
	"gewicht_kg" double precision,
	"dauer_s" double precision,
	"start_zeit" timestamp with time zone,
	"korrigiert" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "gym_saetze_garmin_idx" ON "gym_saetze" ("workout_id", "garmin_satz_index");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "gym_saetze_uebung_idx" ON "gym_saetze" ("workout_uebung_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "gym_aliase" (
	"id" text PRIMARY KEY NOT NULL,
	"garmin_schluessel" text NOT NULL,
	"vorlage_id" text DEFAULT '' NOT NULL,
	"uebung_id" text NOT NULL,
	"anzahl" integer DEFAULT 1 NOT NULL,
	"aktualisiert_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "gym_aliase_schluessel_idx" ON "gym_aliase" ("garmin_schluessel", "vorlage_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "gym_korrekturen" (
	"id" text PRIMARY KEY NOT NULL,
	"workout_id" text REFERENCES "gym_workouts"("id"),
	"ziel" text NOT NULL,
	"ziel_id" text NOT NULL,
	"feld" text NOT NULL,
	"alt" jsonb,
	"neu" jsonb,
	"zeitpunkt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "gym_korrekturen_workout_idx" ON "gym_korrekturen" ("workout_id");
