/**
 * Radspezifische Auswertung einer Fahrt (features.radAnalyse, Jere):
 * Kennzahlen, automatisch erkannte Anstiege und 5-km-Abschnitte. Die API
 * (/api/activities/[id]) liefert `metriken.rad` nur, wenn das Feature aktiv
 * ist — sonst wird hier nichts gerendert.
 */
import { Card, CardContent } from "@/components/ui/card";
import { KachelKopf } from "@/components/ui/kachel";
import { formatDauer } from "@/lib/format";
import type { RadAnalyse } from "@/lib/engine/rad-analyse";

const kmh = (n: number | null | undefined) => (n == null ? "–" : n.toFixed(1));

function Zahl({ label, wert }: { label: string; wert: string }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="stat-display mt-0.5 text-[17px] leading-tight">{wert}</div>
    </div>
  );
}

export function RadAbschnitt({ rad }: { rad: RadAnalyse }) {
  const schnellste = rad.abschnitte.length ? Math.max(...rad.abschnitte.map((x) => x.kmh)) : 0;
  return (
    <>
      <Card>
        <KachelKopf titel="Rad · Kennzahlen" untertitel="Geschwindigkeiten in km/h" />
        <CardContent className="space-y-3">
          <div className="grid grid-cols-3 gap-x-4 gap-y-3 sm:grid-cols-6">
            <Zahl label="Ø gesamt" wert={kmh(rad.kmhGesamt)} />
            <Zahl label="Ø Bewegung" wert={kmh(rad.kmhBewegung)} />
            <Zahl label="Max" wert={kmh(rad.kmhMax)} />
            <Zahl label="Bewegung" wert={rad.bewegungszeitS != null ? formatDauer(rad.bewegungszeitS) : "–"} />
            <Zahl label="Pausen" wert={rad.pausenS != null ? formatDauer(rad.pausenS) : "–"} />
            <Zahl label="Hm/km" wert={rad.hmProKm != null ? `${rad.hmProKm}` : "–"} />
            {rad.leistung?.avgW != null && <Zahl label="Ø Watt" wert={`${Math.round(rad.leistung.avgW)}`} />}
            {rad.leistung?.normW != null && <Zahl label="NP Watt" wert={`${Math.round(rad.leistung.normW)}`} />}
            {rad.leistung?.maxW != null && <Zahl label="Max Watt" wert={`${Math.round(rad.leistung.maxW)}`} />}
            {rad.kadenz?.avgRpm != null && <Zahl label="Ø rpm" wert={`${Math.round(rad.kadenz.avgRpm)}`} />}
            {rad.kadenz?.maxRpm != null && <Zahl label="Max rpm" wert={`${Math.round(rad.kadenz.maxRpm)}`} />}
            {rad.tss != null && <Zahl label="TSS" wert={`${Math.round(rad.tss)}`} />}
            {rad.intensityFactor != null && <Zahl label="IF" wert={rad.intensityFactor.toFixed(2)} />}
          </div>
          <p className="text-xs text-dim-foreground">
            Max über 10 s geglättet, Bewegung = Abschnitte ab 3 km/h.
            {rad.leistung == null && " Keine Leistungsdaten (kein Leistungsmesser)."}
            {rad.kadenz == null && " Keine Trittfrequenz (kein Kadenzsensor)."}
          </p>
        </CardContent>
      </Card>

      {rad.anstiege.length > 0 && (
        <Card>
          <KachelKopf titel={`Anstiege · ${rad.anstiege.length}`} untertitel="ab 500 m, 30 Hm und 3 % · VAM = Hm pro Stunde" />
          <CardContent>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-1 font-normal">ab km</th>
                  <th className="py-1 font-normal">Länge</th>
                  <th className="py-1 text-right font-normal">Hm</th>
                  <th className="py-1 text-right font-normal">Ø %</th>
                  <th className="py-1 text-right font-normal">Zeit</th>
                  <th className="py-1 text-right font-normal">VAM</th>
                </tr>
              </thead>
              <tbody>
                {rad.anstiege.map((x) => (
                  <tr key={x.startKm} className="border-t border-border">
                    <td className="stat-mono py-1.5">{x.startKm.toFixed(1)}</td>
                    <td className="stat-mono py-1.5">{x.laengeKm.toFixed(1)} km</td>
                    <td className="stat-mono py-1.5 text-right">+{x.hm}</td>
                    <td className="stat-mono py-1.5 text-right">{x.steigungProzent.toFixed(1)}</td>
                    <td className="stat-mono py-1.5 text-right text-muted-foreground">{formatDauer(x.dauerS)}</td>
                    <td className="stat-mono py-1.5 text-right text-muted-foreground">{x.vam}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {rad.abschnitte.length > 0 && (
        <Card>
          <KachelKopf titel="Abschnitte · 5 km" />
          <CardContent>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-1 font-normal">bis km</th>
                  <th className="py-1 font-normal">km/h</th>
                  <th className="py-1 text-right font-normal">Hm</th>
                  <th className="py-1 text-right font-normal">Ø HR</th>
                  <th className="w-1/3 py-1 pl-3 font-normal" />
                </tr>
              </thead>
              <tbody>
                {rad.abschnitte.map((x) => (
                  <tr key={x.bisKm} className="border-t border-border">
                    <td className="stat-mono py-1.5">{x.bisKm.toFixed(1)}</td>
                    <td className="stat-mono py-1.5">{x.kmh.toFixed(1)}</td>
                    <td className="stat-mono py-1.5 text-right text-muted-foreground">{x.hmAuf > 0 ? `+${x.hmAuf}` : "–"}</td>
                    <td className="stat-mono py-1.5 text-right text-muted-foreground">{x.avgHr ?? "–"}</td>
                    <td className="py-1.5 pl-3">
                      <div className="h-1.5 rounded-full bg-surface">
                        <div className="h-1.5 rounded-full bg-blau" style={{ width: `${Math.max(8, (x.kmh / schnellste) * 100)}%` }} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </>
  );
}
