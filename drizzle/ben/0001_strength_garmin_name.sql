-- Branch ben (docs/BEN.md): genauer Garmin-Übungsname je Kraftsatz (Issue #4).
-- Idempotent und nur ergänzend; uebung_name bleibt die Kategorie.
ALTER TABLE "strength_sets" ADD COLUMN IF NOT EXISTS "garmin_name" text;
