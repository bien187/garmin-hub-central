-- Garmin Wrapped (features.wrapped): Öffnungsstatus je Athlet und Jahr,
-- berechneter Jahresrückblick (Cache mit Engine-Version und Datenstand) und
-- abgerufene Vergleichsexporte der anderen Instanzen. Additiv und idempotent.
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
	CONSTRAINT "wrapped_jahre_athlet_id_jahr_pk" PRIMARY KEY("athlet_id","jahr")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "wrapped_status" (
	"athlet_id" text NOT NULL,
	"jahr" integer NOT NULL,
	"geoeffnet_am" timestamp with time zone DEFAULT now() NOT NULL,
	"vergleich_freigegeben_am" timestamp with time zone,
	CONSTRAINT "wrapped_status_athlet_id_jahr_pk" PRIMARY KEY("athlet_id","jahr")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "wrapped_vergleich" (
	"partner_id" text NOT NULL,
	"jahr" integer NOT NULL,
	"quelle" text NOT NULL,
	"daten" jsonb NOT NULL,
	"export_hash" text NOT NULL,
	"abgerufen_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wrapped_vergleich_partner_id_jahr_pk" PRIMARY KEY("partner_id","jahr")
);
