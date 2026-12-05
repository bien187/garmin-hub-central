import { ChevronLeft } from "lucide-react";
import { AppLink } from "@/components/basis-pfad";
import { Abschnitt } from "@/components/ui/kachel";
import { Pill } from "@/components/ui/pill";
import { formatDatumLang } from "@/lib/format";
import { formatKg, formatVolumen } from "@/lib/gym/engine/anzeige";
import type { GymUebungDetail, GymWorkoutDetail } from "@/lib/gym/server/ansicht";
import { WORKOUT_HINWEIS } from "@/lib/gym/status";
import { dauerMinuten, mehrzahl, startZeitZuerich } from "./gym-format";

function Kennzahl({ titel, wert }: { titel: string; wert: string }) {
  return (
    <div className="min-w-0">
      <p className="kachel-titel">{titel}</p>
      <p className="stat-display mt-1 truncate text-[22px] leading-none">{wert}</p>
    </div>
  );
}

function Uebung({ u, nr }: { u: GymUebungDetail; nr: number }) {
  const sicherheit = u.garminWahrscheinlichkeit != null ? ` · ${Math.round(u.garminWahrscheinlichkeit)} %` : "";
  return (
    <Abschnitt
      titel={
        <span className="flex items-baseline gap-2">
          <span className="stat-mono text-xs text-dim-foreground">{nr}</span>
          <span>{u.name ?? "Nicht erkannte Übung"}</span>
        </span>
      }
      aktion={<Pill>Garmin{sicherheit}</Pill>}
    >
      {u.saetze.length === 0 ? (
        <p className="text-sm text-muted-foreground">Keine Sätze.</p>
      ) : (
        <ol className="space-y-1.5">
          {u.saetze.map((s, i) => (
            <li key={i} className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-muted-foreground">Satz {i + 1}</span>
              <span>
                {s.wdh != null ? <span className="stat-mono">{s.wdh} Wdh</span> : <span className="text-xs text-muted-foreground">Wdh nicht erfasst</span>}
                <span className="text-dim-foreground"> · </span>
                {s.gewichtKg != null ? (
                  <span className="stat-mono">{formatKg(s.gewichtKg)} kg</span>
                ) : (
                  <span className="text-xs text-muted-foreground">ohne Gewicht</span>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}
      {u.volumenKg != null && (
        <p className="mt-2 text-right text-xs text-muted-foreground">Volumen {formatVolumen(u.volumenKg)}</p>
      )}
    </Abschnitt>
  );
}

/** Ein importiertes Krafttraining mit Übungen und Sätzen */
export function GymWorkoutAnsicht({ w }: { w: GymWorkoutDetail }) {
  const unterzeile = [formatDatumLang(w.datum), startZeitZuerich(w.startZeit), dauerMinuten(w.dauerS)].filter(Boolean);
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 pt-5 pb-8 md:px-8 md:pt-8">
      <div>
        <AppLink
          href="/gym"
          className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="size-4" aria-hidden /> Gym
        </AppLink>
        <h1 className="text-[24px] leading-tight font-medium tracking-tight md:text-[28px]">{w.name ?? "Krafttraining"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{unterzeile.join(" · ")}</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Kennzahl titel="Übungen" wert={String(w.uebungen.length)} />
        <Kennzahl titel="Sätze" wert={String(w.saetze)} />
        <Kennzahl titel="Volumen" wert={formatVolumen(w.volumenKg) ?? "–"} />
      </div>

      <p className="text-xs text-muted-foreground">
        {w.hinweis === WORKOUT_HINWEIS.keineSaetze
          ? "Garmin hat für dieses Training keine Sätze geliefert."
          : w.hinweis === WORKOUT_HINWEIS.garminGeaendert
            ? "Die Daten wurden in Garmin Connect nachträglich geändert; das Original bleibt gespeichert."
            : "Namen stammen aus Garmins automatischer Erkennung und können falsch sein. Die Zuordnung zu deinem Trainingsplan folgt mit dem Matching."}{" "}
        <AppLink href={`/activities/${w.activityId}`} className="underline underline-offset-2 hover:text-foreground">
          Garmin-Aktivität ansehen
        </AppLink>
      </p>

      {w.uebungen.map((u, i) => (
        <Uebung key={u.id} u={u} nr={i + 1} />
      ))}
      {w.uebungen.length > 0 && (
        <p className="text-xs text-muted-foreground">{mehrzahl(w.saetze, "Satz", "Sätze")} insgesamt.</p>
      )}
    </div>
  );
}
