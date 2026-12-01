-- RS-Trainingssystem (Joël, garmin-hub-joel 83c7852): Tagebuch, Beschwerden,
-- Plan-Vorschläge, Dauer/feste/verschobene Einheiten. Idempotent; auf Joëls
-- Datenbank (Migration 0002_trainingssystem bereits eingespielt) ein No-op,
-- bei Ben und Jere nur leere Tabellen und Spalten mit Default.
CREATE TABLE IF NOT EXISTS "beschwerden" (
	"id" text PRIMARY KEY NOT NULL,
	"zeitpunkt" timestamp with time zone NOT NULL,
	"intensitaet" integer NOT NULL,
	"lokalisation" text NOT NULL,
	"seite" text NOT NULL,
	"art" text NOT NULL,
	"dauer_tage" double precision,
	"alltag" integer DEFAULT 0 NOT NULL,
	"training_auswirkung" text DEFAULT 'keine' NOT NULL,
	"warnsignale" jsonb,
	"notiz" text,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "plan_vorschlaege" (
	"id" text PRIMARY KEY NOT NULL,
	"datum" date NOT NULL,
	"planned_workout_id" text NOT NULL,
	"art" text NOT NULL,
	"begruendung" jsonb NOT NULL,
	"ersatz" jsonb NOT NULL,
	"status" text DEFAULT 'offen' NOT NULL,
	"vorgeschlagen_am" timestamp with time zone DEFAULT now() NOT NULL,
	"entschieden_am" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "trainings_tagebuch" (
	"id" text PRIMARY KEY NOT NULL,
	"planned_workout_id" text,
	"activity_id" bigint,
	"datum" date NOT NULL,
	"typ" text NOT NULL,
	"antworten" jsonb NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"aktualisiert_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "benchmarks" ADD COLUMN IF NOT EXISTS "erfasst_am" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "planned_workouts" ADD COLUMN IF NOT EXISTS "dauer_min" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "planned_workouts" ADD COLUMN IF NOT EXISTS "fest" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "planned_workouts" ADD COLUMN IF NOT EXISTS "verschoben_von" date;
