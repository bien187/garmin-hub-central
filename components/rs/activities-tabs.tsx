"use client";

import { useEffect, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ActivityList } from "@/components/activities/activity-list";
import { TagebuchListe } from "@/components/rs/tagebuch-liste";
import { BeschwerdenListe } from "@/components/rs/beschwerden-liste";

const TABS = ["aktivitaeten", "tagebuch", "beschwerden"] as const;

/** Ruhige Unterstrich-Tabs (wie die Plan-Seite) */
const TAB =
  "-mb-px h-10 flex-none rounded-none! border-0 border-b-2 border-transparent bg-transparent! px-0 text-sm font-normal text-muted-foreground shadow-none! data-active:border-primary! data-active:bg-transparent! data-active:text-foreground! dark:data-active:border-primary! dark:data-active:bg-transparent!";
type Tab = (typeof TABS)[number];

/**
 * Aktivitäten-Seite des RS-Trainingssystems (features.rsTrainingssystem):
 * Garmin-Aktivitäten, Trainingstagebuch und Beschwerden.
 * Der aktive Bereich steht im URL-Hash (#tagebuch, #beschwerden), damit
 * Dashboard-Erinnerungen direkt dorthin verlinken können.
 */
export function ActivitiesTabs() {
  const [tab, setTab] = useState<Tab>("aktivitaeten");

  useEffect(() => {
    const lies = () => {
      const h = window.location.hash.replace("#", "");
      if ((TABS as readonly string[]).includes(h)) setTab(h as Tab);
    };
    lies();
    window.addEventListener("hashchange", lies);
    return () => window.removeEventListener("hashchange", lies);
  }, []);

  function wechsle(v: string) {
    setTab(v as Tab);
    window.history.replaceState(null, "", v === "aktivitaeten" ? window.location.pathname : `#${v}`);
  }

  return (
    <Tabs value={tab} onValueChange={wechsle}>
      <div className="px-4 pt-5 md:px-8 md:pt-8">
        <h1 className="text-[24px] leading-tight font-medium tracking-tight md:text-[28px]">Aktivitäten</h1>
        <TabsList className="mt-3 h-10! w-full justify-start gap-6 rounded-none! border-b border-border bg-transparent! p-0">
          <TabsTrigger value="aktivitaeten" className={TAB}>
            Aktivitäten
          </TabsTrigger>
          <TabsTrigger value="tagebuch" className={TAB}>
            Tagebuch
          </TabsTrigger>
          <TabsTrigger value="beschwerden" className={TAB}>
            Beschwerden
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="aktivitaeten">
        <ActivityList kopf={false} />
      </TabsContent>
      <TabsContent value="tagebuch" className="pt-2">
        <TagebuchListe />
      </TabsContent>
      <TabsContent value="beschwerden" className="pt-2">
        <BeschwerdenListe />
      </TabsContent>
    </Tabs>
  );
}
