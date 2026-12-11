/**
 * Skitag (Piste oder Skitour): Zeitaufteilung, Höhen, Liftfahrten und die
 * erkannten Abfahrten. Die Kennzahlen oben auf der Seite und der Verlauf in
 * km/h kommen aus activity-detail.tsx; die Analyse aus lib/engine/ski-analyse.ts.
 */
import { Card, CardContent } from "@/components/ui/card";
import { KachelKopf } from "@/components/ui/kachel";
import { formatDauer } from "@/lib/format";
import type { SkiAnalyse } from "@/lib/engine/ski-analyse";
import { cn } from "@/lib/utils";

const ZEIT_ZUERICH = new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", hour: "2-digit", minute: "2-digit" });
const tausend = (n: number) => Math.round(n).toLocaleString("de-CH");
const kmh = (n: number | null) => (n == null ? "–" : n.toFixed(0));

function Zahl({ label, wert }: { label: string; wert: string }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="stat-display mt-0.5 text-[17px] leading-tight">{wert}</div>
    </div>
  );
}

function Zeitaufteilung({ ski }: { ski: SkiAnalyse }) {
  const teile = [
    { label: "Piste", s: ski.zeitPisteS, klasse: "bg-coral/70" },
    { label: ski.aufstiegArt === "lift" ? "Lift" : "Aufstieg", s: ski.zeitLiftS, klasse: "bg-muted-foreground/45" },
    { label: "Pause", s: ski.zeitPauseS, klasse: "bg-border" },
  ];
  const gesamt = teile.reduce((s, t) => s + t.s, 0);
  if (gesamt <= 0) return null;
  return (
    <div className="space-y-2">
      <div className="flex h-2 overflow-hidden rounded-full bg-border" aria-hidden>
        {teile.map((t) =>
          t.s > 0 ? <div key={t.label} className={t.klasse} style={{ width: `${(t.s / gesamt) * 100}%` }} /> : null
        )}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {teile.map((t) => (
          <span key={t.label} className="flex items-center gap-1.5">
            <span className={cn("inline-block size-2 rounded-full", t.klasse)} />
            {t.label} <span className="stat-mono text-foreground">{formatDauer(t.s)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export function SkiAbschnitt({ ski, startZeit }: { ski: SkiAnalyse | null; startZeit: string }) {
  if (!ski) {
    return (
      <Card>
        <KachelKopf titel="Abfahrten" />
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Für diesen Skitag fehlen die Zeitreihen (Höhe/Distanz) — Abfahrten und Liftfahrten lassen sich nicht
            auswerten. „Von Garmin aktualisieren“ oben holt sie nach, falls Garmin sie hat.
          </p>
        </CardContent>
      </Card>
    );
  }
  const start = Date.parse(startZeit);
  const lift = ski.aufstiegArt === "lift";
  return (
    <>
      <Card>
        <KachelKopf titel="Skitag" untertitel={lift ? "Piste, Lift und Pausen" : "Abfahrten, Aufstiege und Pausen"} />
        <CardContent className="space-y-4">
          <Zeitaufteilung ski={ski} />
          <div className="grid grid-cols-3 gap-x-4 gap-y-3 sm:grid-cols-5">
            <Zahl label="Höchster Punkt" wert={`${tausend(ski.hoechsterPunkt)} m`} />
            <Zahl label="Tiefster Punkt" wert={`${tausend(ski.tiefsterPunkt)} m`} />
            <Zahl label={lift ? "Liftfahrten" : "Aufstiege"} wert={String(ski.aufstiege)} />
            <Zahl label={lift ? "Hm im Lift" : "Hm Aufstieg"} wert={tausend(ski.hmAufstieg)} />
            {ski.abfahrten.length > 0 && (
              <Zahl label="Ø Hm/Abfahrt" wert={tausend(ski.hmAbfahrt / ski.abfahrten.length)} />
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <KachelKopf
          titel={`Abfahrten · ${ski.abfahrten.length}`}
          untertitel="Ø km/h nur Fahrzeit, Max über 5 s · ● längste ◆ schnellste"
        />
        <CardContent>
          {ski.abfahrten.length === 0 ? (
            <p className="text-sm text-muted-foreground">Keine Abfahrten ab 20 Höhenmetern erkannt.</p>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-1 font-normal">Nr</th>
                  <th className="py-1 font-normal">Start</th>
                  <th className="py-1 text-right font-normal">Hm</th>
                  <th className="py-1 text-right font-normal">km</th>
                  <th className="py-1 text-right font-normal">Zeit</th>
                  <th className="py-1 text-right font-normal">Ø</th>
                  <th className="py-1 text-right font-normal">Max</th>
                </tr>
              </thead>
              <tbody>
                {ski.abfahrten.map((x) => (
                  <tr key={x.nr} className="border-t border-border">
                    <td className="stat-mono py-1.5">
                      {x.nr}
                      {x.nr === ski.laengsteNr && <span className="ml-1 text-coral">●</span>}
                      {x.nr === ski.schnellsteNr && <span className="ml-1 text-coral">◆</span>}
                    </td>
                    <td className="stat-mono py-1.5 text-muted-foreground">
                      {Number.isFinite(start) ? ZEIT_ZUERICH.format(new Date(start + x.startS * 1000)) : "–"}
                    </td>
                    <td className="stat-mono py-1.5 text-right">{tausend(x.hm)}</td>
                    <td className="stat-mono py-1.5 text-right">{x.laengeM != null ? (x.laengeM / 1000).toFixed(1) : "–"}</td>
                    <td className="stat-mono py-1.5 text-right text-muted-foreground">{formatDauer(x.dauerS)}</td>
                    <td className="stat-mono py-1.5 text-right">{kmh(x.kmhSchnitt)}</td>
                    <td className="stat-mono py-1.5 text-right">{kmh(x.kmhMax)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
