import { athlet } from "@/config/athlet";
import { Suspense } from "react";
import { SyncButton } from "@/components/dashboard/sync-button";
import { SchlafKachel, SchlafKachelSkeleton } from "@/components/dashboard/schlaf-kachel";
import { DashboardAktuell } from "@/components/dashboard/dashboard-aktuell";
import { DashboardAnsicht } from "@/components/dashboard/dashboard-ansicht";
import { ladeDashboard } from "@/lib/server/dashboard-service";
import { heuteIso, jetztMs, syncStandText } from "@/lib/format";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function DashboardPage() {
  const d = await ladeDashboard();
  const heute = heuteIso();
  // Text auf dem Server, damit Server- und Client-Render übereinstimmen
  const stand = d.letzterSync ? syncStandText(Date.parse(d.letzterSync), jetztMs()) : null;
  return (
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
    />
  );
}
