import { ChevronRight } from "lucide-react";
import { AppLink } from "@/components/basis-pfad";
import { Abschnitt } from "@/components/ui/kachel";
import { Pill } from "@/components/ui/pill";
import { formatDatumNumerisch, relativerTag } from "@/lib/format";
import { formatVolumen } from "@/lib/gym/engine/anzeige";
import type { GymUebersicht, GymWorkoutZeile } from "@/lib/gym/server/ansicht";
import { WORKOUT_HINWEIS, WORKOUT_STATUS } from "@/lib/gym/status";
import { dauerMinuten, mehrzahl } from "./gym-format";

function Kennzahl({ titel, wert }: { titel: string; wert: string }) {
  return (
    <div className="min-w-0">
      <p className="kachel-titel">{titel}</p>
      <p className="stat-display mt-1 truncate text-[22px] leading-none">{wert}</p>
    </div>
  );
}

function StatusPill({ w }: { w: Pick<GymWorkoutZeile, "status" | "hinweis"> }) {
  if (w.hinweis === WORKOUT_HINWEIS.keineSaetze) return <Pill>Ohne Sätze</Pill>;
  if (w.hinweis === WORKOUT_HINWEIS.garminGeaendert) return <Pill ton="gelb">Garmin geändert</Pill>;
  if (w.status === WORKOUT_STATUS.pruefen || w.status === WORKOUT_STATUS.spaeter) return <Pill ton="gelb">Prüfen</Pill>;
  return null;
}

function WorkoutZeile({ w }: { w: GymWorkoutZeile }) {
  const teile = [
    dauerMinuten(w.dauerS),
    w.uebungen > 0 ? mehrzahl(w.uebungen, "Übung", "Übungen") : null,
    w.saetze > 0 ? mehrzahl(w.saetze, "Satz", "Sätze") : null,
  ].filter(Boolean);
  return (
    <li>
      <AppLink href={`/gym/workout/${w.id}`} className="flex min-h-15 items-center gap-3 py-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{w.name ?? "Krafttraining"}</p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {formatDatumNumerisch(w.datum)}
            {teile.length > 0 && ` · ${teile.join(" · ")}`}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {w.volumenKg != null && <span className="stat-mono text-xs text-muted-foreground">{formatVolumen(w.volumenKg)}</span>}
          <StatusPill w={w} />
        </div>
        <ChevronRight className="size-4 shrink-0 text-dim-foreground" aria-hidden />
      </AppLink>
    </li>
  );
}

/** Gym-Übersicht: Kennzahlen, Import-Stand, Liste der importierten Krafttrainings */
export function GymUebersichtAnsicht({
  daten,
  heute,
  kopfAktion,
}: {
  daten: GymUebersicht;
  heute: string;
  kopfAktion?: React.ReactNode;
}) {
  const { historie } = daten;
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 pt-5 pb-8 md:px-8 md:pt-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[24px] leading-tight font-medium tracking-tight md:text-[28px]">Gym</h1>
        {kopfAktion}
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
        <Kennzahl titel="Workouts" wert={String(daten.anzahl)} />
        <Kennzahl titel="Diese Woche" wert={String(daten.dieseWoche)} />
        <Kennzahl titel="Zuletzt" wert={daten.letztesDatum ? relativerTag(daten.letztesDatum, heute) : "–"} />
        <Kennzahl titel="Zu prüfen" wert={String(daten.zuPruefen)} />
      </div>

      {(historie.gesamt > historie.geladen || daten.import.fehler.length > 0) && (
        <div className="space-y-1 text-xs text-muted-foreground">
          {historie.gesamt > historie.geladen && (
            <p>
              Garmin-Daten: {historie.geladen} von {historie.gesamt} Krafttrainings geladen — der Rest folgt bei den
              nächsten Syncs.
            </p>
          )}
          {daten.import.fehler.map((f) => (
            <p key={f} className="text-status-orange">
              {f}
            </p>
          ))}
        </div>
      )}

      <Abschnitt titel="Workouts">
        {daten.workouts.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Noch keine Krafttrainings importiert. Nach dem nächsten Sync erscheinen sie hier.
          </p>
        ) : (
          <>
            <ul className="divide-y divide-border">
              {daten.workouts.map((w) => (
                <WorkoutZeile key={w.id} w={w} />
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              Übungen und Namen stammen vorerst aus Garmins Erkennung. Die Zuordnung zu deinem Trainingsplan folgt.
            </p>
          </>
        )}
      </Abschnitt>
    </div>
  );
}
