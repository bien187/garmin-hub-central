import { ActivitiesTabs } from "@/components/activities/activities-tabs";

export const metadata = { title: "Aktivitäten" };

export default function ActivitiesPage() {
  // Kein h1 (dupliziert das Tab-Label) und kein Seiten-Padding — die Bereiche
  // (Aktivitäten, Tagebuch, Beschwerden) bringen ihre eigenen 16px-Ränder mit.
  return (
    <div className="mx-auto max-w-3xl">
      <ActivitiesTabs />
    </div>
  );
}
