"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, NotebookPen, Plus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TagebuchKontext, TagebuchSheet } from "./tagebuch-sheet";
import { BeschwerdeSheet } from "@/components/beschwerden/beschwerde-sheet";
import { TAGEBUCH_TYP_LABEL, TagebuchTyp } from "@/lib/engine/tagebuch";

interface Kontext {
  plannedWorkoutId: string | null;
  activityId: number;
  datum: string;
  typ: TagebuchTyp;
  titel: string;
  ausgefuellt: boolean;
}

/**
 * Tagebuch-Karte in der Aktivitätsansicht: ein Eintrag pro zugeordneter
 * Plan-Einheit (bzw. einer für die Aktivität ohne Plan-Einheit), dazu der
 * Einstieg, um Beschwerden nachträglich zu erfassen.
 */
export function AktivitaetTagebuch({ activityId }: { activityId: number }) {
  const [kontexte, setKontexte] = useState<Kontext[] | null>(null);
  const [fehler, setFehler] = useState(false);
  const [offen, setOffen] = useState<TagebuchKontext | null>(null);
  const [beschwerdeOffen, setBeschwerdeOffen] = useState(false);

  const lade = useCallback(async () => {
    try {
      const res = await fetch(`/api/tagebuch?activityId=${activityId}`);
      if (!res.ok) throw new Error();
      const d = await res.json();
      setKontexte(d.migration ? [] : (d.kontexte ?? []));
      setFehler(false);
    } catch {
      setFehler(true);
    }
  }, [activityId]);

  useEffect(() => {
    lade();
  }, [lade]);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Tagebuch
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {kontexte == null && !fehler && <div className="h-11 animate-pulse rounded-lg bg-muted" />}
        {fehler && (
          <p className="text-sm text-muted-foreground">
            Das Tagebuch konnte nicht geladen werden.{" "}
            <button onClick={lade} className="text-primary hover:underline">
              Erneut versuchen
            </button>
          </p>
        )}
        {kontexte?.map((k) => (
          <button
            key={k.plannedWorkoutId ?? "aktivitaet"}
            type="button"
            onClick={() => setOffen(k)}
            className="flex min-h-11 w-full items-center gap-3 rounded-lg bg-muted px-3 py-2 text-left"
          >
            {k.ausgefuellt ? (
              <Check className="size-4 shrink-0 text-status-green" />
            ) : (
              <NotebookPen className="size-4 shrink-0 text-primary" />
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{k.titel}</span>
              <span className="block text-[11px] text-muted-foreground">
                {TAGEBUCH_TYP_LABEL[k.typ]}
                {k.plannedWorkoutId ? " · geplante Einheit" : ""}
              </span>
            </span>
            <span className="shrink-0 text-[13px] font-medium text-primary">
              {k.ausgefuellt ? "Bearbeiten" : "Ausfüllen"}
            </span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => setBeschwerdeOffen(true)}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-border text-sm font-medium"
        >
          <Plus className="size-4" />
          Beschwerde erfassen
        </button>
      </CardContent>

      <TagebuchSheet kontext={offen} onClose={() => setOffen(null)} onGespeichert={lade} />
      <BeschwerdeSheet offen={beschwerdeOffen} beschwerde={null} onClose={() => setBeschwerdeOffen(false)} />
    </Card>
  );
}
