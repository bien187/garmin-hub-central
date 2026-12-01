import { athlet } from "@/config/athlet";
import { Pill } from "@/components/ui/pill";

/**
 * Countdown zum Ziel (Zielplan: EP bzw. RS) — flacher Abschnitt im Stil
 * „Understated Performance": Titel in Satzschreibung, Restzeit als grosse
 * Zahl, Phase als Pill. Ohne Animation. Für Ziele ohne Termin (fitness)
 * wird die Komponente nicht eingebunden.
 */
export function CountdownHero({
  wochen,
  tage,
  vorbei,
  epTag = null,
  phaseNr,
  phaseName,
  epDatumLang,
  titelZusatz,
  trainingsWoche,
}: {
  wochen: number;
  tage: number;
  vorbei: boolean;
  /** 1 bzw. 2 an den EP-Tagen */
  epTag?: 1 | 2 | null;
  phaseNr: number;
  phaseName: string;
  epDatumLang: string;
  /** kleiner Zusatz direkt neben dem Titel (nur Dashboard-Seite) */
  titelZusatz?: string;
  /** Rennrad-Ausrichtung (Jere): Trainingswoche statt Countdown als Hauptzahl, EP klein daneben */
  trainingsWoche?: { stunden: number; block: string };
}) {
  const ep = vorbei
    ? athlet.ziel.art === "rs" ? "Eingerückt" : "EP absolviert"
    : epTag
      ? `EP – Tag ${epTag}`
      : null;

  if (trainingsWoche) {
    const minuten = Math.round(trainingsWoche.stunden * 60);
    return (
      <section className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-t border-border pt-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <h2 className="abschnitt-titel">Trainingswoche</h2>
            {titelZusatz && (
              <span data-easter-egg className="text-[10px] font-medium text-primary/80">
                {titelZusatz}
              </span>
            )}
          </div>
          <div className="mt-2 stat-display text-[34px] leading-none tabular-nums">
            {Math.floor(minuten / 60)}:{String(minuten % 60).padStart(2, "0")}
            <span className="text-lg font-normal text-muted-foreground"> h diese Woche</span>
          </div>
        </div>
        <div className="flex flex-col items-start gap-1 sm:items-end">
          <Pill ton="lime">{trainingsWoche.block}</Pill>
          <span className="text-xs text-muted-foreground">{ep ?? `EP in ${wochen} Wo ${tage} T · ${epDatumLang}`}</span>
        </div>
      </section>
    );
  }

  return (
    <section className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-t border-border pt-5">
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <h2 className="abschnitt-titel">{athlet.ziel.titel}</h2>
          {titelZusatz && (
            <span data-easter-egg className="text-[10px] font-medium text-primary/80">
              {titelZusatz}
            </span>
          )}
        </div>
        <div className="mt-2 stat-display text-[34px] leading-none tabular-nums">
          {vorbei ? (
            athlet.ziel.art === "rs" ? "Eingerückt" : "EP absolviert"
          ) : epTag ? (
            <>EP – Tag {epTag}</>
          ) : (
            <>
              {wochen}
              <span className="text-lg font-normal text-muted-foreground"> Wo </span>
              {tage}
              <span className="text-lg font-normal text-muted-foreground"> Tage</span>
            </>
          )}
        </div>
      </div>
      <div className="flex flex-col items-start gap-1 sm:items-end">
        <Pill ton="lime">
          Phase {phaseNr} · {phaseName}
        </Pill>
        <span className="text-xs text-muted-foreground">bis {epDatumLang}</span>
      </div>
    </section>
  );
}
