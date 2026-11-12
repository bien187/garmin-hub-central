import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WeekView } from "@/components/plan/week-view";
import { WorkoutGenerator } from "@/components/plan/workout-generator";
import { Messwerte } from "@/components/plan/messwerte";
import { Gewicht } from "@/components/plan/gewicht";

export const metadata = { title: "Plan" };

export default function PlanPage() {
  // Kein h1 (dupliziert das Tab-Label); die Tabs-Zeile ist der Kopf.
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 pt-2 pb-4 md:px-6">
      <Tabs defaultValue="woche">
        <TabsList className="w-full">
          <TabsTrigger value="woche" className="min-h-10 flex-1">
            Woche
          </TabsTrigger>
          <TabsTrigger value="gewicht" className="min-h-10 flex-1">
            Gewicht
          </TabsTrigger>
          <TabsTrigger value="werte" className="min-h-10 flex-1">
            Werte
          </TabsTrigger>
          <TabsTrigger value="generator" className="min-h-10 flex-1">
            Generator
          </TabsTrigger>
        </TabsList>
        <TabsContent value="woche" className="mt-4">
          <WeekView />
        </TabsContent>
        <TabsContent value="gewicht" className="mt-4">
          <Gewicht />
        </TabsContent>
        <TabsContent value="werte" className="mt-4">
          <Messwerte />
        </TabsContent>
        <TabsContent value="generator" className="mt-4">
          <WorkoutGenerator />
        </TabsContent>
      </Tabs>
    </div>
  );
}
