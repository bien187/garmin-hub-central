"use client";
import { feature } from "@/config/athlet";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { setzeSyncLaeuft } from "@/lib/sync-laeuft";

type SyncPhase =
  | "idle"
  | "zonen"
  | "activities"
  | "health"
  | "gewicht"
  | "kraft"
  | "schlaf"
  | "finalize"
  | "fehler";

/**
 * „Jetzt synchronisieren": ruft die Chunk-API in einer Schleife auf,
 * bis hasMore=false, dann finalize (Engine-Neuberechnung).
 * Nach „health" folgen die Wägungen der Waage („gewicht") und der
 * Schlaf-Backfill („schlaf") mit Fortschritt x/y;
 * ist er einmal durch, antwortet die Bridge sofort mit hasMore=false.
 * Danach lädt die Seite die neuen Daten (router.refresh in einer Transition);
 * der Knopf bleibt aktiv („Aktualisiere"), bis sie wirklich angezeigt werden.
 * Zusätzlich Pull-to-Refresh auf Mobile (Overscroll am Seitenanfang).
 *
 * `stand`: fertiger Text zum letzten Sync (z.B. „Stand 06:35"), auch vom
 * nächtlichen Cron — im Ruhezustand neben dem Symbol.
 */
/** Sync-Phasen; die Wägungen der Waage nur mit features.gewicht (Ben), Kraft-Historie nur mit features.gym */
const SYNC_TYPEN = (["zonen", "activities", "health", "gewicht", "kraft", "schlaf"] as const).filter(
  (t) => (t !== "gewicht" || feature("gewicht")) && (t !== "kraft" || feature("gym"))
);

export function SyncButton({ kompakt = false, stand = null }: { kompakt?: boolean; stand?: string | null }) {
  const router = useRouter();
  const [phase, setPhase] = useState<SyncPhase>("idle");
  const [chunks, setChunks] = useState(0);
  const [schlaf, setSchlaf] = useState<{ erledigt: number; gesamt: number } | null>(null);
  const [kraft, setKraft] = useState<{ erledigt: number; gesamt: number } | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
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
    let datenGeschrieben = false;
    setFehler(null);
    setChunks(0);
    setSchlaf(null);
    setKraft(null);
    let schlafFehler: string | null = null;
    try {
      for (const typ of SYNC_TYPEN) {
        setPhase(typ);
        let hasMore = true;
        let schutz = 0;
        while (hasMore && schutz < 200) {
          const res = await fetch("/api/sync", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ typ }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            const meldung =
              data.code === "mfa_required"
                ? "Garmin verlangt einen MFA-Code — unter Einstellungen eingeben."
                : (data.error ?? "Sync fehlgeschlagen");
            // Schlaf- und Gewichts-Backfill blockieren die Berechnung nicht;
            // der Rest folgt beim nächsten Sync
            if ((typ === "schlaf" || typ === "gewicht" || typ === "kraft") && data.code !== "mfa_required") {
              schlafFehler = `${typ === "schlaf" ? "Schlaf-Historie" : typ === "kraft" ? "Kraft-Historie" : "Gewicht"}: ${meldung}`;
              break;
            }
            throw new Error(meldung);
          }
          if (typ === "kraft" && data.fortschritt) {
            setKraft({
              erledigt: Number(data.fortschritt.erledigt) || 0,
              gesamt: Number(data.fortschritt.gesamt) || 0,
            });
          }
          if (typ === "schlaf" && data.fortschritt) {
            setSchlaf({
              erledigt: Number(data.fortschritt.erledigt) || 0,
              gesamt: Number(data.fortschritt.gesamt) || 0,
            });
          }
          hasMore = Boolean(data.hasMore);
          datenGeschrieben = true;
          schutz++;
          setChunks((c) => c + 1);
        }
      }
      setPhase("finalize");
      const finalisiert = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ typ: "finalize" }),
      });
      if (!finalisiert.ok) throw new Error('Berechnung fehlgeschlagen. Bitte erneut synchronisieren.');
      if (schlafFehler) {
        setFehler(schlafFehler);
        setPhase("fehler");
      } else {
        setPhase("idle");
      }
    } catch (e) {
      setFehler(e instanceof Error ? e.message : "Unbekannter Fehler");
      setPhase("fehler");
    } finally {
      laeuftRef.current = false;
      // Neue Rohdaten liegen schon in der DB — auch nach einem Fehler in einer
      // späteren Phase anzeigen. Die Transition hält den Knopf aktiv, bis die
      // frisch gerenderte Seite steht.
      if (datenGeschrieben) starteAktualisierung(() => router.refresh());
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

  // Ehrlicher Chunk-Zähler (KEINE erfundene Prozent-Progressbar)
  const zaehler =
    phase === "zonen"
      ? "HF-Zonen"
      : phase === "activities"
        ? `Läufe ${chunks}`
        : phase === "health"
          ? `Gesundheit ${chunks}`
          : phase === "gewicht"
            ? "Gewicht"
            : phase === "kraft"
              ? kraft && kraft.gesamt > 0
                ? `Kraft-Historie ${kraft.erledigt}/${kraft.gesamt}`
                : "Kraft-Historie"
            : phase === "schlaf"
              ? schlaf && schlaf.gesamt > 0
                ? `Schlaf-Historie ${schlaf.erledigt}/${schlaf.gesamt}`
                : "Schlaf-Historie"
              : phase === "finalize"
                ? "Berechne"
                : aktualisiert
                  ? "Aktualisiere"
                  : null;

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
        {fehler && <p className="max-w-56 text-right text-xs text-status-red">{fehler}</p>}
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
      {fehler && <p className="max-w-56 text-right text-xs text-status-red">{fehler}</p>}
    </div>
  );
}
