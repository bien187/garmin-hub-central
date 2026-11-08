"use client";


import { fehlerText } from "@/lib/fehler";
import { useState } from "react";
import { Sparkles, Watch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { formatKm } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DemoDeaktiviert, useIstDemo } from "@/components/basis-pfad";

interface AdhocErgebnis {
  planId: string | null;
  struktur: {
    name: string;
    sport?: string;
    dauerMin?: number;
    metronom?: boolean;
    uebungen?: { name: string; saetze: number; wdh?: number; dauerS?: number; pauseS?: number; proSeite?: boolean; teil?: string }[];
    schritte?: Schritt[];
  };
  erwarteterTrimp: number;
  tsbMorgen: number | null;
  tsbHeute: number | null;
  hinweis: string | null;
  routenVorschlaege: { id: string; name: string; distanzM: number; hmAuf: number }[];
}

interface Schritt {
  art: string;
  dauerWert?: number;
  wiederholungen?: number;
  schritte?: Schritt[];
}

const RAD_TYPEN = [
  { wert: "grundlage", label: "Grundlage" },
  { wert: "lang", label: "Lange Ausfahrt" },
  { wert: "sweetspot", label: "Sweet Spot" },
  { wert: "schwelle", label: "Schwelle" },
  { wert: "vo2max", label: "VO2max" },
  { wert: "sprints", label: "Sprints" },
  { wert: "erholung", label: "Erholung" },
] as const;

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

const FOKUS = [
  { wert: "liegestuetze", label: "Liegestütze" },
  { wert: "rumpf", label: "Rumpf" },
  { wert: "beine", label: "Beine" },
  { wert: "ruecken", label: "Rücken" },
] as const;

/** „Heute frei Schnauze": Wunsch → Workout mit echten Zonen-Paces bzw. nur Körpergewicht (max. 45 Min) */
export function WorkoutGenerator() {
  const demo = useIstDemo();
  const [sport, setSport] = useState<"laufen" | "rad" | "bodyweight">("rad");
  const [radTyp, setRadTyp] = useState<(typeof RAD_TYPEN)[number]["wert"]>("vo2max");
  const [fokus, setFokus] = useState<(typeof FOKUS)[number]["wert"]>("liegestuetze");
  const [modus, setModus] = useState<"distanz" | "dauer">("distanz");
  const [distanzKm, setDistanzKm] = useState("6");
  const [dauerMin, setDauerMin] = useState("45");
  const [anstrengung, setAnstrengung] = useState<"locker" | "mittel" | "hart">("locker");
  const [mitHm, setMitHm] = useState(false);
  const [ergebnis, setErgebnis] = useState<AdhocErgebnis | null>(null);
  const [laedt, setLaedt] = useState(false);
  const [meldung, setMeldung] = useState<string | null>(null);

  async function generiere() {
    setLaedt(true);
    setMeldung(null);
    const res = await fetch("/api/plan/adhoc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sport,
        fokus,
        radTyp,
        distanzM: sport === "laufen" && modus === "distanz" ? Number(distanzKm) * 1000 : undefined,
        dauerMin: sport !== "laufen" || modus === "dauer" ? Number(dauerMin) : undefined,
        anstrengung,
        mitHm,
        speichern: true,
      }),
    });
    setLaedt(false);
    if (res.ok) setErgebnis(await res.json());
    else setMeldung(fehlerText(await res.json().catch(() => ({})), "Generierung fehlgeschlagen."));
  }

  async function aufDieUhr() {
    if (!ergebnis?.planId) return;
    setMeldung("Sende an Garmin…");
    const res = await fetch(`/api/plan/${ergebnis.planId}/push`, { method: "POST" });
    const data = await res.json();
    setMeldung(res.ok ? data.hinweis : fehlerText(data, "Push fehlgeschlagen"));
  }

  return (
    <div className="space-y-4">
      <div className="flex rounded-lg bg-muted p-0.5">
        {(["rad", "laufen", "bodyweight"] as const).map((s) => (
          <button
            key={s}
            onClick={() => {
              setSport(s);
              setErgebnis(null);
              if (s === "bodyweight") setDauerMin("45");
              if (s === "rad") setDauerMin("75");
            }}
            className={cn(
              "min-h-10 flex-1 rounded-md text-sm",
              sport === s ? "bg-background font-medium" : "text-muted-foreground"
            )}
          >
            {s === "laufen" ? "Laufen" : s === "rad" ? "Rad" : "Bodyweight"}
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {sport === "rad" ? (
          <div className="sm:col-span-2">
            <div className="mb-1 text-xs text-muted-foreground">Rad-Einheit</div>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-0.5 sm:grid-cols-4">
              {RAD_TYPEN.map((t) => (
                <button
                  key={t.wert}
                  onClick={() => setRadTyp(t.wert)}
                  className={cn("min-h-10 rounded-md text-sm", radTyp === t.wert ? "bg-background font-medium" : "text-muted-foreground")}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <Input type="number" inputMode="numeric" min={20} max={240} value={dauerMin} onChange={(e) => setDauerMin(e.target.value)} />
              <span className="shrink-0 text-sm text-muted-foreground">Min (20–240)</span>
            </div>
            <p className="mt-1 text-[10px] text-muted-foreground">
              Intervalle füllen die Zeit mit Ein-/Ausfahren und Grundlage. Ziele nach Rad-Pulszonen, mit FTP (Einstellungen) auch in Watt.
            </p>
          </div>
        ) : sport === "bodyweight" ? (
          <div>
            <div className="mb-1 text-xs text-muted-foreground">Fokus (nur Körpergewicht)</div>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-0.5">
              {FOKUS.map((f) => (
                <button
                  key={f.wert}
                  onClick={() => setFokus(f.wert)}
                  className={cn(
                    "min-h-10 rounded-md text-sm",
                    fokus === f.wert ? "bg-background font-medium" : "text-muted-foreground"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <Input
                type="number"
                inputMode="numeric"
                min={20}
                max={45}
                value={dauerMin}
                onChange={(e) => setDauerMin(e.target.value)}
              />
              <span className="shrink-0 text-sm text-muted-foreground">Min (max. 45)</span>
            </div>
          </div>
        ) : (
        <div>
          <div className="mb-1 flex rounded-lg bg-muted p-0.5">
            {(["distanz", "dauer"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setModus(m)}
                className={cn(
                  "min-h-9 flex-1 rounded-md text-sm",
                  modus === m ? "bg-background font-medium" : "text-muted-foreground"
                )}
              >
                {m === "distanz" ? "Distanz" : "Dauer"}
              </button>
            ))}
          </div>
          {modus === "distanz" ? (
            <div className="flex items-center gap-2">
              <Input
                type="number"
                inputMode="decimal"
                value={distanzKm}
                onChange={(e) => setDistanzKm(e.target.value)}
              />
              <span className="text-sm text-muted-foreground">km</span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Input
                type="number"
                inputMode="numeric"
                value={dauerMin}
                onChange={(e) => setDauerMin(e.target.value)}
              />
              <span className="text-sm text-muted-foreground">Min</span>
            </div>
          )}
          <p className="mt-1 text-[10px] text-muted-foreground">Max. 45 Min inkl. Ein- und Auslaufen.</p>
        </div>
        )}
        {sport !== "rad" && <div>
          <div className="mb-1 text-xs text-muted-foreground">Anstrengung</div>
          <div className="flex rounded-lg bg-muted p-0.5">
            {(["locker", "mittel", "hart"] as const).map((a) => (
              <button
                key={a}
                onClick={() => setAnstrengung(a)}
                className={cn(
                  "min-h-10 flex-1 rounded-md text-sm capitalize",
                  anstrengung === a ? "bg-background font-medium" : "text-muted-foreground"
                )}
              >
                {a}
              </button>
            ))}
          </div>
          {sport === "laufen" && <label className="mt-2 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={mitHm}
              onChange={(e) => setMitHm(e.target.checked)}
              className="size-4 accent-primary"
            />
            Mit Höhenmetern
          </label>}
        </div>}
      </div>

      <Button onClick={generiere} disabled={demo || laedt} className="w-full sm:w-auto">
        <Sparkles className="size-4" />
        {laedt ? "Baut Workout…" : "Workout bauen"}
      </Button>
      {demo && <DemoDeaktiviert />}

      {meldung && (
        <p className="cursor-pointer text-xs text-muted-foreground" onClick={() => setMeldung(null)}>
          {meldung}
        </p>
      )}

      {ergebnis && (
        <Card>
          <CardContent className="space-y-3 pt-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-medium">{ergebnis.struktur.name}</div>
                <div className="stat-mono mt-0.5 text-xs text-muted-foreground">
                  {ergebnis.struktur.dauerMin != null ? `${ergebnis.struktur.dauerMin} Min · ` : ""}Erwartet ~{ergebnis.erwarteterTrimp} TRIMP
                </div>
              </div>
              <Button size="sm" onClick={aufDieUhr}>
                <Watch className="size-4" /> Auf die Uhr
              </Button>
            </div>
            {ergebnis.struktur.sport === "rad" && (ergebnis.struktur.schritte?.length ?? 0) > 0 && (
              <p className="stat-mono rounded-lg bg-muted px-3 py-2 text-xs">{ablauf(ergebnis.struktur.schritte!)}</p>
            )}
            {ergebnis.struktur.sport === "kraft" && (ergebnis.struktur.uebungen?.length ?? 0) > 0 && (
              <ol className="space-y-1">
                {ergebnis.struktur.uebungen!.map((u, i) => (
                  <li key={i} className="flex justify-between gap-2 rounded-lg bg-muted px-3 py-1.5 text-xs">
                    <span>{u.name}</span>
                    <span className="stat-mono shrink-0 text-muted-foreground">
                      {u.saetze > 1 ? `${u.saetze} × ` : ""}
                      {u.dauerS ? `${u.dauerS} s` : u.wdh ? `${u.wdh}` : ""}
                      {u.proSeite ? " /Seite" : ""}
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {ergebnis.tsbMorgen != null && (
              <div
                className={cn(
                  "rounded-lg px-3 py-2 text-sm",
                  ergebnis.tsbMorgen < -10
                    ? "bg-status-orange/10 text-status-orange"
                    : "bg-muted"
                )}
              >
                Nach dieser Einheit: TSB {ergebnis.tsbMorgen > 0 ? "+" : ""}
                {ergebnis.tsbMorgen} morgen
                {ergebnis.hinweis ? ` — ${ergebnis.hinweis}` : ""}
              </div>
            )}
            {ergebnis.routenVorschlaege.length > 0 && (
              <div>
                <div className="mb-1 text-xs text-muted-foreground">
                  Passende Routen mit Höhenmetern:
                </div>
                <div className="space-y-1">
                  {ergebnis.routenVorschlaege.map((r) => (
                    <div
                      key={r.id}
                      className="stat-mono flex justify-between rounded-lg bg-muted px-3 py-1.5 text-xs"
                    >
                      <span>{r.name}</span>
                      <span>
                        {formatKm(r.distanzM)} · ↑{Math.round(r.hmAuf)} m
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Das Workout liegt auch als geplante Einheit von heute in der Wochenansicht.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
