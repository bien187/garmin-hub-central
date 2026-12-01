"use client";

/**
 * „Freies Workout" im Rad-Modus (Rennrad-Ausrichtung, Jere): Einheitstyp +
 * Dauer → Rad-Workout nach Garmins Rad-Pulszonen, mit eingetragener FTP auch
 * in Watt. Gleiche Optik wie Bens Lauf-Generator.
 */
import { useState } from "react";
import { Sparkles, Watch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DemoDeaktiviert, useIstDemo } from "@/components/basis-pfad";
import { fehlerText } from "@/lib/fehler";
import { cn } from "@/lib/utils";

const RAD_TYPEN = [
  { wert: "grundlage", label: "Grundlage" },
  { wert: "lang", label: "Lange Ausfahrt" },
  { wert: "sweetspot", label: "Sweet Spot" },
  { wert: "schwelle", label: "Schwelle" },
  { wert: "vo2max", label: "VO2max" },
  { wert: "sprints", label: "Sprints" },
  { wert: "erholung", label: "Erholung" },
] as const;

interface Schritt {
  art: string;
  dauerWert?: number;
  wiederholungen?: number;
  schritte?: Schritt[];
}

interface Ergebnis {
  planId: string | null;
  struktur: { name: string; sport?: string; dauerMin?: number; schritte?: Schritt[] };
  erwarteterTrimp: number;
  tsbMorgen: number | null;
  hinweis: string | null;
}

const minText = (s?: number) => (s == null ? "" : s < 60 ? `${s} s` : `${Math.round(s / 60)}′`);

/** „Einfahren 15′ · 6 × (4′ / 4′ locker) · Ausfahren 10′" */
function ablauf(schritte: Schritt[]): string {
  return schritte
    .map((s) => {
      if (s.art === "wiederholung") {
        const [a, b] = s.schritte ?? [];
        return `${s.wiederholungen ?? 1} × (${minText(a?.dauerWert)}${b ? ` / ${minText(b.dauerWert)} locker` : ""})`;
      }
      const name = s.art === "aufwaermen" ? "Einfahren" : s.art === "auslaufen" ? "Ausfahren" : s.art === "erholung" ? "Pause" : "Block";
      return `${name} ${minText(s.dauerWert)}`;
    })
    .join(" · ");
}

export function RadGenerator() {
  const demo = useIstDemo();
  const [radTyp, setRadTyp] = useState<(typeof RAD_TYPEN)[number]["wert"]>("vo2max");
  const [dauerMin, setDauerMin] = useState("75");
  const [ergebnis, setErgebnis] = useState<Ergebnis | null>(null);
  const [laedt, setLaedt] = useState(false);
  const [meldung, setMeldung] = useState<string | null>(null);

  async function generiere() {
    setLaedt(true);
    setMeldung(null);
    const res = await fetch("/api/plan/adhoc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sport: "rad", radTyp, dauerMin: Number(dauerMin), anstrengung: "mittel", speichern: true }),
    });
    setLaedt(false);
    if (res.ok) setErgebnis(await res.json());
    else setMeldung(fehlerText(await res.json().catch(() => ({})), "Generierung fehlgeschlagen."));
  }

  async function aufDieUhr() {
    if (!ergebnis?.planId) return;
    setMeldung("Sende an Garmin…");
    const res = await fetch(`/api/plan/${ergebnis.planId}/push`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setMeldung(res.ok ? data.hinweis : fehlerText(data, "Push fehlgeschlagen"));
  }

  return (
    <div className="space-y-4">
      <p className="text-[13px] leading-snug text-muted-foreground">
        Eine Rad-Einheit ausserhalb des Plans. Intervalle füllen die Zeit mit Ein-/Ausfahren und Grundlage. Ziele nach
        deinen Rad-Pulszonen, mit eingetragener FTP (Einstellungen) auch in Watt.
      </p>
      <div className="rounded-xl border border-border/70 bg-card p-4">
        <div className="kachel-titel mb-2">Einheit</div>
        <div className="grid grid-cols-2 gap-0.5 sm:grid-cols-4">
          {RAD_TYPEN.map((t) => (
            <button
              key={t.wert}
              onClick={() => setRadTyp(t.wert)}
              className={cn(
                "min-h-9 rounded-md text-sm transition-colors",
                radTyp === t.wert ? "bg-surface text-foreground" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <Input type="number" inputMode="numeric" min={20} max={240} value={dauerMin} onChange={(e) => setDauerMin(e.target.value)} />
          <span className="shrink-0 text-sm text-muted-foreground">Min (20–240)</span>
        </div>
      </div>

      <button
        onClick={generiere}
        disabled={demo || laedt}
        className="flaeche-lime flex min-h-11 w-full items-center justify-center gap-2 rounded-md text-sm font-medium disabled:opacity-60 sm:w-auto sm:px-6"
      >
        <Sparkles className="size-4" />
        {laedt ? "Baut Einheit…" : "Einheit bauen"}
      </button>
      {demo && <DemoDeaktiviert />}
      {meldung && (
        <p className="cursor-pointer text-xs text-muted-foreground" onClick={() => setMeldung(null)}>
          {meldung}
        </p>
      )}

      {ergebnis && (
        <section className="space-y-3 rounded-xl border border-border/70 bg-card p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-medium">{ergebnis.struktur.name}</div>
              <div className="stat-mono mt-0.5 text-xs text-muted-foreground">
                {ergebnis.struktur.dauerMin != null ? `${ergebnis.struktur.dauerMin} Min · ` : ""}Erwartet ~{ergebnis.erwarteterTrimp} TRIMP
              </div>
            </div>
            <Button size="sm" onClick={aufDieUhr} disabled={demo}>
              <Watch className="size-4" /> Auf die Uhr
            </Button>
          </div>
          {(ergebnis.struktur.schritte?.length ?? 0) > 0 && (
            <p className="stat-mono rounded-md bg-surface px-3 py-2 text-xs">{ablauf(ergebnis.struktur.schritte!)}</p>
          )}
          {ergebnis.hinweis && <p className="text-xs text-muted-foreground">{ergebnis.hinweis}</p>}
          {ergebnis.tsbMorgen != null && (
            <div className={cn("rounded-md px-3 py-2 text-sm", ergebnis.tsbMorgen < -10 ? "bg-status-orange/10 text-status-orange" : "bg-surface")}>
              Danach: TSB {ergebnis.tsbMorgen > 0 ? "+" : ""}
              {ergebnis.tsbMorgen} morgen
            </div>
          )}
          <p className="text-xs text-muted-foreground">Die Einheit liegt auch als geplante Einheit von heute im Wochenplan.</p>
        </section>
      )}
    </div>
  );
}
