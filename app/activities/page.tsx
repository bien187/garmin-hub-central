import { ActivityList } from "@/components/activities/activity-list";
import { ActivitiesTabs } from "@/components/rs/activities-tabs";
import { feature } from "@/config/athlet";

export const metadata = { title: "Aktivitäten" };

export default function ActivitiesPage() {
  // Kein Seiten-Padding — die Liste bringt Kopf, Filter und Ränder mit.
  // RS-Trainingssystem (Joël): zusätzlich Tagebuch und Beschwerden als Tabs.
  return (
    <div className="mx-auto max-w-3xl">
      {feature("rsTrainingssystem") ? <ActivitiesTabs /> : <ActivityList />}
    </div>
  );
}
