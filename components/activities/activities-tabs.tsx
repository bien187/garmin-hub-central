"use client";

import { useEffect, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ActivityList } from "./activity-list";
import { TagebuchListe } from "@/components/tagebuch/tagebuch-liste";
import { BeschwerdenListe } from "@/components/beschwerden/beschwerden-liste";

const TABS = ["aktivitaeten", "tagebuch", "beschwerden"] as const;
type Tab = (typeof TABS)[number];

/**
 * Aktivitäten-Tab: Garmin-Aktivitäten, Trainingstagebuch und Beschwerden.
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
    <Tabs value={tab} onValueChange={wechsle} className="pt-2">
      <div className="px-4">
        <TabsList className="w-full">
          <TabsTrigger value="aktivitaeten" className="min-h-10 flex-1">
            Aktivitäten
          </TabsTrigger>
          <TabsTrigger value="tagebuch" className="min-h-10 flex-1">
            Tagebuch
          </TabsTrigger>
          <TabsTrigger value="beschwerden" className="min-h-10 flex-1">
            Beschwerden
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="aktivitaeten">
        <ActivityList />
      </TabsContent>
      <TabsContent value="tagebuch">
        <TagebuchListe />
      </TabsContent>
      <TabsContent value="beschwerden">
        <BeschwerdenListe />
      </TabsContent>
    </Tabs>
  );
}
