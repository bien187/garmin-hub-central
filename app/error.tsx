"use client";

import { FehlerAnsicht } from "@/components/fehler-ansicht";

/** Fehlergrenze für alle Seiten (statt „Application error: a client-side exception …") */
export default function Fehler({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <FehlerAnsicht error={error} reset={reset} ort="seite" />;
}
