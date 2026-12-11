"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fehlerText } from "@/lib/fehler";
import { cn } from "@/lib/utils";
import { setzeSyncLaeuft } from "@/lib/sync-laeuft";

type SyncPhase = "idle" | "laden" | "finalize" | "fehler";

/** Höchstens so viele kombinierte Aufrufe pro Sync (je ≤ 60 s); Historien laufen beim nächsten Sync weiter */
const MAX_RUNDEN = 6;
/** Der Browser wartet höchstens so lange auf einen Aufruf — der Server arbeitet trotzdem fertig */
const AUFRUF_TIMEOUT_MS = 75_000;
/** Netzwerkfehler hintereinander, bevor der Sync ruhig aufgibt */
const NETZFEHLER_MAX = 2;

type Antwort = { ok: boolean; daten: Record<string, unknown> };

async function sende(body: object): Promise<Antwort> {
  const abbruch = new AbortController();
  const timer = setTimeout(() => abbruch.abort(), AUFRUF_TIMEOUT_MS);
  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: abbruch.signal,
    });
    const daten = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, daten };
  } finally {
    clearTimeout(timer);
  }
}

const warte = (ms: number) => new Promise((r) => setTimeout(r, ms));

function verarbeitetVon(daten: Record<string, unknown>, typ: string): number {
  const e = (daten.ergebnisse as Record<string, { verarbeitet?: unknown }> | undefined)?.[typ];
  return Number(e?.verarbeitet) || 0;
}

/**
 * „Jetzt synchronisieren": ruft den kombinierten Sync (`typ: "alle"`) auf —
 * alle Typen in einem Bridge-Aufruf — und wiederholt ihn nur, solange
 * AKTUELLE Daten fehlen (höchstens MAX_RUNDEN). Historien (Schlaf, Gewicht)
 * laufen beim nächsten Sync bzw. nachts weiter, statt den Knopf aufzuhalten.
 * Danach finalize (Neuberechnung) und Seite aktualisieren; der Knopf bleibt
 * aktiv („Aktualisiere"), bis die neuen Daten angezeigt werden.
 * Netzwerkfehler: zwei Wiederholungen, dann ein ruhiger Hinweis; schon
 * Geholtes wird trotzdem berechnet und angezeigt.
 * Zusätzlich Pull-to-Refresh auf Mobile (Overscroll am Seitenanfang).
 *
 * `stand`: fertiger Text zum letzten Sync (z.B. „Stand 06:35"), auch vom
 * nächtlichen Cron — im Ruhezustand neben dem Symbol.
 */
export function SyncButton({ kompakt = false, stand = null }: { kompakt?: boolean; stand?: string | null }) {
  const router = useRouter();
  const [phase, setPhase] = useState<SyncPhase>("idle");
  const [neu, setNeu] = useState(0);
  const [fehler, setFehler] = useState<string | null>(null);
  const [hinweis, setHinweis] = useState<string | null>(null);
  const [aktualisiert, starteAktualisierung] = useTransition();
  const laeuft = (phase !== "idle" && phase !== "fehler") || aktualisiert;
  const laeuftRef = useRef(false);

  // Automatische Aktualisierungen (DashboardAktuell) ruhen, bis die Daten da sind
  useEffect(() => {
    setzeSyncLaeuft(laeuft);
  }, [laeuft]);
  useEffect(() => () => setzeSyncLaeuft(false), []);

  const sync = useCallback(async () => {
    if (laeuftRef.current) return;
    laeuftRef.current = true;
    setzeSyncLaeuft(true);
    setFehler(null);
    setHinweis(null);
    setNeu(0);
    let erfolgreich = false; // mindestens ein Aufruf durchgekommen → berechnen + anzeigen
    try {
      setPhase("laden");
      let netzfehler = 0;
      let aktivitaeten = 0;
      for (let runde = 0; runde < MAX_RUNDEN; runde++) {
        let antwort: Antwort;
        try {
          antwort = await sende({ typ: "alle" });
        } catch {
          // Netzwerk weg oder Zeitüberschreitung: kurz warten, dann erneut
          netzfehler++;
          if (netzfehler > NETZFEHLER_MAX) {
            if (!erfolgreich) throw new Error("Keine Verbindung zum Server — bitte später erneut synchronisieren.");
            setHinweis("Verbindung unterbrochen — der Rest folgt beim nächsten Sync.");
            break;
          }
          await warte(2000 * netzfehler);
          continue;
        }
        netzfehler = 0;
        const { ok, daten } = antwort;
        if (!ok) {
          const meldung =
            daten.code === "mfa_required"
              ? "Garmin verlangt einen MFA-Code — unter Einstellungen eingeben."
              : fehlerText(daten, "Sync fehlgeschlagen");
          if (!erfolgreich) throw new Error(meldung);
          setHinweis(meldung); // Bisheriges trotzdem berechnen
          break;
        }
        erfolgreich = true;
        aktivitaeten += verarbeitetVon(daten, "activities");
        setNeu(aktivitaeten);
        if (!daten.hasMore) break;
      }

      if (erfolgreich) {
        setPhase("finalize");
        const fertig = await sende({ typ: "finalize" }).catch(() => null);
        if (!fertig?.ok) setHinweis("Neuberechnung unvollständig — beim nächsten Sync wird sie nachgeholt.");
      }
      setPhase("idle");
    } catch (e) {
      setFehler(e instanceof Error ? e.message : "Unbekannter Fehler");
      setPhase("fehler");
    } finally {
      laeuftRef.current = false;
      // Neue Rohdaten liegen schon in der DB — auch nach einem späteren Fehler
      // anzeigen. Die Transition hält den Knopf aktiv, bis die frisch
      // gerenderte Seite steht.
      if (erfolgreich) starteAktualisierung(() => router.refresh());
    }
  }, [router]);

  /* Pull-to-Refresh (nur Mobile, am Anfang des internen Scroll-Containers) */
  useEffect(() => {
    const scroller = document.getElementById("app-scroll");
    if (!scroller) return;
    let startY = 0;
    let gezogen = false;
    const obenAm = () => scroller.scrollTop <= 0;
    const onStart = (e: TouchEvent) => {
      if (obenAm()) {
        startY = e.touches[0].clientY;
        gezogen = true;
      }
    };
    const onMove = (e: TouchEvent) => {
      if (gezogen && e.touches[0].clientY - startY > 130 && obenAm()) {
        gezogen = false;
        sync();
      }
    };
    const onEnd = () => {
      gezogen = false;
    };
    scroller.addEventListener("touchstart", onStart, { passive: true });
    scroller.addEventListener("touchmove", onMove, { passive: true });
    scroller.addEventListener("touchend", onEnd, { passive: true });
    return () => {
      scroller.removeEventListener("touchstart", onStart);
      scroller.removeEventListener("touchmove", onMove);
      scroller.removeEventListener("touchend", onEnd);
    };
  }, [sync]);

  // Ehrlicher Stand (KEINE erfundene Prozent-Progressbar)
  const zaehler =
    phase === "laden"
      ? neu > 0
        ? `${neu} neu`
        : "Synchronisiere"
      : phase === "finalize"
        ? "Berechne"
        : aktualisiert
          ? "Aktualisiere"
          : null;
  const meldung = fehler ?? hinweis;

  if (kompakt) {
    // Dashboard: Icon-Button (44×44); im Ruhezustand der Datenstand, sonst der Zähler
    return (
      <div className="flex flex-col items-end gap-1">
        <button
          onClick={sync}
          disabled={laeuft}
          aria-label="Synchronisieren"
          className={cn(
            "flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md px-2 text-muted-foreground transition-colors hover:text-foreground",
            phase === "fehler" && "text-status-red"
          )}
        >
          {zaehler ? (
            <span className="stat-mono text-xs tabular-nums">{zaehler}</span>
          ) : (
            stand && <span className="text-xs tabular-nums">{stand}</span>
          )}
          <RefreshCw className={cn("size-[18px]", laeuft && "gh-spin")} strokeWidth={1.8} />
        </button>
        {meldung && (
          <p className={cn("max-w-56 text-right text-xs", fehler ? "text-status-red" : "text-muted-foreground")}>{meldung}</p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-stretch gap-1">
      <Button
        variant={phase === "fehler" ? "destructive" : "secondary"}
        onClick={sync}
        disabled={laeuft}
        className="min-h-11"
      >
        <RefreshCw className={cn("size-4", laeuft && "gh-spin")} />
        {zaehler ?? "Synchronisieren"}
      </Button>
      {meldung && (
        <p className={cn("max-w-56 text-right text-xs", fehler ? "text-status-red" : "text-muted-foreground")}>{meldung}</p>
      )}
    </div>
  );
}
