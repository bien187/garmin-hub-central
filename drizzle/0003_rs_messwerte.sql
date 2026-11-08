CREATE TABLE IF NOT EXISTS "benchmarks" (
	"id" text PRIMARY KEY NOT NULL,
	"datum" date NOT NULL,
	"typ" text NOT NULL,
	"wert" double precision NOT NULL,
	"notiz" text
);
