"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight, Lock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { EMPFEHLUNG_LABEL, EmpfehlungArt, Signal } from "@/lib/engine/empfehlung";
import { fehlerText } from "@/lib/fehler";
import { cn } from "@/lib/utils";

interface EinheitEmpfehlung {
  einheit: { id: string; titel: string; typ: string; dauerMin: number; fest: boolean };
  art: EmpfehlungArt;
  gruende: string[];
  ausschlag: "beschwerden" | "garmin" | "keiner";
  vorschlag: {
    id: string;
    status: "offen" | "abgelehnt" | "angenommen";
    ersatz: { typ: string; titel: string; beschreibung: string; dauerMin: number };
  } | null;
}

interface Daten {
  datum: string;
  einheiten: EinheitEmpfehlung[];
  signale: Signal[];
  medizinischAbklaeren: boolean;
  beschwerdeHinweise: string[];
  hinweis: string;
  migration: boolean;
}

const TITEL = "text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground";

const ART_PUNKT: Record<EmpfehlungArt, string> = {
  wie_geplant: "bg-status-green",
  reduziert: "bg-status-yellow",
  alternativ: "bg-status-orange",
  ruhe: "bg-status-red",
};

const SIGNAL_PUNKT: Record<Signal["stufe"], string> = {
  gruen: "bg-status-green",
  gelb: "bg-status-yellow",
  rot: "bg-status-red",
};

const STUFE_TEXT: Record<Signal["stufe"], string> = { gruen: "gut", gelb: "auffällig", rot: "kritisch" };

/**
 * Tagesempfehlung auf dem Dashboard. Zeigt für jede heutige Einheit, ob sie
 * wie geplant stattfinden kann — und macht sonst einen VORSCHLAG. Ersetzt
 * wird erst nach „Vorschlag annehmen"; „Wie geplant trainieren" lässt alles,
 * wie es ist.
 */
export function EmpfehlungCard() {
  const router = useRouter();
  const toast = useToast();
  const [daten, setDaten] = useState<Daten | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [entscheidet, setEntscheidet] = useState<string | null>(null);

  const lade = useCallback(async () => {
    try {
      const res = await fetch("/api/empfehlung");
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(fehlerText(d, "Empfehlung konnte nicht geladen werden"));
      // Fehlende Felder abfangen, damit eine ältere Antwort die Karte nicht zum Absturz bringt
      setDaten({
        ...d,
        einheiten: d.einheiten ?? [],
        signale: d.signale ?? [],
        beschwerdeHinweise: d.beschwerdeHinweise ?? [],
        medizinischAbklaeren: Boolean(d.medizinischAbklaeren),
        migration: Boolean(d.migration),
      });
      setFehler(null);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : "Empfehlung konnte nicht geladen werden");
    }
  }, []);

  useEffect(() => {
    lade();
  }, [lade]);

  async function entscheide(vorschlagId: string, entscheidung: "annehmen" | "ablehnen") {
    setEntscheidet(vorschlagId);
    try {
      const res = await fetch(`/api/vorschlaege/${vorschlagId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entscheidung }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ message: fehlerText(d, "Das hat nicht geklappt"), variant: "error" });
      } else {
        toast({
          message:
            entscheidung === "annehmen"
              ? "Einheit ersetzt. Die ursprüngliche bleibt im Plan sichtbar und lässt sich wiederherstellen."
              : "Die Einheit bleibt wie geplant.",
        });
      }
      await lade();
      router.refresh();
    } catch {
      toast({ message: "Keine Verbindung — bitte erneut versuchen.", variant: "error" });
    } finally {
      setEntscheidet(null);
    }
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className={TITEL}>Empfehlung heute</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {!daten && !fehler && (
          <div className="space-y-2">
            <div className="h-5 w-2/3 animate-pulse rounded bg-muted" />
            <div className="h-12 animate-pulse rounded-lg bg-muted" />
          </div>
        )}

        {fehler && (
          <div className="text-sm text-muted-foreground">
            {fehler}{" "}
            <button onClick={lade} className="text-primary hover:underline">
              Erneut versuchen
            </button>
          </div>
        )}

        {daten?.medizinischAbklaeren && (
          <div className="flex items-start gap-2 rounded-lg border border-status-red/40 bg-status-red/10 px-3 py-2.5 text-[13px] leading-snug">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-status-red" />
            <span>
              Deine gemeldeten Beschwerden sollten ärztlich oder physiotherapeutisch abgeklärt werden. Bis dahin
              keine Lauf- und Marschsteigerung.
            </span>
          </div>
        )}

        {daten && daten.einheiten.length === 0 && (
          <div className="text-sm text-muted-foreground">
            {daten.migration ? (
              <>
                Die Datenbank ist noch nicht aktualisiert — nach <code>pnpm db:push</code> erscheint hier die
                Tagesempfehlung.
              </>
            ) : (
              <>
                Heute steht keine offene Einheit an.{" "}
                <Link href="/plan" className="text-primary hover:underline">
                  Zum Plan
                </Link>
              </>
            )}
          </div>
        )}

        {daten?.einheiten.map((x) => {
          const v = x.vorschlag;
          return (
            <div key={x.einheit.id} className="space-y-2">
              <div>
                <div className="flex items-center gap-1.5 text-sm font-medium">
                  <span className="truncate">{x.einheit.titel}</span>
                  {x.einheit.fest && (
                    <Lock className="size-3 shrink-0 text-dim-foreground" aria-label="bestehendes Training" />
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[13px]">
                  <span className={cn("size-2 shrink-0 rounded-full", ART_PUNKT[x.art])} />
                  <span className="font-semibold">{EMPFEHLUNG_LABEL[x.art]}</span>
                </div>
              </div>
              <ul className="space-y-1 text-[13px] leading-snug text-muted-foreground">
                {x.gruende.map((g, i) => (
                  <li key={i}>{g}</li>
                ))}
              </ul>

              {v?.status === "offen" && (
                <div className="space-y-2.5 rounded-lg border border-primary/40 bg-primary/5 p-3">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-primary">Vorschlag</div>
                    <div className="text-sm font-medium">
                      {v.ersatz.titel}
                      {v.ersatz.dauerMin > 0 && (
                        <span className="stat-mono ml-1.5 text-[11px] font-normal text-muted-foreground">
                          {v.ersatz.dauerMin} min
                        </span>
                      )}
                    </div>
                    {v.ersatz.beschreibung && (
                      <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{v.ersatz.beschreibung}</p>
                    )}
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      disabled={entscheidet != null}
                      onClick={() => entscheide(v.id, "annehmen")}
                      className="min-h-11 flex-1 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                    >
                      {entscheidet === v.id ? "Einen Moment …" : "Vorschlag annehmen"}
                    </button>
                    <button
                      type="button"
                      disabled={entscheidet != null}
                      onClick={() => entscheide(v.id, "ablehnen")}
                      className="min-h-11 flex-1 rounded-lg bg-muted px-3 text-sm font-medium disabled:opacity-50"
                    >
                      Wie geplant trainieren
                    </button>
                  </div>
                  <p className="text-[11px] leading-snug text-dim-foreground">
                    Ohne deine Bestätigung ändert sich am Plan nichts.
                  </p>
                </div>
              )}
              {v?.status === "abgelehnt" && (
                <p className="rounded-lg bg-muted px-3 py-2 text-[13px] leading-snug text-muted-foreground">
                  Vorschlag abgelehnt — die Einheit bleibt wie geplant. Eine Alternative lässt sich jederzeit im
                  Plan wählen.
                </p>
              )}
              {!v && x.art !== "wie_geplant" && daten.migration && (
                <p className="rounded-lg bg-muted px-3 py-2 text-[13px] leading-snug text-muted-foreground">
                  Vorschläge können erst nach <code>pnpm db:push</code> gespeichert und angenommen werden.
                </p>
              )}
            </div>
          );
        })}

        {daten && daten.einheiten.length === 0 && daten.beschwerdeHinweise.length > 0 && (
          <ul className="space-y-1 text-[13px] leading-snug text-muted-foreground">
            {daten.beschwerdeHinweise.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        )}

        {daten && daten.signale.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Garmin-Signale">
            {daten.signale.map((s) => (
              <li
                key={s.id}
                className="flex items-center gap-1.5 rounded-full bg-muted px-2 py-1 text-[11px]"
                title={`${s.label}: ${STUFE_TEXT[s.stufe]}`}
              >
                <span className={cn("size-1.5 shrink-0 rounded-full", SIGNAL_PUNKT[s.stufe])} />
                <span className="text-muted-foreground">{s.label}</span>
                <span className="stat-mono">{s.wert}</span>
                <span className="sr-only">({STUFE_TEXT[s.stufe]})</span>
              </li>
            ))}
          </ul>
        )}

        {daten && (
          <div className="flex items-start justify-between gap-3">
            <p className="text-[11px] leading-snug text-dim-foreground">{daten.hinweis}</p>
            <Link
              href="/activities#beschwerden"
              className="flex shrink-0 items-center gap-1 text-xs text-primary hover:underline"
            >
              Beschwerde melden <ArrowRight className="size-3" />
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
