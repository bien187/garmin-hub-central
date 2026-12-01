"use client";


import { fehlerText } from "@/lib/fehler";
import { athlet, feature } from "@/config/athlet";
import { useCallback, useEffect, useState } from "react";
import { Check, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { zonenAusProfil, type ZonenSatz } from "@/lib/hr-zonen";
import { cn } from "@/lib/utils";

interface ProfilForm {
  hfMax: number;
  ruhepuls: number;
  gewichtKg: number;
  wochenBudgetH: number;
  profilBestaetigt?: boolean;
  /** RS-Trainingssystem */
  startGewichtKg?: number | null;
  zielGewichtKg?: number | null;
}

/** RS-Trainingssystem (Joël): Start- und Zielgewicht für den Gewichtsverlauf */
const RS_SYSTEM = feature("rsTrainingssystem");

export function ProfileForm() {
  const [form, setForm] = useState<ProfilForm | null>(null);
  const [zonenServer, setZonenServer] = useState<ZonenSatz | null>(null);
  const [zonenStand, setZonenStand] = useState<string | null>(null);
  const [gespeichert, setGespeichert] = useState(false);
  const [holt, setHolt] = useState(false);
  const [zonenFehler, setZonenFehler] = useState<string | null>(null);

  const laden = useCallback(async () => {
    const d = await fetch("/api/settings").then((r) => r.json());
    setForm(d.profil);
    setZonenServer(d.zonen ?? null);
    setZonenStand(d.zonenAktualisiert ?? null);
  }, []);

  useEffect(() => {
    laden().catch(() => {});
  }, [laden]);

  /* Zonen frisch von Garmin holen (ein Request, kein voller Sync) */
  async function zonenHolen() {
    setHolt(true);
    setZonenFehler(null);
    try {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ typ: "zonen" }),
      });
      const d = await res.json();
      if (!res.ok || d.verarbeitet === 0) {
        throw new Error(fehlerText(d, "Garmin hat keine Zonen geliefert."));
      }
      await laden();
    } catch (e) {
      setZonenFehler(e instanceof Error ? e.message : "Fehlgeschlagen");
    } finally {
      setHolt(false);
    }
  }

  async function speichern() {
    if (!form) return;
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, profilBestaetigt: true }),
    });
    if (res.ok) {
      setForm({ ...form, profilBestaetigt: true });
      setGespeichert(true);
      setTimeout(() => setGespeichert(false), 2000);
    }
  }

  if (!form) return <div className="h-40 animate-pulse rounded-xl bg-muted" />;

  /* Garmin-Zonen sind gesetzt; ohne sie zeigt die Vorschau live, was die
     Karvonen-Rechnung aus den eingetippten Werten macht. */
  const ausGarmin = zonenServer?.quelle === "garmin";
  const zonen: ZonenSatz = ausGarmin
    ? (zonenServer as ZonenSatz)
    : zonenAusProfil({ ruhepuls: form.ruhepuls, hfMax: form.hfMax });

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="abschnitt-titel">
          Profil & Zonen
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {form.profilBestaetigt === false && (
          <p className="rounded-lg border border-status-orange/40 bg-status-orange/5 px-3 py-2 text-xs">
            Gewicht und HFmax sind noch Platzhalter (keine Messwerte). Bitte prüfen und speichern — Ruhepuls und
            Laufzonen übernimmt der erste Garmin-Sync.
          </p>
        )}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Feld
            label="HFmax (bpm)"
            hinweis={athlet.profil.platzhalter ? "Schätzung — Zonen kommen von Garmin" : "Schätzung — Max-Puls-Test folgt"}
            wert={form.hfMax}
            onChange={(v) => setForm({ ...form, hfMax: v })}
          />
          <Feld
            label="Ruhepuls"
            hinweis="wird vom Sync überschrieben"
            wert={form.ruhepuls}
            onChange={(v) => setForm({ ...form, ruhepuls: v })}
          />
          <Feld
            label="Gewicht (kg)"
            wert={form.gewichtKg}
            onChange={(v) => setForm({ ...form, gewichtKg: v })}
          />
          <Feld
            label="Wochen-Budget (h)"
            hinweis="Trainingszeit pro Woche (Konsistenz)"
            wert={form.wochenBudgetH}
            onChange={(v) => setForm({ ...form, wochenBudgetH: v })}
          />
        </div>
        {RS_SYSTEM && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Feld
              label="Startgewicht (kg)"
              hinweis="am Trainingsstart"
              wert={form.startGewichtKg ?? 0}
              onChange={(v) => setForm({ ...form, startGewichtKg: v })}
            />
            <Feld
              label="Zielgewicht (kg)"
              hinweis={`Zwischenziel bis ${athlet.ziel.kurz}-Start`}
              wert={form.zielGewichtKg ?? 0}
              onChange={(v) => setForm({ ...form, zielGewichtKg: v })}
            />
          </div>
        )}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              Herzfrequenz-Zonen
              {ausGarmin ? ` · Laufen (${zonen.sport})` : ""}
            </span>
            <button
              onClick={zonenHolen}
              disabled={holt}
              className="flex min-h-8 items-center gap-1.5 rounded-lg bg-muted px-2.5 text-xs"
            >
              <RefreshCw className={cn("size-3.5", holt && "gh-spin")} />
              Von Garmin holen
            </button>
          </div>
          <div className="stat-mono grid grid-cols-5 gap-1 text-center text-[11px]">
            {(["z1", "z2", "z3", "z4", "z5"] as const).map((z) => (
              <div key={z} className="rounded bg-muted px-1 py-1.5">
                <div className="font-medium uppercase">{z}</div>
                <div className="text-muted-foreground">
                  {zonen[z].von}–{zonen[z].bis}
                </div>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-muted-foreground">
            {ausGarmin
              ? `Aus Garmin übernommen${zonenStand ? ` · Stand ${new Date(zonenStand).toLocaleDateString("de-CH")}` : ""} — Plan, Zonenverteilung und Workout-Ziele rechnen mit genau diesen Grenzen.`
              : "Noch keine Garmin-Zonen synchronisiert — bis dahin Karvonen-Schätzung aus HFmax und Ruhepuls. Diese kann von der Uhr abweichen."}
            {zonen.lthr != null ? ` Laktatschwelle ${zonen.lthr} bpm.` : ""}
          </p>
          {zonenFehler && (
            <p className="text-[10px] text-status-red">{zonenFehler}</p>
          )}
        </div>
        <Button onClick={speichern}>
          {gespeichert ? <Check className="size-4" /> : null}
          {gespeichert ? "Gespeichert" : "Speichern"}
        </Button>
      </CardContent>
    </Card>
  );
}

function Feld({
  label,
  wert,
  onChange,
  hinweis,
}: {
  label: string;
  wert: number;
  onChange: (v: number) => void;
  hinweis?: string;
}) {
  return (
    <div>
      <label className="text-xs text-muted-foreground">{label}</label>
      <Input
        type="number"
        inputMode="decimal"
        value={wert}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1"
      />
      {hinweis && <p className="mt-0.5 text-[10px] text-muted-foreground">{hinweis}</p>}
    </div>
  );
}
