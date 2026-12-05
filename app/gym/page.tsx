import { notFound } from "next/navigation";
import { feature } from "@/config/athlet";
import { SyncButton } from "@/components/dashboard/sync-button";
import { GymUebersichtAnsicht } from "@/components/gym/gym-uebersicht";
import { getDb } from "@/lib/db";
import { heuteIso } from "@/lib/format";
import { ladeGymUebersicht } from "@/lib/gym/server/ansicht";
import type { GymDb } from "@/lib/gym/server/import";

export const dynamic = "force-dynamic";
export const metadata = { title: "Gym" };

/** Gym-Bereich (features.gym, nur Branch ben — docs/GYM.md) */
export default async function GymPage() {
  if (!feature("gym")) notFound();
  const heute = heuteIso();
  const daten = await ladeGymUebersicht(getDb() as unknown as GymDb, heute);
  return <GymUebersichtAnsicht daten={daten} heute={heute} kopfAktion={<SyncButton kompakt />} />;
}
