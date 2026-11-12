import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, CalendarRange, TrendingUp, TrendingDown } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CountdownHero } from "@/components/dashboard/countdown-hero";
import { ReadinessCard } from "@/components/dashboard/readiness-card";
import { FitnessChart } from "@/components/dashboard/fitness-chart";
import { PaceHfChart } from "@/components/dashboard/pace-hf-chart";
import { KonsistenzCard } from "@/components/dashboard/konsistenz-card";
import { SyncButton } from "@/components/dashboard/sync-button";
import { EmpfehlungCard } from "@/components/dashboard/empfehlung-card";
import { TagebuchErinnerung } from "@/components/dashboard/tagebuch-erinnerung";
import { InsightCards } from "@/components/dashboard/insight-cards";
import { SchlafKachel, SchlafKachelSkeleton } from "@/components/dashboard/schlaf-kachel";
import { BodyMap } from "@/components/body/body-map";
import { ladeDashboard } from "@/lib/server/dashboard-service";
import { rsCountdown } from "@/lib/countdown";
import { formatDatumLang, formatDauer, formatKm, heuteIso } from "@/lib/format";
import { tsbZone } from "@/lib/engine/fitness";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const d = await ladeDashboard();
  const heute = heuteIso();
  const countdown = rsCountdown(heute, d.profil.rsDatum);

  const tsbInfo =
    d.tsbHeute == null
      ? null
      : ({
          frisch: { text: "frisch", farbe: "text-status-green" },
          produktiv: { text: "produktiv", farbe: "text-primary" },
          neutral: { text: "ermüdet", farbe: "text-status-yellow" },
          warnung: { text: "Warnung", farbe: "text-status-red" },
        }[tsbZone(d.tsbHeute)] ?? null);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      {/* Kopfzeile: RS-Countdown — das Signatur-Element (Hero-Zahl) */}
      <div className="flex items-start justify-between gap-3">
        <CountdownHero
          wochen={countdown.wochen}
          tage={countdown.tage}
          vorbei={countdown.vorbei}
          rsDatumLang={formatDatumLang(d.profil.rsDatum)}
        />
        <SyncButton kompakt />
      </div>

      {!d.dbBereit && (
        <Card className="border-status-orange/40 bg-status-orange/5">
          <CardContent className="py-4 text-sm">
            Datenbank noch nicht erreichbar. <code>DATABASE_URL</code> setzen und{" "}
            <code>pnpm db:push</code> ausführen — siehe README.
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-3 lg:grid-flow-dense">
        {/* Tagesempfehlung: Vorschlag, nie automatische Änderung */}
        <EmpfehlungCard />

        {/* Erinnerung an offene Tagebucheinträge (nur wenn welche offen sind) */}
        <TagebuchErinnerung />

        {/* Readiness */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Bereitschaft heute
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ReadinessCard daten={d.heuteHealth} />
          </CardContent>
        </Card>

        {/* Schlaf letzte Nacht — eigene Suspense-Grenze, blockiert das Dashboard nicht */}
        <Suspense fallback={<SchlafKachelSkeleton />}>
          <SchlafKachel heute={heute} />
        </Suspense>

        {/* Fortschritt: Pace bei Referenzpuls — der Kernindikator */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Fortschritt · Pace bei gleichem Puls
            </CardTitle>
          </CardHeader>
          <CardContent>
            <PaceHfChart
              daten={d.paceSerie}
              referenzPuls={d.referenzPuls}
              trendSKm={d.paceTrendSKm}
            />
          </CardContent>
        </Card>

        {/* Konsistenz + Wochenbudget */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Konsistenz · 12 Wochen
            </CardTitle>
          </CardHeader>
          <CardContent>
            <KonsistenzCard
              wochen={d.konsistenz}
              budgetMin={d.profil.wochenBudgetMin}
              streakWochen={d.streakWochen}
            />
          </CardContent>
        </Card>

        {/* Fitness-Kurve */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Fitness · 90 Tage
            </CardTitle>
            {d.tsbHeute != null && (
              <div className="flex items-baseline gap-1.5 text-right">
                <span className="stat-display text-xl">{d.tsbHeute > 0 ? "+" : ""}{d.tsbHeute}</span>
                <span
                  className={`text-[10px] font-medium uppercase tracking-[0.06em] ${tsbInfo?.farbe ?? "text-dim-foreground"}`}
                >
                  TSB · {tsbInfo?.text}
                </span>
              </div>
            )}
          </CardHeader>
          <CardContent>
            <FitnessChart daten={d.fitness} />
            {d.acwrHeute != null && (
              <p className="mt-1 text-xs text-muted-foreground">
                ACWR {d.acwrHeute.toFixed(2)}{" "}
                {d.acwrHeute > 1.5
                  ? "— rote Zone, Verletzungsrisiko!"
                  : d.acwrHeute > 1.3
                    ? "— erhöht, Umfang beobachten"
                    : "— im Sweet Spot (0.8–1.3)"}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Mini-Body-Map */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Muskelstatus
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-2">
            <Link href="/body" className="block w-full">
              <BodyMap werte={d.muskelnHeute} mini className="h-40" />
            </Link>
            <Link
              href="/body"
              className="flex items-center gap-1 text-xs text-primary hover:underline"
            >
              Details im Körper-Tab <ArrowRight className="size-3" />
            </Link>
          </CardContent>
        </Card>

        {/* Woche + letzte Aktivität + nächstes Training */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Diese Woche
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <WochenWert
                label="Lauf-km"
                wert={d.woche.km}
                vorwoche={d.vorwoche.km}
                einheit="km"
              />
              <WochenWert label="Höhenmeter" wert={d.woche.hm} vorwoche={d.vorwoche.hm} einheit="Hm" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Letzte Aktivität
            </CardTitle>
          </CardHeader>
          <CardContent>
            {d.letzteAktivitaet ? (
              <Link
                href={`/activities/${d.letzteAktivitaet.id}`}
                className="block rounded-lg bg-muted p-3 transition-colors hover:bg-muted"
              >
                <div className="truncate font-medium">
                  {d.letzteAktivitaet.name ?? d.letzteAktivitaet.typ}
                </div>
                <div className="stat-mono mt-1 text-sm text-muted-foreground">
                  {formatDauer(d.letzteAktivitaet.dauerS)}
                  {d.letzteAktivitaet.distanzM
                    ? ` · ${formatKm(d.letzteAktivitaet.distanzM)}`
                    : ""}
                </div>
              </Link>
            ) : (
              <p className="text-sm text-muted-foreground">Noch keine Aktivitäten.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Nächstes Training
            </CardTitle>
          </CardHeader>
          <CardContent>
            {d.naechsteEinheit ? (
              <Link
                href="/plan"
                className="block rounded-lg bg-muted p-3 transition-colors hover:bg-muted"
              >
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <CalendarRange className="size-3.5" />
                  {formatDatumLang(d.naechsteEinheit.datum)}
                </div>
                <div className="mt-1 truncate font-medium">{d.naechsteEinheit.titel}</div>
              </Link>
            ) : (
              <Link href="/plan" className="text-sm text-primary hover:underline">
                Noch kein Plan — jetzt Woche generieren
              </Link>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Insights */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Insights
          </CardTitle>
        </CardHeader>
        <CardContent>
          <InsightCards />
        </CardContent>
      </Card>
    </div>
  );
}

function WochenWert({
  label,
  wert,
  vorwoche,
  einheit,
}: {
  label: string;
  wert: number;
  vorwoche: number;
  einheit: string;
}) {
  const diff = vorwoche > 0 ? ((wert - vorwoche) / vorwoche) * 100 : null;
  return (
    <div className="rounded-lg bg-muted p-3">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="stat-display text-2xl">
        {wert}
        <span className="ml-1 text-sm text-muted-foreground">{einheit}</span>
      </div>
      {diff != null && (
        <div
          className={`flex items-center gap-1 text-xs ${diff >= 0 ? "text-status-green" : "text-status-orange"}`}
        >
          {diff >= 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
          {diff >= 0 ? "+" : ""}
          {diff.toFixed(0)} % vs. Vorwoche
        </div>
      )}
    </div>
  );
}
