"use client";

/**
 * Plan-Seite des RS-Trainingssystems (features.rsTrainingssystem, Joël):
 * Wochenplan mit Einheit-Details, Gewicht & Ernährung, Werte und freies
 * Workout — gleiche Kopfzeile und Unterstrich-Tabs wie Bens PlanAnsicht.
 */
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WorkoutGenerator } from "@/components/plan/workout-generator";
import { RsMesswerte } from "@/components/plan/rs-messwerte";
import { RsWoche } from "./woche";
import { RsGewicht } from "./gewicht";
import { RS_PLAN_TABS } from "./rs-plan-tabs";

/** Ruhige Unterstrich-Tabs (wie Bens PlanAnsicht) */
const TAB =
  "-mb-px h-10 flex-none rounded-none! border-0 border-b-2 border-transparent bg-transparent! px-0 text-sm font-normal text-muted-foreground shadow-none! data-active:border-primary! data-active:bg-transparent! data-active:text-foreground! dark:data-active:border-primary! dark:data-active:bg-transparent!";

const LABEL: Record<(typeof RS_PLAN_TABS)[number], string> = {
  woche: "Wochenplan",
  gewicht: "Gewicht",
  werte: "Werte",
  generator: "Freies Workout",
};

export function RsPlanAnsicht({ start }: { start: string }) {
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 pt-5 pb-8 md:px-8 md:pt-8">
      <h1 className="text-[24px] leading-tight font-medium tracking-tight md:text-[28px]">Plan</h1>
      <Tabs defaultValue={start}>
        <TabsList className="h-10! w-full justify-start gap-4 overflow-x-auto rounded-none! border-b border-border bg-transparent! p-0 sm:gap-6 [&_button]:text-[13px] sm:[&_button]:text-sm">
          {RS_PLAN_TABS.map((t) => (
            <TabsTrigger key={t} value={t} className={TAB}>
              {LABEL[t]}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="woche" className="mt-4">
          <RsWoche />
        </TabsContent>
        <TabsContent value="gewicht" className="mt-4">
          <RsGewicht />
        </TabsContent>
        <TabsContent value="werte" className="mt-4">
          <RsMesswerte />
        </TabsContent>
        <TabsContent value="generator" className="mt-4">
          <WorkoutGenerator />
        </TabsContent>
      </Tabs>
    </div>
  );
}
