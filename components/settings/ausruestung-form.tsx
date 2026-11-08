"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { Ausgangswerte, Ausruestung } from "@/lib/profil-typen";
import type { Leistungsniveau } from "@/lib/ep/phasen";
import { cn } from "@/lib/utils";

const NIVEAUS: { wert: Leistungsniveau; label: string }[] = [
  { wert: "sehr_fit", label: "Sehr fit" },
  { wert: "fit", label: "Fit" },
  { wert: "einsteiger", label: "Einsteiger" },
];

/**
 * Ausrüstung, Ausgangsniveau und Selbstangaben. Der Plan setzt nur voraus,
 * was hier bestätigt ist — Standard ist „nur Boden und Körpergewicht".
 */
export function AusruestungForm() {
  const [a, setA] = useState<Ausruestung | null>(null);
  const [niveau, setNiveau] = useState<Leistungsniveau>("sehr_fit");
  const [ausgang, setAusgang] = useState<Ausgangswerte | null>(null);
  const [kgText, setKgText] = useState("");
  const [planModus, setPlanModus] = useState<"rad" | "ep">("rad");
  const [ftpText, setFtpText] = useState("");
  const [gespeichert, setGespeichert] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => {
        setA(d.profil.ausruestung);
        setNiveau(d.profil.niveau ?? "sehr_fit");
        setAusgang(d.profil.ausgangswerte ?? null);
        setKgText(d.profil.ausruestung?.marschgewichtKg != null ? String(d.profil.ausruestung.marschgewichtKg) : "");
        setPlanModus(d.profil.planModus === "ep" ? "ep" : "rad");
        setFtpText(d.profil.ftpW != null ? String(d.profil.ftpW) : "");
      })
      .catch(() => {});
  }, []);

  async function speichern() {
    if (!a) return;
    setFehler(null);
    const kg = kgText.trim() === "" ? null : Number(kgText.replace(",", "."));
    if (kg != null && (!Number.isFinite(kg) || kg < 1 || kg > 40)) {
      setFehler("Marschgewicht: 1–40 kg oder leer lassen.");
      return;
    }
    const ftp = ftpText.trim() === "" ? null : Number(ftpText.replace(",", "."));
    if (ftp != null && (!Number.isFinite(ftp) || ftp < 50 || ftp > 600)) {
      setFehler("FTP: 50–600 Watt oder leer lassen.");
      return;
    }
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ niveau, planModus, ftpW: ftp, ausruestung: { ...a, marschgewichtKg: kg } }),
    });
    if (res.ok) {
      setGespeichert(true);
      setTimeout(() => setGespeichert(false), 2000);
    } else setFehler("Speichern fehlgeschlagen.");
  }

  if (!a) return <div className="h-40 animate-pulse rounded-xl bg-muted" />;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Plan, Ausrüstung & Ausgangslage
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <div className="text-xs text-muted-foreground">Plan-Ausrichtung</div>
          <div className="mt-1 grid grid-cols-2 gap-1.5">
            {([
              ["rad", "Rennrad"],
              ["ep", "EP-Vorbereitung"],
            ] as const).map(([wert, label]) => (
              <button
                key={wert}
                type="button"
                onClick={() => setPlanModus(wert)}
                className={cn("min-h-11 rounded-lg text-sm", planModus === wert ? "bg-primary text-primary-foreground" : "bg-muted")}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="mt-0.5 text-[10px] text-muted-foreground">
            {planModus === "rad"
              ? "Geführter Plan mit Rennrad-Schwerpunkt, Laufen und Bodyweight ergänzend. EP-Tage bleiben fix, kein Taper."
              : "Plan auf die EP 14./15.01.2027 ausgerichtet: EP-Disziplinen, max. 45 Min, Taper ab 1. Januar."}{" "}
            Wirkt ab der nächsten Planung (Woche neu generieren).
          </p>
        </div>
        <div>
          <label className="text-xs text-muted-foreground" htmlFor="ftp">
            FTP (Watt, optional)
          </label>
          <Input
            id="ftp"
            type="number"
            inputMode="numeric"
            placeholder="unbekannt"
            value={ftpText}
            onChange={(e) => setFtpText(e.target.value)}
            className="mt-1 max-w-40"
          />
          <p className="mt-0.5 text-[10px] text-muted-foreground">
            Nur eintragen, wenn gemessen (z. B. 20-Min-Test × 0.95). Leer = Rad-Intervalle nach Puls, die App schätzt keine FTP.
          </p>
        </div>
        <p className="text-xs text-muted-foreground">
          Der Plan nutzt nur Boden und Körpergewicht. Geräte kommen erst dazu, wenn du sie hier bestätigst.
        </p>
        <div className="space-y-1">
          <Schalter
            label="Klimmzugstange / Reck verfügbar"
            hinweis="Ohne Stange werden Klimmzüge nicht trainiert (Trainingslücke)."
            wert={a.klimmzugstange}
            onChange={(v) => setA({ ...a, klimmzugstange: v })}
          />
          <Schalter
            label="Stabile Erhöhung (Stuhl, Bank, Treppe)"
            hinweis="Ermöglicht Bulgarian Split Squats."
            wert={a.erhoehung}
            onChange={(v) => setA({ ...a, erhoehung: v })}
          />
        </div>
        <div>
          <label className="text-xs text-muted-foreground" htmlFor="marschgewicht">
            Marschgewicht (kg, Rucksack mit Last)
          </label>
          <Input
            id="marschgewicht"
            type="number"
            inputMode="decimal"
            placeholder="keins"
            value={kgText}
            onChange={(e) => setKgText(e.target.value)}
            className="mt-1 max-w-40"
          />
          <p className="mt-0.5 text-[10px] text-muted-foreground">
            Leer = kein Gewicht vorhanden: keine Lastmärsche, Vorbereitung über Läufe ohne Last.
          </p>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Ausgangsniveau (steuert die Phasenlänge)</div>
          <div className="mt-1 grid grid-cols-3 gap-1.5">
            {NIVEAUS.map((n) => (
              <button
                key={n.wert}
                type="button"
                onClick={() => setNiveau(n.wert)}
                className={cn(
                  "min-h-11 rounded-lg text-sm",
                  niveau === n.wert ? "bg-primary text-primary-foreground" : "bg-muted"
                )}
              >
                {n.label}
              </button>
            ))}
          </div>
        </div>
        {ausgang && (
          <div className="rounded-lg bg-muted px-3 py-2 text-xs">
            <div className="font-medium">Selbstangaben (keine Messwerte)</div>
            <div className="mt-0.5 text-muted-foreground">
              Klimmzüge: über {ausgang.klimmzuegeMin ?? "?"} · Liegestütze: {ausgang.liegestuetzeVon ?? "?"}–
              {ausgang.liegestuetzeBis ?? "?"} (normale Form) · {ausgang.quelle}. Nur Startpunkt für Umfänge,
              nie als EP-Note angezeigt — echte Werte unter Plan → Benchmarks erfassen.
            </div>
          </div>
        )}
        {fehler && <p className="text-xs text-status-red">{fehler}</p>}
        <Button onClick={speichern}>
          {gespeichert ? <Check className="size-4" /> : null}
          {gespeichert ? "Gespeichert" : "Speichern"}
        </Button>
      </CardContent>
    </Card>
  );
}

function Schalter({
  label,
  hinweis,
  wert,
  onChange,
}: {
  label: string;
  hinweis: string;
  wert: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 items-center justify-between gap-3 text-sm">
      <span>
        <span className="block">{label}</span>
        <span className="block text-[10px] text-muted-foreground">{hinweis}</span>
      </span>
      <Switch aria-label={label} checked={wert} onCheckedChange={onChange} />
    </label>
  );
}
