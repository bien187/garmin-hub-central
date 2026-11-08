import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WeekView } from "@/components/plan/week-view";
import { WorkoutGenerator } from "@/components/plan/workout-generator";
import { BenchmarkForm } from "@/components/plan/benchmark-form";
import { ProbeEp } from "@/components/plan/probe-ep";
import { BenchmarkListe } from "@/components/plan/benchmark-liste";
import { Leistungsanalyse } from "@/components/plan/leistungsanalyse";
import { RsMesswerte } from "@/components/plan/rs-messwerte";
import { feature } from "@/config/athlet";

/** Alle Tabs; welche eine Instanz zeigt, bestimmt die Athletenkonfiguration */
export const PLAN_TABS = ["woche", "generator", "benchmarks", "probe", "werte"] as const;

const EP = feature("epModul");
const WERTE = feature("rsMesswerte");
const AKTIVE_TABS: readonly string[] = PLAN_TABS.filter(
  (t) => (t !== "benchmarks" && t !== "probe") || EP
).filter((t) => t !== "werte" || WERTE);

/** Tab-Wert aus `?tab=` prüfen (unbekannt oder für diesen Athleten aus → Woche) */
export function planStartTab(tab: string | undefined): string {
  return tab && AKTIVE_TABS.includes(tab) ? tab : "woche";
}

/** Plan-Seite (Woche, Generator, Benchmarks, Probe-EP) — regulär und in der Demo */
export function PlanAnsicht({ start }: { start: string }) {
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 pt-2 pb-4 md:px-6">
      <Tabs defaultValue={start}>
        <TabsList className="w-full">
          <TabsTrigger value="woche" className="min-h-10 flex-1">
            Woche
          </TabsTrigger>
          <TabsTrigger value="generator" className="min-h-10 flex-1">
            Generator
          </TabsTrigger>
          {EP && (
            <TabsTrigger value="benchmarks" className="min-h-10 flex-1">
              Benchmarks
            </TabsTrigger>
          )}
          {EP && (
            <TabsTrigger value="probe" className="min-h-10 flex-1">
              Probe-EP
            </TabsTrigger>
          )}
          {WERTE && (
            <TabsTrigger value="werte" className="min-h-10 flex-1">
              Werte
            </TabsTrigger>
          )}
        </TabsList>
        <TabsContent value="woche" className="mt-4">
          <WeekView />
        </TabsContent>
        <TabsContent value="generator" className="mt-4">
          <WorkoutGenerator />
        </TabsContent>
        {EP && (
          <TabsContent value="benchmarks" className="mt-4 space-y-6">
            {feature("leistungsanalyse") && <Leistungsanalyse />}
            <BenchmarkForm />
            <BenchmarkListe />
          </TabsContent>
        )}
        {EP && (
          <TabsContent value="probe" className="mt-4">
            <ProbeEp />
          </TabsContent>
        )}
        {WERTE && (
          <TabsContent value="werte" className="mt-4">
            <RsMesswerte />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
