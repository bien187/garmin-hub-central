import { notFound } from "next/navigation";
import { feature } from "@/config/athlet";
import { GymWorkoutAnsicht } from "@/components/gym/workout-ansicht";
import { getDb } from "@/lib/db";
import { ladeGymWorkout } from "@/lib/gym/server/ansicht";
import type { GymDb } from "@/lib/gym/server/import";

export const dynamic = "force-dynamic";
export const metadata = { title: "Krafttraining" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function GymWorkoutPage({ params }: { params: Promise<{ id: string }> }) {
  if (!feature("gym")) notFound();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const workout = await ladeGymWorkout(getDb() as unknown as GymDb, id);
  if (!workout) notFound();
  return <GymWorkoutAnsicht w={workout} />;
}
