"use client";

/**
 * Plan-Seite der Zielplan-Familie (Jere, Joël) — gleiche Tabs und Optik wie
 * Bens PlanAnsicht, dazu je nach Konfiguration:
 *  - EP-Modul (Jere): Benchmarks (+ Leistungsanalyse) und Probe-EP
 *  - RS-Werte (Joël): Werte-Tab
 *  - Bodyweight: „Freies Workout" mit Umschalter Laufen | Bodyweight
 */
import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ZielplanWoche } from "@/components/plan/zielplan-woche";
import { WorkoutGenerator } from "@/components/plan/workout-generator";
import { BodyweightGenerator } from "@/components/plan/bodyweight-generator";
import { BenchmarkForm } from "@/components/plan/benchmark-form";
import { BenchmarkListe } from "@/components/plan/benchmark-liste";
import { ProbeEp } from "@/components/plan/probe-ep";
import { Leistungsanalyse } from "@/components/plan/leistungsanalyse";
import { RsMesswerte } from "@/components/plan/rs-messwerte";
import { BODYWEIGHT } from "@/lib/engine/variante";
import { feature } from "@/config/athlet";
import { cn } from "@/lib/utils";
import { Abschnitt } from "@/components/ui/kachel";
import { ZIELPLAN_TABS } from "@/components/plan/zielplan-tabs";

const EP = feature("epModul");
const WERTE = feature("rsMesswerte");


/** Ruhige Unterstrich-Tabs (wie Bens PlanAnsicht) */
const TAB =
  "-mb-px h-10 flex-none rounded-none! border-0 border-b-2 border-transparent bg-transparent! px-0 text-sm font-normal text-muted-foreground shadow-none! data-active:border-primary! data-active:bg-transparent! data-active:text-foreground! dark:data-active:border-primary! dark:data-active:bg-transparent!";

function FreiesWorkout() {
  const [sport, setSport] = useState<"laufen" | "bodyweight">("laufen");
  if (!BODYWEIGHT) return <WorkoutGenerator />;
  return (
    <div className="space-y-4">
      <div className="flex gap-0.5" role="group" aria-label="Art des Workouts">
        {(["laufen", "bodyweight"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setSport(s)}
            aria-pressed={sport === s}
            className={cn(
              "min-h-9 flex-1 rounded-md text-sm transition-colors sm:flex-none sm:px-5",
              sport === s ? "bg-surface text-foreground" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {s === "laufen" ? "Laufen" : "Bodyweight"}
          </button>
        ))}
      </div>
      {sport === "laufen" ? <WorkoutGenerator /> : <BodyweightGenerator />}
    </div>
  );
}

export function ZielplanAnsicht({ start }: { start: string }) {
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 pt-5 pb-8 md:px-8 md:pt-8">
      <h1 className="text-[24px] leading-tight font-medium tracking-tight md:text-[28px]">Plan</h1>
      <Tabs defaultValue={ZIELPLAN_TABS.includes(start) ? start : "woche"}>
        <TabsList
          className={cn(
            "h-10! w-full justify-start overflow-x-auto rounded-none! border-b border-border bg-transparent! p-0",
            ZIELPLAN_TABS.length > 3 ? "gap-4 sm:gap-6 [&_button]:text-[13px] sm:[&_button]:text-sm" : "gap-6"
          )}
        >
          <TabsTrigger value="woche" className={TAB}>
            Wochenplan
          </TabsTrigger>
          <TabsTrigger value="generator" className={TAB}>
            Freies Workout
          </TabsTrigger>
          {EP && (
            <TabsTrigger value="benchmarks" className={TAB}>
              Benchmarks
            </TabsTrigger>
          )}
          {EP && (
            <TabsTrigger value="probe" className={TAB}>
              Probe-EP
            </TabsTrigger>
          )}
          {WERTE && (
            <TabsTrigger value="werte" className={TAB}>
              Werte
            </TabsTrigger>
          )}
        </TabsList>
        <TabsContent value="woche" className="mt-4">
          <ZielplanWoche />
        </TabsContent>
        <TabsContent value="generator" className="mt-4">
          <FreiesWorkout />
        </TabsContent>
        {EP && (
          <TabsContent value="benchmarks" className="mt-4 space-y-8">
            {feature("leistungsanalyse") && <Leistungsanalyse />}
            <Abschnitt titel="Messwert erfassen" ohneLinie={!feature("leistungsanalyse")}>
              <BenchmarkForm />
            </Abschnitt>
            <Abschnitt titel="Verlauf">
              <BenchmarkListe />
            </Abschnitt>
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
