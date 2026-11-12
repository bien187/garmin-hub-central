"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronRight, NotebookPen } from "lucide-react";
import { TagebuchKontext, TagebuchSheet } from "./tagebuch-sheet";
import { Antworten, schmerzMaxAusAntworten, TAGEBUCH_TYP_LABEL, TagebuchTyp } from "@/lib/engine/tagebuch";
import { formatDatumLang } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Offen {
  plannedWorkoutId: string | null;
  activityId: number | null;
  datum: string;
  titel: string;
  typ: TagebuchTyp;
}

interface Eintrag {
  id: string;
  plannedWorkoutId: string | null;
  activityId: number | null;
  datum: string;
  typ: TagebuchTyp;
  titel: string;
  antworten: Antworten;
}

const TITEL = "text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground";

const BEFINDEN: Record<string, string> = { gut: "gut", ok: "okay", erschoepft: "erschöpft", schlecht: "schlecht" };

function kurzfassung(e: Eintrag): string {
  const a = e.antworten ?? {};
  const schmerz = schmerzMaxAusAntworten(a);
  return [
    typeof a.rpe === "number" ? `Anstrengung ${a.rpe}/10` : null,
    typeof a.befindenNach === "string" ? `danach ${BEFINDEN[a.befindenNach] ?? a.befindenNach}` : null,
    schmerz > 0 ? `Schmerz bis ${schmerz}/10` : "schmerzfrei",
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Trainingstagebuch im Aktivitäten-Tab: offene Einträge zuerst (Erinnerung),
 * darunter die ausgefüllten der letzten 60 Tage zum Bearbeiten.
 */
export function TagebuchListe() {
  const [offen, setOffen] = useState<Offen[]>([]);
  const [eintraege, setEintraege] = useState<Eintrag[]>([]);
  const [zustand, setZustand] = useState<"laedt" | "bereit" | "fehler">("laedt");
  const [migration, setMigration] = useState(false);
  const [kontext, setKontext] = useState<TagebuchKontext | null>(null);

  const lade = useCallback(async () => {
    try {
      const [o, e] = await Promise.all([
        fetch("/api/tagebuch?offen=1").then((r) => (r.ok ? r.json() : Promise.reject(r))),
        fetch("/api/tagebuch").then((r) => (r.ok ? r.json() : Promise.reject(r))),
      ]);
      setOffen(o.offen ?? []);
      setEintraege(e.eintraege ?? []);
      setMigration(Boolean(o.migration || e.migration));
      setZustand("bereit");
    } catch {
      setZustand("fehler");
    }
  }, []);

  useEffect(() => {
    lade();
  }, [lade]);

  const zeile = "flex min-h-14 w-full items-center gap-3 rounded-xl border bg-card px-4 py-2.5 text-left";

  return (
    <div className="space-y-4 px-4 pt-3 pb-6">
      {zustand === "laedt" && (
        <div className="space-y-2">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      )}

      {zustand === "fehler" && (
        <div className="py-8 text-center">
          <p className="text-sm text-muted-foreground">Das Tagebuch konnte nicht geladen werden.</p>
          <button
            onClick={() => {
              setZustand("laedt");
              lade();
            }}
            className="mt-3 min-h-11 rounded-lg bg-muted px-4 text-sm font-medium"
          >
            Erneut versuchen
          </button>
        </div>
      )}

      {zustand === "bereit" && migration && (
        <p className="rounded-lg border border-status-orange/40 bg-status-orange/5 px-3 py-2.5 text-[13px]">
          Die Datenbank ist noch nicht aktualisiert — das Tagebuch steht nach <code>pnpm db:push</code> zur
          Verfügung.
        </p>
      )}

      {zustand === "bereit" && offen.length > 0 && (
        <div className="space-y-2">
          <div className={TITEL}>Noch offen · {offen.length}</div>
          {offen.map((o) => (
            <button
              key={`${o.plannedWorkoutId ?? ""}|${o.activityId ?? ""}`}
              type="button"
              onClick={() => setKontext(o)}
              className={cn(zeile, "border-primary/40")}
            >
              <NotebookPen className="size-4 shrink-0 text-primary" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14.5px] font-medium">{o.titel}</span>
                <span className="stat-mono block text-[10.5px] text-muted-foreground">
                  {formatDatumLang(o.datum)} · {TAGEBUCH_TYP_LABEL[o.typ]}
                </span>
              </span>
              <span className="shrink-0 text-[13px] font-medium text-primary">Ausfüllen</span>
            </button>
          ))}
        </div>
      )}

      {zustand === "bereit" && !migration && offen.length === 0 && eintraege.length === 0 && (
        <div className="py-8 text-center">
          <p className="text-sm text-muted-foreground">Noch keine Tagebucheinträge.</p>
          <p className="mt-1 text-[13px] text-dim-foreground">
            Nach jeder absolvierten Einheit erscheint hier ein kurzer Fragebogen — gut eine Minute.
          </p>
        </div>
      )}

      {zustand === "bereit" && eintraege.length > 0 && (
        <div className="space-y-2">
          <div className={TITEL}>Ausgefüllt · letzte 60 Tage</div>
          {eintraege.map((e) => (
            <button
              key={e.id}
              type="button"
              onClick={() =>
                setKontext({
                  plannedWorkoutId: e.plannedWorkoutId,
                  activityId: e.activityId,
                  datum: e.datum,
                  typ: e.typ,
                  titel: e.titel,
                })
              }
              className={cn(zeile, "border-border")}
              aria-label={`Tagebuch ${e.titel} vom ${formatDatumLang(e.datum)} bearbeiten`}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14.5px] font-medium">{e.titel}</span>
                <span className="stat-mono block text-[10.5px] text-muted-foreground">
                  {formatDatumLang(e.datum)} · {TAGEBUCH_TYP_LABEL[e.typ]}
                </span>
                <span className="block truncate text-[13px] text-muted-foreground">{kurzfassung(e)}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-dim-foreground" />
            </button>
          ))}
        </div>
      )}

      <TagebuchSheet kontext={kontext} onClose={() => setKontext(null)} onGespeichert={lade} />
    </div>
  );
}
