"use client";

import { useEffect } from "react";
import { einmalNeuLaden, istNachladeFehler, meldeFehler } from "@/lib/client-fehler";

/**
 * Ruhige Fehlerseite statt „Application error": meldet den Fehler ins
 * Protokoll (Einstellungen), lädt bei einem Nachladefehler nach einem
 * Deployment einmal automatisch neu und bietet sonst Wiederholen/Neu laden.
 */
export function FehlerAnsicht({ error, reset, ort }: { error: Error & { digest?: string }; reset?: () => void; ort: string }) {
  const nachladen = istNachladeFehler(error);
  useEffect(() => {
    meldeFehler(error, ort);
    if (nachladen) einmalNeuLaden();
  }, [error, ort, nachladen]);

  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-6 pt-20 pb-10 text-center">
      <h1 className="text-[22px] leading-tight font-medium tracking-tight">
        {nachladen ? "Neue Version wird geladen" : "Da ist etwas schiefgelaufen"}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {nachladen
          ? "Die App wurde aktualisiert. Falls nichts passiert, bitte neu laden."
          : "Diese Ansicht konnte nicht angezeigt werden. Deine Daten sind gespeichert."}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {reset && !nachladen && (
          <button
            onClick={reset}
            className="min-h-11 rounded-md bg-secondary px-4 text-sm font-medium text-secondary-foreground hover:bg-secondary/80"
          >
            Erneut versuchen
          </button>
        )}
        <button
          onClick={() => window.location.reload()}
          className="min-h-11 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Neu laden
        </button>
      </div>
    </div>
  );
}
