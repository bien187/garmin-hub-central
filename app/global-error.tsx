"use client";

import "./globals.css";
import { FehlerAnsicht } from "@/components/fehler-ansicht";

/** Letzte Fehlergrenze (Fehler im Root-Layout): ersetzt das ganze Dokument */
export default function GlobalerFehler({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="de-CH" className="dark">
      <body className="min-h-dvh bg-background text-foreground antialiased">
        <FehlerAnsicht error={error} ort="global" />
      </body>
    </html>
  );
}
