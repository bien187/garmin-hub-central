"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  hrZonen,
  referenzPuls,
  WochentagIndex,
  WOCHENTAG_NAMEN,
} from "@/lib/profil-typen";
import { cn } from "@/lib/utils";

interface ProfilForm {
  hfMax: number;
  ruhepuls: number;
  gewichtKg: number;
  groesseCm: number;
  rsDatum: string;
  gymTage: WochentagIndex[];
  coreTag: WochentagIndex;
  wochenBudgetMin: number;
  lastZuschlagSproKmPro10kg: number;
  startGewichtKg: number;
  zielGewichtKg: number;
}

const KURZ = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

export function ProfileForm() {
  const [form, setForm] = useState<ProfilForm | null>(null);
  const [gespeichert, setGespeichert] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => setForm(d.profil))
      .catch(() => {});
  }, []);

  async function speichern() {
    if (!form) return;
    setFehler(null);
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setGespeichert(true);
      setTimeout(() => setGespeichert(false), 2000);
    } else {
      setFehler("Speichern fehlgeschlagen.");
    }
  }

  if (!form) return <div className="h-40 animate-pulse rounded-xl bg-muted" />;

  const zonen = hrZonen({ ruhepuls: form.ruhepuls, hfMax: form.hfMax });
  const refPuls = referenzPuls({ ruhepuls: form.ruhepuls, hfMax: form.hfMax });

  function toggleGymTag(d: WochentagIndex) {
    setForm((f) => {
      if (!f) return f;
      const drin = f.gymTage.includes(d);
      // Mindestens ein Gym-Tag muss bleiben
      if (drin && f.gymTage.length === 1) return f;
      const gymTage = drin
        ? f.gymTage.filter((x) => x !== d)
        : [...f.gymTage, d].sort((a, b) => a - b);
      // Ein Tag kann nicht gleichzeitig Gym- und Rumpf-Tag sein
      const coreTag = gymTage.includes(f.coreTag)
        ? (([0, 1, 2, 3, 4, 5, 6] as WochentagIndex[]).find(
            (x) => !gymTage.includes(x)
          ) ?? f.coreTag)
        : f.coreTag;
      return { ...f, gymTage, coreTag };
    });
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Profil, Zonen & Trainingswoche
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Feld
            label="HFmax (bpm)"
            hinweis="Schätzung — Max-Puls-Test steht aus"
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
            label="Grösse (cm)"
            wert={form.groesseCm}
            onChange={(v) => setForm({ ...form, groesseCm: v })}
          />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Feld
            label="Startgewicht (kg)"
            hinweis="am Trainingsstart"
            wert={form.startGewichtKg}
            onChange={(v) => setForm({ ...form, startGewichtKg: v })}
          />
          <Feld
            label="Zielgewicht (kg)"
            hinweis="Zwischenziel bis RS-Start"
            wert={form.zielGewichtKg}
            onChange={(v) => setForm({ ...form, zielGewichtKg: v })}
          />
        </div>

        <div className="flex flex-wrap gap-4">
          <div>
            <label className="text-xs text-muted-foreground">
              RS-Start (Einrückung)
            </label>
            <Input
              type="date"
              value={form.rsDatum}
              onChange={(e) => setForm({ ...form, rsDatum: e.target.value })}
              className="mt-1 w-44"
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">
              Wochenbudget (Minuten)
            </label>
            <Input
              type="number"
              inputMode="numeric"
              step={15}
              value={form.wochenBudgetMin}
              onChange={(e) =>
                setForm({ ...form, wochenBudgetMin: Number(e.target.value) })
              }
              className="mt-1 w-32"
            />
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              {Math.round(form.wochenBudgetMin / 6) / 10} h pro Woche
            </p>
          </div>
        </div>

        {/* Gym-Tage */}
        <div>
          <label className="text-xs text-muted-foreground">
            Gym-Tage (Geräte-Training)
          </label>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {KURZ.map((k, i) => {
              const d = i as WochentagIndex;
              const aktiv = form.gymTage.includes(d);
              return (
                <button
                  key={k}
                  onClick={() => toggleGymTag(d)}
                  aria-pressed={aktiv}
                  aria-label={WOCHENTAG_NAMEN[i]}
                  className={cn(
                    "min-h-10 w-11 rounded-lg text-sm transition-colors",
                    aktiv
                      ? "bg-primary font-medium text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {k}
                </button>
              );
            })}
          </div>
        </div>

        {/* Rumpf-Tag */}
        <div>
          <label className="text-xs text-muted-foreground">
            Rumpf-Tag zuhause (ohne Geräte)
          </label>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {KURZ.map((k, i) => {
              const d = i as WochentagIndex;
              const belegt = form.gymTage.includes(d);
              const aktiv = form.coreTag === d;
              return (
                <button
                  key={k}
                  disabled={belegt}
                  onClick={() => setForm({ ...form, coreTag: d })}
                  aria-pressed={aktiv}
                  aria-label={WOCHENTAG_NAMEN[i]}
                  className={cn(
                    "min-h-10 w-11 rounded-lg text-sm transition-colors",
                    aktiv
                      ? "bg-status-yellow font-medium text-background"
                      : "bg-muted text-muted-foreground",
                    belegt && "opacity-30"
                  )}
                >
                  {k}
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-[10px] text-muted-foreground">
            Die Laufeinheiten verteilt der Generator automatisch auf die freien
            Tage.
          </p>
        </div>

        {/* Zonen */}
        <div>
          <div className="stat-mono grid grid-cols-5 gap-1 text-center text-[11px]">
            {(["z1", "z2", "z3", "z4", "z5"] as const).map((z) => (
              <div key={z} className="rounded bg-muted px-1 py-1.5">
                <div className="font-semibold uppercase">{z}</div>
                <div className="text-muted-foreground">
                  {zonen[z].von}–{zonen[z].bis}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-1 text-[10px] text-muted-foreground">
            Referenzpuls für den Fortschritts-Chart: {refPuls} bpm (Mitte Z2).
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button onClick={speichern}>
            {gespeichert ? <Check className="size-4" /> : null}
            {gespeichert ? "Gespeichert" : "Speichern"}
          </Button>
          {fehler && <span className="text-xs text-status-red">{fehler}</span>}
        </div>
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
