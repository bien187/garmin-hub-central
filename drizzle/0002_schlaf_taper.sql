-- Erweiterte Schlafanalyse (Phasen, Zeiten, HF, SpO2, Atemfrequenz) und
-- Begründung automatischer Plan-Anpassungen (Taper/Ermüdung).
-- Idempotent, damit die Datei auf gewachsenen wie auf frischen Datenbanken läuft.
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "leichtschlaf_s" double precision;--> statement-breakpoint
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "wach_s" double precision;--> statement-breakpoint
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "schlaf_start" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "schlaf_ende" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "schlaf_phasen" jsonb;--> statement-breakpoint
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "schlaf_hr" jsonb;--> statement-breakpoint
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "spo2" double precision;--> statement-breakpoint
ALTER TABLE "daily_health" ADD COLUMN IF NOT EXISTS "atemfrequenz" double precision;--> statement-breakpoint
ALTER TABLE "planned_workouts" ADD COLUMN IF NOT EXISTS "anpassungs_grund" text;
