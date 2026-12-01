"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Check, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SheetShell } from "@/components/ui/sheet-confirm";
import { useToast } from "@/components/ui/toast";
import { TREND_LABEL, werteGewichtAus } from "@/lib/engine/rs/gewicht";
import { ernaehrungStatus } from "@/lib/engine/rs/ernaehrung";
import { fehlerText } from "@/lib/fehler";
import { addTage, formatDatum, formatZeit, heuteIso } from "@/lib/format";
import { PROFIL_DEFAULTS } from "@/lib/profil-typen";
import { athlet } from "@/config/athlet";
import { cn } from "@/lib/utils";

interface Zeile {
  id: string;
  datum: string;
  typ: string;
  wert: number;
  notiz: string | null;
  erfasstAm: string | null;
}

interface ProfilAusschnitt {
  startGewichtKg: number;
  zielGewichtKg: number;
  rsDatum: string;
  trainingsStart: string;
}

/** Start-/Zielgewicht aus der Konfiguration (für rsTrainingssystem Pflicht), in den Einstellungen änderbar */
const STANDARD: ProfilAusschnitt = {
  startGewichtKg: PROFIL_DEFAULTS.startGewichtKg ?? PROFIL_DEFAULTS.gewichtKg,
  zielGewichtKg: PROFIL_DEFAULTS.zielGewichtKg ?? PROFIL_DEFAULTS.gewichtKg,
  rsDatum: athlet.ziel.datum ?? athlet.ziel.vorbereitungAb,
  trainingsStart: PROFIL_DEFAULTS.trainingsStart,
};

function ausschnitt(p: Partial<Record<keyof ProfilAusschnitt, unknown>>): ProfilAusschnitt {
  const zahl = (v: unknown, std: number) => (typeof v === "number" && Number.isFinite(v) ? v : std);
  return {
    ...STANDARD,
    startGewichtKg: zahl(p.startGewichtKg, STANDARD.startGewichtKg),
    zielGewichtKg: zahl(p.zielGewichtKg, STANDARD.zielGewichtKg),
  };
}

const LABEL = "kachel-titel";
const BEREICHE = [
  { id: 30, label: "30 Tage" },
  { id: 90, label: "90 Tage" },
  { id: 0, label: "Alles" },
] as const;

/** Date → Wert für <input type="datetime-local"> in Ortszeit */
function alsLokalInput(d: Date): string {
  const z = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`;
}

function kg(wert: number | null | undefined, vorzeichen = false): string {
  if (wert == null) return "—";
  const text = Math.abs(wert).toFixed(1);
  if (!vorzeichen) return text;
  return wert > 0 ? `+${text}` : wert < 0 ? `−${text}` : text;
}

function zahl(text: string): number {
  return Number(text.replace(",", "."));
}

export function RsGewicht() {
  const toast = useToast();
  const [zeilen, setZeilen] = useState<Zeile[] | null>(null);
  const [profil, setProfil] = useState<ProfilAusschnitt>(STANDARD);
  const [fehler, setFehler] = useState<string | null>(null);
  const [wert, setWert] = useState("");
  const [zeit, setZeit] = useState(() => alsLokalInput(new Date()));
  const [speichert, setSpeichert] = useState(false);
  const [bereich, setBereich] = useState<number>(90);
  const [alleZeigen, setAlleZeigen] = useState(false);
  const [bearbeite, setBearbeite] = useState<Zeile | null>(null);
  const [kcal, setKcal] = useState("");
  const [protein, setProtein] = useState("");
  const [ernDatum, setErnDatum] = useState(() => heuteIso());

  const lade = useCallback(async () => {
    try {
      const [res, resProfil] = await Promise.all([
        fetch("/api/messwerte?typ=gewicht,kalorien,protein"),
        fetch("/api/settings"),
      ]);
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFehler(fehlerText(data, "Die Gewichtsdaten konnten nicht geladen werden."));
        return;
      }
      if (resProfil.ok) {
        const p = (await resProfil.json().catch(() => null))?.profil;
        if (p) setProfil(ausschnitt(p));
      }
      setFehler(null);
      setZeilen(data.benchmarks);
    } catch {
      setFehler("Die Gewichtsdaten konnten nicht geladen werden — keine Verbindung?");
    }
  }, []);

  useEffect(() => {
    lade();
  }, [lade]);

  const heute = heuteIso();
  const messungen = useMemo(() => (zeilen ?? []).filter((z) => z.typ === "gewicht"), [zeilen]);
  const auswertung = useMemo(
    () =>
      werteGewichtAus({
        messungen,
        heute,
        startKg: profil.startGewichtKg,
        zielKg: profil.zielGewichtKg,
        zielDatum: profil.rsDatum,
      }),
    [messungen, heute, profil]
  );

  const ernTage = useMemo(() => {
    const proTag = new Map<string, { datum: string; kcal?: number; proteinG?: number }>();
    for (const z of zeilen ?? []) {
      if (z.typ !== "kalorien" && z.typ !== "protein") continue;
      const tag = proTag.get(z.datum) ?? { datum: z.datum };
      if (z.typ === "kalorien") tag.kcal = z.wert;
      else tag.proteinG = z.wert;
      proTag.set(z.datum, tag);
    }
    return [...proTag.values()].sort((a, b) => b.datum.localeCompare(a.datum));
  }, [zeilen]);
  const ernaehrung = useMemo(
    () =>
      ernaehrungStatus({
        heute,
        trainingsStart: profil.trainingsStart,
        tage: ernTage,
        gewichtTrend: auswertung.trend,
      }),
    [heute, profil.trainingsStart, ernTage, auswertung.trend]
  );

  const gewichtZahl = zahl(wert);
  const gewichtGueltig = wert.trim() !== "" && gewichtZahl >= 40 && gewichtZahl <= 250;

  async function sende(methode: "POST" | "PATCH", body: unknown, erfolg: string): Promise<boolean> {
    const res = await fetch("/api/messwerte?typ=gewicht,kalorien,protein", {
      method: methode,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (!res?.ok) {
      toast({ message: fehlerText(data, "Speichern fehlgeschlagen."), variant: "error" });
      return false;
    }
    setZeilen(data.benchmarks);
    toast({ message: erfolg });
    return true;
  }

  async function speichereGewicht() {
    if (!gewichtGueltig) return;
    setSpeichert(true);
    const ok = await sende(
      "POST",
      { typ: "gewicht", wert: gewichtZahl, erfasstAm: new Date(zeit).toISOString() },
      "Gewicht gespeichert."
    );
    setSpeichert(false);
    if (ok) {
      setWert("");
      setZeit(alsLokalInput(new Date()));
    }
  }

  async function loesche(z: Zeile) {
    setZeilen((alt) => alt?.filter((e) => e.id !== z.id) ?? null);
    const res = await fetch(`/api/messwerte?id=${z.id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      toast({ message: "Löschen fehlgeschlagen.", variant: "error" });
      lade();
    }
  }

  async function speichereErnaehrung() {
    const k = zahl(kcal);
    const p = zahl(protein);
    const mitKcal = kcal.trim() !== "";
    const mitProtein = protein.trim() !== "";
    if (!mitKcal && !mitProtein) return;
    if (mitKcal && !(k >= 500 && k <= 8000)) {
      toast({ message: "Kalorien: bitte einen Tageswert zwischen 500 und 8000 eingeben.", variant: "error" });
      return;
    }
    if (mitProtein && !(p > 0 && p <= 500)) {
      toast({ message: "Protein: bitte einen Tageswert in Gramm eingeben.", variant: "error" });
      return;
    }
    let ok = true;
    if (mitKcal) ok = await sende("POST", { typ: "kalorien", wert: k, datum: ernDatum }, "Ernährung gespeichert.");
    if (ok && mitProtein) ok = await sende("POST", { typ: "protein", wert: p, datum: ernDatum }, "Ernährung gespeichert.");
    if (ok) {
      setKcal("");
      setProtein("");
    }
  }

  if (fehler && !zeilen) {
    return (
      <div className="rounded-xl border border-status-red/40 bg-status-red/10 px-4 py-6 text-center">
        <p className="mb-3 text-sm">{fehler}</p>
        <Button variant="secondary" onClick={lade}>
          <RefreshCw className="size-4" /> Erneut versuchen
        </Button>
      </div>
    );
  }
  if (!zeilen) {
    return (
      <div className="space-y-3">
        <div className="h-28 animate-pulse rounded-xl bg-surface" />
        <div className="h-56 animate-pulse rounded-xl bg-surface" />
      </div>
    );
  }

  const chartDaten = auswertung.verlauf.filter((p) => bereich === 0 || p.datum >= addTage(heute, -bereich));
  const sichtbar = alleZeigen ? messungen : messungen.slice(0, 8);
  const a = auswertung;

  return (
    <div className="space-y-4">
      {/* Stand */}
      <Card>
        <CardContent className="space-y-3 pt-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className={LABEL}>7-Tage-Schnitt</div>
              <div className="stat-display text-4xl leading-none">
                {kg(a.schnitt7)}
                <span className="ml-1 text-base text-muted-foreground">kg</span>
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                {a.schnitt7 != null
                  ? `aus ${a.messtage7} ${a.messtage7 === 1 ? "Messtag" : "Messtagen"}`
                  : "keine Messung in den letzten 7 Tagen"}
                {a.wochenTrendKg != null && a.trend && (
                  <>
                    {" · "}
                    {kg(a.wochenTrendKg, true)} kg zur Vorwoche ({TREND_LABEL[a.trend]})
                  </>
                )}
              </div>
            </div>
            <div className="text-right">
              <div className={LABEL}>Letzte Messung</div>
              <div className="stat-display text-xl">{kg(a.aktuell?.wert)} kg</div>
              <div className="text-[11px] text-muted-foreground">
                {a.aktuell ? formatDatum(a.aktuell.datum) : "—"}
              </div>
            </div>
          </div>

          {/* Fortschritt Start → Ziel */}
          <div>
            <div
              className="h-2 overflow-hidden rounded-full bg-surface"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round((a.fortschritt ?? 0) * 100)}
              aria-label="Fortschritt zum Zielgewicht"
            >
              <div className="h-full rounded-full bg-primary" style={{ width: `${(a.fortschritt ?? 0) * 100}%` }} />
            </div>
            <div className="stat-mono mt-1 flex justify-between text-[10px] text-muted-foreground">
              <span>Start {a.startKg.toFixed(1)} kg</span>
              <span>{a.fortschritt != null ? `${Math.round(a.fortschritt * 100)} %` : ""}</span>
              <span>Ziel unter {Math.ceil(a.zielKg)} kg</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <Kachel label="Seit Start" wert={a.seitStartKg != null ? `${kg(a.seitStartKg, true)} kg` : "—"} />
            <Kachel label="Bis zum Ziel" wert={a.restKg != null ? `${kg(a.restKg)} kg` : "—"} />
            <Kachel
              label="Nötig pro Woche"
              wert={a.noetigProWocheKg != null ? `${kg(a.noetigProWocheKg)} kg` : a.restKg === 0 ? "erreicht" : "—"}
            />
          </div>

          {a.hinweise.map((h, i) => (
            <p key={i} className="text-xs leading-snug text-muted-foreground">
              {h}
            </p>
          ))}
        </CardContent>
      </Card>

      {/* Erfassen */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className={LABEL}>Gewicht erfassen</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor="gewicht-wert" className="text-xs text-muted-foreground">
                Gewicht (kg)
              </label>
              <Input
                id="gewicht-wert"
                type="number"
                inputMode="decimal"
                step={0.1}
                value={wert}
                onChange={(e) => setWert(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && speichereGewicht()}
                className="mt-1 w-28"
                placeholder="—"
              />
            </div>
            <div>
              <label htmlFor="gewicht-zeit" className="text-xs text-muted-foreground">
                Datum und Uhrzeit
              </label>
              <Input
                id="gewicht-zeit"
                type="datetime-local"
                value={zeit}
                max={alsLokalInput(new Date())}
                onChange={(e) => setZeit(e.target.value)}
                className="mt-1 w-52"
              />
            </div>
            <Button onClick={speichereGewicht} disabled={!gewichtGueltig || !zeit || speichert}>
              {speichert ? <Check className="size-4" /> : <Plus className="size-4" />}
              Speichern
            </Button>
          </div>
          {wert.trim() !== "" && !gewichtGueltig && (
            <p className="text-xs text-status-orange">Der Wert liegt ausserhalb des plausiblen Bereichs.</p>
          )}
        </CardContent>
      </Card>

      {/* Verlauf als Chart */}
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-2 pb-2">
          <CardTitle className={LABEL}>Verlauf</CardTitle>
          <div className="flex gap-1">
            {BEREICHE.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setBereich(b.id)}
                aria-pressed={bereich === b.id}
                className={cn(
                  "min-h-8 rounded-md px-2 text-[11px]",
                  bereich === b.id ? "bg-primary font-medium text-primary-foreground" : "bg-surface text-muted-foreground"
                )}
              >
                {b.label}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {chartDaten.length < 2 ? (
            <div className="flex h-44 flex-col items-center justify-center gap-1 px-4 text-center text-sm text-muted-foreground">
              <p>{messungen.length === 0 ? "Noch keine Messung erfasst." : "Für eine Kurve braucht es mindestens zwei Messtage im Zeitraum."}</p>
              <p className="text-xs">Am besten morgens, nüchtern, immer zur gleichen Zeit.</p>
            </div>
          ) : (
            <>
              {/* Legende: Form unterscheidet die Reihen, nicht nur die Farbe */}
              <div className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="h-0.5 w-4 rounded bg-primary" /> 7-Tage-Schnitt
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-muted-foreground" /> Einzelmessung
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-4 border-t border-dashed border-muted-foreground" /> Ziel
                </span>
              </div>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartDaten} margin={{ top: 8, right: 8, bottom: 0, left: -14 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis
                      dataKey="datum"
                      tickFormatter={formatDatum}
                      tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                      interval="preserveStartEnd"
                      minTickGap={36}
                    />
                    <YAxis
                      width={48}
                      domain={[
                        (min: number) => Math.floor(Math.min(min, a.zielKg) - 1),
                        (max: number) => Math.ceil(max + 1),
                      ]}
                      allowDecimals={false}
                      tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                    />
                    <Tooltip
                      cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1 }}
                      contentStyle={{
                        background: "var(--popover)",
                        border: "1px solid var(--border)",
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                      labelFormatter={(l) => formatDatum(String(l))}
                      formatter={(value, name) => [
                        `${Number(value).toFixed(1)} kg`,
                        name === "schnitt7" ? "7-Tage-Schnitt" : "Messung",
                      ]}
                    />
                    <ReferenceLine
                      y={a.zielKg}
                      stroke="var(--muted-foreground)"
                      strokeDasharray="4 4"
                      label={{
                        value: `Ziel ${a.zielKg.toFixed(1)}`,
                        position: "insideBottomRight",
                        fontSize: 10,
                        fill: "var(--muted-foreground)",
                      }}
                    />
                    <Scatter dataKey="wert" fill="var(--muted-foreground)" r={4} isAnimationActive={false} />
                    <Line
                      type="monotone"
                      dataKey="schnitt7"
                      stroke="var(--primary)"
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 4 }}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Die Linie glättet Tagesschwankungen. Sie entscheidet — nicht der einzelne Punkt.
              </p>
            </>
          )}
        </CardContent>
      </Card>

      {/* Verlauf als Liste (bearbeiten/löschen) */}
      {messungen.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className={LABEL}>Messungen</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {sichtbar.map((z) => (
              <div key={z.id} className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm odd:bg-surface">
                <span className="w-28 shrink-0 text-xs text-muted-foreground">
                  {formatDatum(z.datum)}
                  {z.erfasstAm && ` · ${formatZeit(new Date(z.erfasstAm))}`}
                </span>
                <span className="min-w-0 flex-1 truncate text-xs text-dim-foreground">{z.notiz}</span>
                <span className="stat-mono">{z.wert.toFixed(1)} kg</span>
                <button
                  type="button"
                  onClick={() => setBearbeite(z)}
                  aria-label="Messung bearbeiten"
                  className="flex size-9 items-center justify-center rounded text-muted-foreground hover:text-foreground"
                >
                  <Pencil className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => loesche(z)}
                  aria-label="Messung löschen"
                  className="flex size-9 items-center justify-center rounded text-muted-foreground hover:text-status-red"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}
            {messungen.length > 8 && (
              <Button variant="ghost" size="sm" onClick={() => setAlleZeigen((v) => !v)}>
                {alleZeigen ? "Weniger anzeigen" : `Alle ${messungen.length} anzeigen`}
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Ernährung */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className={LABEL}>Ernährung · {ernaehrung.titel}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Kachel
              label="Kalorien · 7-Tage-Schnitt"
              wert={ernaehrung.kcalSchnitt7 != null ? `${ernaehrung.kcalSchnitt7} kcal` : "—"}
              zusatz={
                ernaehrung.kcalZiel
                  ? `Ziel ${ernaehrung.kcalZiel.von}–${ernaehrung.kcalZiel.bis}`
                  : ernaehrung.modus === "erfassen"
                    ? `noch ${ernaehrung.resttageErfassen} Tage erfassen`
                    : "300–500 unter Bedarf"
              }
            />
            <Kachel
              label="Protein · 7-Tage-Schnitt"
              wert={ernaehrung.proteinSchnitt7 != null ? `${ernaehrung.proteinSchnitt7} g` : "—"}
              zusatz={`Ziel ${ernaehrung.proteinZiel.von}–${ernaehrung.proteinZiel.bis} g`}
            />
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor="ern-datum" className="text-xs text-muted-foreground">
                Tag
              </label>
              <Input
                id="ern-datum"
                type="date"
                value={ernDatum}
                max={heute}
                onChange={(e) => setErnDatum(e.target.value)}
                className="mt-1 w-40"
              />
            </div>
            <div>
              <label htmlFor="ern-kcal" className="text-xs text-muted-foreground">
                Kalorien
              </label>
              <Input
                id="ern-kcal"
                type="number"
                inputMode="numeric"
                value={kcal}
                onChange={(e) => setKcal(e.target.value)}
                className="mt-1 w-24"
                placeholder="kcal"
              />
            </div>
            <div>
              <label htmlFor="ern-protein" className="text-xs text-muted-foreground">
                Protein
              </label>
              <Input
                id="ern-protein"
                type="number"
                inputMode="numeric"
                value={protein}
                onChange={(e) => setProtein(e.target.value)}
                className="mt-1 w-24"
                placeholder="g"
              />
            </div>
            <Button variant="secondary" onClick={speichereErnaehrung} disabled={kcal.trim() === "" && protein.trim() === ""}>
              <Plus className="size-4" /> Speichern
            </Button>
          </div>

          {ernTage.length > 0 && (
            <div className="space-y-0.5">
              {ernTage.slice(0, 7).map((t) => (
                <div key={t.datum} className="stat-mono flex justify-between rounded px-2 py-1 text-xs odd:bg-surface">
                  <span className="text-muted-foreground">{formatDatum(t.datum)}</span>
                  <span>
                    {t.kcal != null ? `${Math.round(t.kcal)} kcal` : "— kcal"}
                    <span className="ml-3">{t.proteinG != null ? `${Math.round(t.proteinG)} g` : "— g"}</span>
                  </span>
                </div>
              ))}
            </div>
          )}

          <ul className="space-y-1.5 text-xs leading-snug text-muted-foreground">
            {ernaehrung.hinweise.map((h, i) => (
              <li key={i} className="flex gap-2">
                <span className="mt-[6px] size-1 shrink-0 rounded-full bg-primary" />
                {h}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <BearbeitenSheet
        zeile={bearbeite}
        onClose={() => setBearbeite(null)}
        onSpeichern={async (id, neu) => {
          const ok = await sende("PATCH", { id, ...neu }, "Messung aktualisiert.");
          if (ok) setBearbeite(null);
        }}
      />
    </div>
  );
}

function Kachel({ label, wert, zusatz }: { label: string; wert: string; zusatz?: string }) {
  return (
    <div className="rounded-lg bg-surface px-2.5 py-2">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="stat-display text-lg leading-tight">{wert}</div>
      {zusatz && <div className="text-[10px] text-muted-foreground">{zusatz}</div>}
    </div>
  );
}

function BearbeitenSheet({
  zeile,
  onClose,
  onSpeichern,
}: {
  zeile: Zeile | null;
  onClose: () => void;
  onSpeichern: (id: string, neu: { wert: number; erfasstAm: string; notiz: string | null }) => Promise<void>;
}) {
  const [wert, setWert] = useState("");
  const [zeit, setZeit] = useState("");
  const [notiz, setNotiz] = useState("");
  const [speichert, setSpeichert] = useState(false);

  useEffect(() => {
    if (!zeile) return;
    setWert(String(zeile.wert));
    // Alte Einträge ohne Uhrzeit: Mittag des Tages
    setZeit(alsLokalInput(zeile.erfasstAm ? new Date(zeile.erfasstAm) : new Date(`${zeile.datum}T12:00:00`)));
    setNotiz(zeile.notiz ?? "");
  }, [zeile]);

  const z = zahl(wert);
  const gueltig = wert.trim() !== "" && z >= 40 && z <= 250 && zeit !== "";

  return (
    <SheetShell open={zeile != null} onClose={onClose}>
      <div className="space-y-3 px-5 pt-1.5">
        <h2 className="text-base font-medium">Messung bearbeiten</h2>
        <div className="flex flex-wrap gap-2">
          <div>
            <label htmlFor="edit-wert" className="text-xs text-muted-foreground">
              Gewicht (kg)
            </label>
            <Input
              id="edit-wert"
              type="number"
              inputMode="decimal"
              step={0.1}
              value={wert}
              onChange={(e) => setWert(e.target.value)}
              className="mt-1 w-28"
            />
          </div>
          <div>
            <label htmlFor="edit-zeit" className="text-xs text-muted-foreground">
              Datum und Uhrzeit
            </label>
            <Input
              id="edit-zeit"
              type="datetime-local"
              value={zeit}
              max={alsLokalInput(new Date())}
              onChange={(e) => setZeit(e.target.value)}
              className="mt-1 w-52"
            />
          </div>
        </div>
        <div>
          <label htmlFor="edit-notiz" className="text-xs text-muted-foreground">
            Notiz (optional)
          </label>
          <Input
            id="edit-notiz"
            value={notiz}
            maxLength={200}
            onChange={(e) => setNotiz(e.target.value)}
            className="mt-1"
            placeholder="z. B. abends, nach dem Training"
          />
        </div>
        <div className="flex gap-2.5 pt-1">
          <button type="button" onClick={onClose} className="min-h-11 flex-1 rounded-lg bg-surface text-sm font-medium">
            Abbrechen
          </button>
          <button
            type="button"
            disabled={!gueltig || speichert}
            onClick={async () => {
              if (!zeile) return;
              setSpeichert(true);
              await onSpeichern(zeile.id, {
                wert: z,
                erfasstAm: new Date(zeit).toISOString(),
                notiz: notiz.trim() || null,
              });
              setSpeichert(false);
            }}
            className="min-h-11 flex-1 rounded-lg bg-primary text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            Speichern
          </button>
        </div>
      </div>
    </SheetShell>
  );
}
