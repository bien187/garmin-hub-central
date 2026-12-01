"use client";

/**
 * „Freies Workout" im Bodyweight-Modus (Generator ep-bodyweight, Jere):
 * Fokus + Dauer + Anstrengung → Einheit nur mit Körpergewicht (Ausrüstung
 * laut Profil), höchstens maxEinheitMin. Gleiche Optik wie Bens
 * Lauf-Generator (components/plan/workout-generator.tsx).
 */
import { useState } from "react";
import { Sparkles, Watch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DemoDeaktiviert, useIstDemo } from "@/components/basis-pfad";
import { fehlerText } from "@/lib/fehler";
import { cn } from "@/lib/utils";
import { athlet } from "@/config/athlet";

const MAX_MIN = athlet.training.maxEinheitMin ?? 45;

const FOKUS = [
  { wert: "liegestuetze", label: "Liegestütze" },
  { wert: "rumpf", label: "Rumpf" },
  { wert: "beine", label: "Beine" },
  { wert: "ruecken", label: "Rücken" },
] as const;

interface Ergebnis {
  planId: string | null;
  struktur: {
    name: string;
    dauerMin?: number;
    uebungen?: { name: string; saetze: number; wdh?: number; dauerS?: number; pauseS?: number; proSeite?: boolean; teil?: string }[];
  };
  erwarteterTrimp: number;
  tsbMorgen: number | null;
  hinweis: string | null;
}

const TEIL_LABEL: Record<string, string> = { warmup: "Warm-up", finisher: "Finisher (optional)", cooldown: "Cool-down" };

export function BodyweightGenerator() {
  const demo = useIstDemo();
  const [fokus, setFokus] = useState<(typeof FOKUS)[number]["wert"]>("liegestuetze");
  const [dauerMin, setDauerMin] = useState(String(MAX_MIN));
  const [anstrengung, setAnstrengung] = useState<"locker" | "mittel" | "hart">("mittel");
  const [ergebnis, setErgebnis] = useState<Ergebnis | null>(null);
  const [laedt, setLaedt] = useState(false);
  const [meldung, setMeldung] = useState<string | null>(null);

  async function generiere() {
    setLaedt(true);
    setMeldung(null);
    const res = await fetch("/api/plan/adhoc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sport: "bodyweight", fokus, dauerMin: Number(dauerMin), anstrengung, speichern: true }),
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

  const segment = (aktiv: boolean) =>
    cn("min-h-9 flex-1 rounded-md text-sm transition-colors", aktiv ? "bg-surface text-foreground" : "text-muted-foreground hover:text-foreground");

  return (
    <div className="space-y-4">
      <p className="text-[13px] leading-snug text-muted-foreground">
        Eine Einheit nur mit Körpergewicht — Geräte nur, wenn sie in den Einstellungen bestätigt sind. Höchstens{" "}
        {MAX_MIN} Min inklusive Warm-up und Cool-down.
      </p>
      <div className="grid gap-4 rounded-xl border border-border/70 bg-card p-4 sm:grid-cols-2">
        <div>
          <div className="kachel-titel mb-2">Fokus</div>
          <div className="grid grid-cols-2 gap-0.5">
            {FOKUS.map((f) => (
              <button key={f.wert} onClick={() => setFokus(f.wert)} className={segment(fokus === f.wert)}>
                {f.label}
              </button>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <Input type="number" inputMode="numeric" min={20} max={MAX_MIN} value={dauerMin} onChange={(e) => setDauerMin(e.target.value)} />
            <span className="shrink-0 text-sm text-muted-foreground">Min (max. {MAX_MIN})</span>
          </div>
        </div>
        <div>
          <div className="kachel-titel mb-2">Anstrengung</div>
          <div className="flex gap-0.5">
            {(["locker", "mittel", "hart"] as const).map((a) => (
              <button key={a} onClick={() => setAnstrengung(a)} className={cn(segment(anstrengung === a), "capitalize")}>
                {a}
              </button>
            ))}
          </div>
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
          {(ergebnis.struktur.uebungen?.length ?? 0) > 0 && (
            <ol className="divide-y divide-border border-y border-border">
              {ergebnis.struktur.uebungen!.map((u, i) => (
                <li key={i} className="py-2 text-[13px]">
                  {u.teil && TEIL_LABEL[u.teil] ? <span className="text-dim-foreground">{TEIL_LABEL[u.teil]}: </span> : null}
                  {u.name}
                  <div className="text-xs text-muted-foreground">
                    {[
                      u.saetze > 1 ? `${u.saetze} × ${u.dauerS ? `${u.dauerS} s` : `${u.wdh ?? ""} Wdh`}` : u.dauerS ? `${u.dauerS} s` : `${u.wdh ?? ""} Wdh`,
                      u.proSeite ? "pro Seite" : null,
                      u.saetze > 1 && u.pauseS ? `Pause ${u.pauseS} s` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </li>
              ))}
            </ol>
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
