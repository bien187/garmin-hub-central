"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Plus } from "lucide-react";
import { BeschwerdeDto, BeschwerdeSheet } from "./beschwerde-sheet";
import {
  ALLTAG,
  artLabel,
  lokalisationLabel,
  seiteLabel,
  TRAINING_AUSWIRKUNG,
  warnsignalLabel,
} from "@/lib/engine/beschwerden";
import { formatDatumLang, formatZeit, lokalDatum } from "@/lib/format";
import { fehlerText } from "@/lib/fehler";
import { cn } from "@/lib/utils";

interface Vorher {
  art: "aktivitaet" | "plan";
  id: string;
  titel: string;
  typ: string;
  zeitpunkt: string;
  stundenDavor: number | null;
}

interface BeschwerdeMitVorher extends BeschwerdeDto {
  vorher: Vorher[];
}

interface VertraeglichkeitDto {
  stufe: "gruen" | "gelb" | "rot";
  steigernErlaubt: boolean;
  laufenErlaubt: boolean;
  medizinischAbklaeren: boolean;
  hinweise: string[];
}

const TITEL = "text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground";

function staerkeFarbe(n: number): string {
  if (n >= 7) return "bg-status-red/15 text-status-red";
  if (n >= 4) return "bg-status-orange/15 text-status-orange";
  if (n >= 1) return "bg-status-yellow/15 text-status-yellow";
  return "bg-muted text-muted-foreground";
}

function davorText(v: Vorher): string {
  if (v.stundenDavor == null) return "im Zeitraum davor";
  if (v.stundenDavor < 24) return `${v.stundenDavor} h davor`;
  const tage = Math.round(v.stundenDavor / 24);
  return tage === 1 ? "1 Tag davor" : `${tage} Tage davor`;
}

/**
 * Beschwerde-Verlauf mit den Einheiten der 72 Stunden davor und der
 * aktuellen Einschätzung für Lauf- und Marschbelastung.
 */
export function BeschwerdenListe() {
  const [liste, setListe] = useState<BeschwerdeMitVorher[]>([]);
  const [vertraeglichkeit, setVertraeglichkeit] = useState<VertraeglichkeitDto | null>(null);
  const [zustand, setZustand] = useState<"laedt" | "bereit" | "fehler">("laedt");
  const [fehler, setFehler] = useState<string | null>(null);
  const [migration, setMigration] = useState(false);
  const [sheet, setSheet] = useState<{ offen: boolean; beschwerde: BeschwerdeDto | null }>({
    offen: false,
    beschwerde: null,
  });

  const lade = useCallback(async () => {
    try {
      const res = await fetch("/api/beschwerden?tage=120");
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(fehlerText(data, "Beschwerden konnten nicht geladen werden"));
      setListe(data.beschwerden ?? []);
      setVertraeglichkeit(data.vertraeglichkeit ?? null);
      setMigration(Boolean(data.migration));
      setZustand("bereit");
    } catch (e) {
      setFehler(e instanceof Error ? e.message : "Beschwerden konnten nicht geladen werden");
      setZustand("fehler");
    }
  }, []);

  useEffect(() => {
    lade();
  }, [lade]);

  return (
    <div className="space-y-4 px-4 pt-3 pb-6">
      <button
        type="button"
        onClick={() => setSheet({ offen: true, beschwerde: null })}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground"
      >
        <Plus className="size-4" />
        Beschwerde erfassen
      </button>

      {zustand === "laedt" && (
        <div className="space-y-2">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      )}

      {zustand === "fehler" && (
        <div className="py-8 text-center">
          <p className="text-sm text-muted-foreground">{fehler}</p>
          <button
            onClick={() => {
              setZustand("laedt");
              lade();
            }}
            className="mt-3 min-h-11 rounded-lg bg-muted px-4 text-sm font-medium"
          >
            Erneut versuchen
          </button>
        </div>
      )}

      {zustand === "bereit" && migration && (
        <p className="rounded-lg border border-status-orange/40 bg-status-orange/5 px-3 py-2.5 text-[13px]">
          Die Datenbank ist noch nicht aktualisiert — Beschwerden können erst nach <code>pnpm db:push</code>{" "}
          gespeichert werden.
        </p>
      )}

      {zustand === "bereit" && vertraeglichkeit && vertraeglichkeit.stufe !== "gruen" && (
        <div
          className={cn(
            "rounded-xl border px-4 py-3",
            vertraeglichkeit.stufe === "rot"
              ? "border-status-red/40 bg-status-red/10"
              : "border-status-yellow/40 bg-status-yellow/10"
          )}
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            <AlertTriangle
              className={cn("size-4", vertraeglichkeit.stufe === "rot" ? "text-status-red" : "text-status-yellow")}
            />
            {vertraeglichkeit.medizinischAbklaeren
              ? "Bitte abklären lassen"
              : vertraeglichkeit.laufenErlaubt
                ? "Lauf- und Marschumfang wird nicht gesteigert"
                : "Vorerst gelenkschonend trainieren"}
          </div>
          <ul className="mt-1.5 space-y-1 text-[13px] leading-snug text-muted-foreground">
            {vertraeglichkeit.hinweise.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        </div>
      )}

      {zustand === "bereit" && liste.length === 0 && !migration && (
        <div className="py-8 text-center">
          <p className="text-sm text-muted-foreground">Keine Beschwerden erfasst.</p>
          <p className="mt-1 text-[13px] text-dim-foreground">
            Schienbein, Fussrücken oder Fussgelenk melden sich oft erst 1–3 Tage nach dem Lauf — dann hier
            eintragen.
          </p>
        </div>
      )}

      {zustand === "bereit" && liste.length > 0 && (
        <div className="space-y-2">
          <div className={TITEL}>Verlauf</div>
          {liste.map((b) => {
            const d = new Date(b.zeitpunkt);
            const alltag = ALLTAG.find((a) => a.wert === b.alltag);
            const training = TRAINING_AUSWIRKUNG.find((t) => t.id === b.trainingAuswirkung);
            const warn = b.warnsignale ?? [];
            return (
              <div key={b.id} className="rounded-xl border border-border bg-card">
                <button
                  type="button"
                  onClick={() => setSheet({ offen: true, beschwerde: b })}
                  className="flex w-full items-start gap-3 px-4 py-3 text-left"
                  aria-label={`Beschwerde vom ${formatDatumLang(lokalDatum(d))} bearbeiten`}
                >
                  <span
                    className={cn(
                      "stat-display flex size-10 shrink-0 items-center justify-center rounded-lg text-[17px]",
                      staerkeFarbe(b.intensitaet)
                    )}
                    aria-label={`Stärke ${b.intensitaet} von 10`}
                  >
                    {b.intensitaet}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-medium leading-snug">
                      {lokalisationLabel(b.lokalisation)} · {seiteLabel(b.seite).toLowerCase()}
                    </span>
                    <span className="stat-mono block text-[10.5px] text-muted-foreground">
                      {formatDatumLang(lokalDatum(d))} · {formatZeit(d)}
                    </span>
                    <span className="mt-1 block text-[13px] leading-snug text-muted-foreground">
                      {[
                        artLabel(b.art),
                        b.dauerTage != null ? `${b.dauerTage} ${b.dauerTage === 1 ? "Tag" : "Tage"}` : "Dauer offen",
                        alltag && alltag.wert > 0 ? alltag.wert === 2 ? "Stört im Alltag" : `Alltag: ${alltag.label.toLowerCase()}` : null,
                        training && training.id !== "keine" ? training.label : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    {warn.length > 0 && (
                      <span className="mt-1.5 flex items-start gap-1.5 text-[13px] leading-snug text-status-red">
                        <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                        {warn.map(warnsignalLabel).join(", ")}
                      </span>
                    )}
                    {b.notiz && <span className="mt-1 block text-[13px] leading-snug">{b.notiz}</span>}
                  </span>
                </button>
                {b.vorher.length > 0 && (
                  <div className="border-t border-border/60 px-4 py-2.5">
                    <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-dim-foreground">
                      Training in den 72 Stunden davor
                    </div>
                    <ul className="mt-1 space-y-0.5">
                      {b.vorher.map((v) => (
                        <li key={`${v.art}-${v.id}`} className="flex items-baseline justify-between gap-3 text-[13px]">
                          {v.art === "aktivitaet" ? (
                            <Link href={`/activities/${v.id}`} className="min-w-0 truncate text-primary hover:underline">
                              {v.titel}
                            </Link>
                          ) : (
                            <span className="min-w-0 truncate">{v.titel}</span>
                          )}
                          <span className="stat-mono shrink-0 text-[10.5px] text-muted-foreground">{davorText(v)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <p className="text-[12px] leading-snug text-dim-foreground">
        Die App stellt keine Diagnose. Bei Schmerzen, die zunehmen, das Gangbild verändern, mit Schwellung
        einhergehen oder punktuell am Knochen sitzen: ärztlich abklären lassen.
      </p>

      <BeschwerdeSheet
        offen={sheet.offen}
        beschwerde={sheet.beschwerde}
        onClose={() => setSheet((s) => ({ ...s, offen: false }))}
        onGespeichert={lade}
      />
    </div>
  );
}
