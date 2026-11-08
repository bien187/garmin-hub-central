import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WeekView } from "@/components/plan/week-view";
import { WorkoutGenerator } from "@/components/plan/workout-generator";
import { BenchmarkForm } from "@/components/plan/benchmark-form";
import { ProbeEp } from "@/components/plan/probe-ep";
import { BenchmarkListe } from "@/components/plan/benchmark-liste";
import { Leistungsanalyse } from "@/components/plan/leistungsanalyse";

export const PLAN_TABS = ["woche", "generator", "ep"] as const;

/**
 * Tab-Wert aus `?tab=` prüfen (unbekannt → Woche). Ältere Links auf
 * „benchmarks" und „probe" landen im EP-Tab (EP liegt im Hintergrund).
 */
export function planStartTab(tab: string | undefined): string {
  if (tab === "benchmarks" || tab === "probe") return "ep";
  return PLAN_TABS.includes(tab as (typeof PLAN_TABS)[number]) ? (tab as string) : "woche";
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
          <TabsTrigger value="ep" className="min-h-10 flex-1">
            EP
          </TabsTrigger>
        </TabsList>
        <TabsContent value="woche" className="mt-4">
          <WeekView />
        </TabsContent>
        <TabsContent value="generator" className="mt-4">
          <WorkoutGenerator />
        </TabsContent>
        <TabsContent value="ep" className="mt-4 space-y-6">
          <p className="text-xs text-muted-foreground">
            Eignungsprüfung 14./15. Januar 2027 — im Hintergrund: Benchmarks, Notenstand, Leistungsanalyse und
            Probe-EP. Die Plan-Ausrichtung lässt sich in den Einstellungen auf „EP-Vorbereitung“ umstellen.
          </p>
          <Leistungsanalyse />
          <BenchmarkForm />
          <BenchmarkListe />
          <ProbeEp />
        </TabsContent>
      </Tabs>
    </div>
  );
}
