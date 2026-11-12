"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, NotebookPen } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TagebuchKontext, TagebuchSheet } from "@/components/tagebuch/tagebuch-sheet";
import { TAGEBUCH_TYP_LABEL, TagebuchTyp } from "@/lib/engine/tagebuch";
import { formatDatum } from "@/lib/format";

interface Offen {
  plannedWorkoutId: string | null;
  activityId: number | null;
  datum: string;
  titel: string;
  typ: TagebuchTyp;
}

const MAX_ZEILEN = 3;

/**
 * Erinnerung auf dem Dashboard: absolvierte Einheiten der letzten 7 Tage ohne
 * Tagebucheintrag. Ohne offene Einträge erscheint die Karte gar nicht.
 */
export function TagebuchErinnerung() {
  const [offen, setOffen] = useState<Offen[]>([]);
  const [kontext, setKontext] = useState<TagebuchKontext | null>(null);

  const lade = useCallback(() => {
    fetch("/api/tagebuch?offen=1")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setOffen(d?.offen ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    lade();
  }, [lade]);

  if (offen.length === 0) return null;

  return (
    <Card className="border-primary/40">
      <CardHeader className="pb-2">
        <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Tagebuch offen · {offen.length}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {offen.slice(0, MAX_ZEILEN).map((o) => (
          <button
            key={`${o.plannedWorkoutId ?? ""}|${o.activityId ?? ""}`}
            type="button"
            onClick={() => setKontext(o)}
            className="flex min-h-11 w-full items-center gap-3 rounded-lg bg-muted px-3 py-2 text-left"
          >
            <NotebookPen className="size-4 shrink-0 text-primary" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{o.titel}</span>
              <span className="stat-mono block text-[10.5px] text-muted-foreground">
                {formatDatum(o.datum)} · {TAGEBUCH_TYP_LABEL[o.typ]}
              </span>
            </span>
            <span className="shrink-0 text-[13px] font-medium text-primary">Ausfüllen</span>
          </button>
        ))}
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] leading-snug text-dim-foreground">Gut eine Minute pro Einheit.</p>
          <Link href="/activities#tagebuch" className="flex shrink-0 items-center gap-1 text-xs text-primary hover:underline">
            {offen.length > MAX_ZEILEN ? `Alle ${offen.length} ansehen` : "Zum Tagebuch"}
            <ArrowRight className="size-3" />
          </Link>
        </div>
      </CardContent>
      <TagebuchSheet kontext={kontext} onClose={() => setKontext(null)} onGespeichert={lade} />
    </Card>
  );
}
