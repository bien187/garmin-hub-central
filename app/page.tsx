import { athlet, feature } from "@/config/athlet";
import { Suspense } from "react";
import { SyncButton } from "@/components/dashboard/sync-button";
import { SchlafKachel, SchlafKachelSkeleton } from "@/components/dashboard/schlaf-kachel";
import { DashboardAktuell } from "@/components/dashboard/dashboard-aktuell";
import { DashboardAnsicht } from "@/components/dashboard/dashboard-ansicht";
import { ladeDashboard } from "@/lib/server/dashboard-service";
import { heuteIso, jetztMs, syncStandText } from "@/lib/format";
import { ladeKachel } from "@/lib/server/wrapped-service";
import { WrappedArchiv, WrappedProvider, WrappedTeaser } from "@/components/wrapped/wrapped-bereich";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function DashboardPage() {
  // Wrapped-Kachel: nur Status und Sportarten (keine Berechnung); Fehler blenden sie aus
  const [d, wrapped] = await Promise.all([
    ladeDashboard(),
    feature("wrapped") ? ladeKachel().catch(() => null) : Promise.resolve(null),
  ]);
  const heute = heuteIso();
  // Text auf dem Server, damit Server- und Client-Render übereinstimmen
  const stand = d.letzterSync ? syncStandText(Date.parse(d.letzterSync), jetztMs()) : null;
  const ansicht = (
    <DashboardAnsicht
      d={d}
      heute={heute}
      aktualisierer={<DashboardAktuell />}
      kopfAktion={<SyncButton kompakt stand={stand} />}
      titelZusatz={athlet.design.easterEgg ?? undefined}
      schlafKachel={
        <Suspense fallback={<SchlafKachelSkeleton />}>
          <SchlafKachel heute={heute} />
        </Suspense>
      }
      wrappedOben={wrapped ? <WrappedTeaser /> : undefined}
      wrappedUnten={wrapped ? <WrappedArchiv /> : undefined}
    />
  );
  return wrapped ? (
    <WrappedProvider kachel={wrapped} name={athlet.anzeigename}>
      {ansicht}
    </WrappedProvider>
  ) : (
    ansicht
  );
}
