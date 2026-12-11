import { Abschnitt } from "@/components/ui/kachel";
import { InsightCards } from "@/components/dashboard/insight-cards";
import { TrendBereich } from "@/components/dashboard/trend-bereich";
import {
  AktivitaetenKompakt,
  Bereitschaft,
  Gesamtbilanz,
  Gesundheitswerte,
  GewichtKompakt,
  Kopf,
  WocheKompakt,
} from "@/components/dashboard/uebersicht";
import { CountdownHero } from "@/components/dashboard/countdown-hero";
import { EpWidget } from "@/components/dashboard/ep-widget";
import type { DashboardDaten } from "@/lib/server/dashboard-service";
import { formatDatumLang } from "@/lib/format";
import { aktuellePhase, epCountdown } from "@/lib/ep/phasen";
import { EP_DATUM } from "@/lib/ep/konstanten";
import { athlet } from "@/config/athlet";
import { radBlock } from "@/lib/engine/generatoren/rad-plan";
import { montagVon } from "@/lib/format";
import type { DashboardKachel } from "@/config/athletes/schema";
import { feature } from "@/config/athlet";
import { EmpfehlungCard } from "@/components/rs/empfehlung-card";
import { TagebuchErinnerung } from "@/components/rs/tagebuch-erinnerung";

/** Abschnitte, die dieser Athlet ausblendet (config: dashboard.ausgeblendet) */
const zeig = (id: DashboardKachel) => !athlet.dashboard.ausgeblendet.includes(id);
/** RS-Trainingssystem (Joël): Tagesempfehlung und Tagebuch-Erinnerung oben */
const RS_SYSTEM = feature("rsTrainingssystem");
/** Ziele mit Termin (EP, RS) zeigen den Countdown */
const MIT_ZIEL = athlet.ziel.art !== "fitness";

/**
 * Dashboard als Gesundheitsübersicht („Understated Performance") ohne
 * Datenzugriff. Die reguläre Startseite (app/page.tsx) lädt `DashboardDaten`
 * aus der DB, die öffentliche Demo (app/demo/page.tsx) reicht fiktive Daten
 * herein. Server- und client-tauglich.
 *
 * Priorität: Readiness und Body Battery → weitere Gesundheitswerte → Schlaf →
 * letzte Aktivitäten → Woche, Gewicht und Entwicklung. Das nächste Training
 * steht bewusst nur im Plan.
 *
 * Athletenspezifisch (Konfiguration): Countdown zum Ziel (EP/RS) unter dem
 * Kopf, EP-Noten (features.epModul) bzw. Gewicht (features.gewicht) neben
 * „Diese Woche", ausgeblendete Abschnitte (dashboard.ausgeblendet).
 */
export function DashboardAnsicht({
  d,
  heute,
  schlafKachel,
  kopfAktion,
  aktualisierer,
  titelZusatz,
  wrappedOben,
  wrappedUnten,
}: {
  d: DashboardDaten;
  heute: string;
  /** Abschnitt „Schlaf" (Server: Suspense + DB, Demo: fertige Daten) */
  schlafKachel: React.ReactNode;
  /** rechts im Kopf (Sync-Knopf) */
  kopfAktion?: React.ReactNode;
  /** unsichtbarer Aktualisierer (router.refresh) */
  aktualisierer?: React.ReactNode;
  /** kleiner Text neben dem Zieltitel — nur die reguläre Dashboard-Seite setzt ihn */
  titelZusatz?: string;
  /** Garmin Wrapped: grosse Teaser-Kachel unter der Gesundheitsübersicht (nur vor dem ersten Öffnen) */
  wrappedOben?: React.ReactNode;
  /** Garmin Wrapped: schmale Archiv-Kachel ganz unten (nach dem ersten Öffnen) */
  wrappedUnten?: React.ReactNode;
}) {
  const verlauf = d.gesundheitVerlauf ?? [];
  const countdown = MIT_ZIEL ? epCountdown(heute) : null;
  const phase = MIT_ZIEL ? aktuellePhase(heute) : null;
  // Rennrad-Ausrichtung (Jere, Standard): Trainingswoche statt Countdown, EP-Noten im Plan-Tab „EP"
  const radModus = athlet.features.rennrad && d.profil?.planModus !== "ep";
  const block = radModus ? radBlock(montagVon(heute)) : null;
  const zweiteSpalte =
    athlet.features.gewicht && zeig("gewicht") ? (
      <GewichtKompakt g={d.gewicht} heute={heute} />
    ) : athlet.features.epModul && !radModus && zeig("ep-noten") && d.epPrognose ? (
      <EpWidget prognose={d.epPrognose} />
    ) : null;
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 pt-5 pb-8 md:space-y-8 md:px-8 md:pt-8">
      {aktualisierer}

      <Kopf heute={heute} aktion={kopfAktion} />

      {countdown && phase && zeig("ziel") && (
        <CountdownHero
          wochen={countdown.wochen}
          tage={countdown.tage}
          vorbei={countdown.vorbei}
          epTag={countdown.epTag}
          phaseNr={phase.nr}
          phaseName={phase.name}
          epDatumLang={formatDatumLang(EP_DATUM)}
          titelZusatz={titelZusatz}
          trainingsWoche={
            block
              ? { stunden: d.konsistenz?.wochen.at(-1)?.stunden ?? 0, block: `Block-Woche ${block.woche}/4 · ${block.name}` }
              : undefined
          }
        />
      )}

      {!d.dbBereit && (
        <p className="rounded-md border border-status-orange/40 px-3 py-2 text-sm text-status-orange">
          Datenbank noch nicht erreichbar. <code>DATABASE_URL</code> setzen und die Migrationen anwenden — siehe README.
        </p>
      )}

      {/* RS-Trainingssystem: Tagesempfehlung (nur Vorschlag) und offene Tagebucheinträge */}
      {RS_SYSTEM && (
        <div className="space-y-4">
          <EmpfehlungCard />
          <TagebuchErinnerung />
        </div>
      )}

      {/* Gesundheit — oben, sofort sichtbar */}
      {(zeig("bereitschaft") || zeig("gesundheit")) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-8">
          {zeig("bereitschaft") && <Bereitschaft verlauf={verlauf} heute={heute} />}
          {zeig("gesundheit") && <Gesundheitswerte verlauf={verlauf} heute={heute} tsb={d.tsbHeute} />}
        </div>
      )}

      {/* Garmin Wrapped (features.wrapped): direkt unter Readiness/Gesundheit, vor Schlaf und Aktivitäten */}
      {wrappedOben}

      {/* Schlaf und letzte Aktivitäten */}
      {(zeig("schlaf") || zeig("aktivitaeten")) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
          {zeig("schlaf") && schlafKachel}
          {zeig("aktivitaeten") && <AktivitaetenKompakt aktivitaeten={d.letzteAktivitaeten} heute={heute} />}
        </div>
      )}

      {/* Weitere Statistiken: Woche + Gewicht (Ben) bzw. EP-Noten (EP-Modul) */}
      {(zeig("woche") || zweiteSpalte) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
          {zeig("woche") &&
            (zweiteSpalte ? (
              <WocheKompakt woche={d.woche} vorwoche={d.vorwoche} fortschritt={d.wochenFortschritt} />
            ) : (
              // ohne zweite Spalte (Joël): volle Breite
              <div className="lg:col-span-2">
                <WocheKompakt woche={d.woche} vorwoche={d.vorwoche} fortschritt={d.wochenFortschritt} />
              </div>
            ))}
          {zweiteSpalte}
        </div>
      )}

      {zeig("entwicklung") && (
        <TrendBereich
          verlauf={d.verlauf}
          fitness={d.fitness}
          acwrHeute={d.acwrHeute}
          aerob={d.aerobeLeistung ?? null}
          heute={heute}
          konsistenz={d.konsistenz}
        />
      )}

      {zeig("zusammenhaenge") && (
        <Abschnitt titel="Zusammenhänge">
          {/* lädt clientseitig: nach einem Sync (neuer Stand) neu laden */}
          <InsightCards key={d.letzterSync ?? "ohne-sync"} />
        </Abschnitt>
      )}

      {zeig("gesamtbilanz") && (
        <Gesamtbilanz allTime={d.allTime} seitText={d.allTime.seit ? `seit ${formatDatumLang(d.allTime.seit)}` : null} />
      )}

      {/* Garmin Wrapped: Archiv-Kachel ganz am Ende */}
      {wrappedUnten}
    </div>
  );
}
