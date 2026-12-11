-- Genauer Garmin-Übungsname je Kraftsatz (Muskelstatus, Issue #4); uebung_name
-- bleibt die Kategorie. Additiv und idempotent — auf Bens Datenbank (früher
-- drizzle/ben/0001) bereits vorhanden.
ALTER TABLE "strength_sets" ADD COLUMN IF NOT EXISTS "garmin_name" text;
