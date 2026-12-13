import { athlet, feature } from "@/config/athlet";
import { Suspense } from "react";
import { SyncButton } from "@/components/dashboard/sync-button";
import { SchlafKachel, SchlafKachelSkeleton } from "@/components/dashboard/schlaf-kachel";
import { DashboardAktuell } from "@/components/dashboard/dashboard-aktuell";
import { DashboardAnsicht } from "@/components/dashboard/dashboard-ansicht";
import { ladeDashboard } from "@/lib/server/dashboard-service";
import { heuteIso, jetztMs, syncStandText } from "@/lib/format";
import { ladeKachelSicher } from "@/lib/server/wrapped-service";
import { WrappedArchiv, WrappedProvider, WrappedTeaser } from "@/components/wrapped/wrapped-bereich";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Ab dieser Ladezeit der Dashboard-Daten eine Warnung ins Log (ohne Werte) */
const LANGSAM_MS = 15_000;

export default async function DashboardPage() {
  // Diagnose: hängt das Laden, steht wenigstens das im Log (Vercel bricht nach 60 s ab)
  const start = Date.now();
  const warnung = setTimeout(() => console.warn(`Dashboard: Daten nach ${LANGSAM_MS / 1000} s noch nicht geladen`), LANGSAM_MS);
  // Wrapped-Kachel: nur Status und Sportarten, mit Zeitgrenze — sie hält das Dashboard nie auf
  const [d, wrapped] = await Promise.all([
    ladeDashboard().finally(() => clearTimeout(warnung)),
    feature("wrapped") ? ladeKachelSicher() : Promise.resolve(null),
  ]);
  if (Date.now() - start > LANGSAM_MS) console.warn(`Dashboard: Daten nach ${Date.now() - start} ms geladen`);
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
