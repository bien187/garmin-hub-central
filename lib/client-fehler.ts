/**
 * Client-Fehler: erkennen, melden, sanft erholen (für app/error.tsx und
 * app/global-error.tsx). Client-sicher, keine Imports aus dem Server.
 */

/**
 * Nachladefehler: Nach einem neuen Deployment verweisen ältere Seiten im
 * Browser auf Programmteile, die es nicht mehr gibt (typisch nach einem Sync
 * mit router.refresh()). Ein einmaliges Neuladen behebt das.
 */
export function istNachladeFehler(fehler: unknown): boolean {
  const text = fehler instanceof Error ? `${fehler.name} ${fehler.message}` : String(fehler ?? "");
  return /ChunkLoadError|Loading chunk|Loading CSS chunk|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(
    text
  );
}

const NEU_GELADEN_KEY = "ghq-neu-geladen";
/** Nicht öfter als einmal pro Minute automatisch neu laden (keine Schleife) */
const NEU_LADEN_SPERRE_MS = 60_000;

/** Lädt die Seite einmal neu, wenn das nicht gerade erst passiert ist. Rückgabe: wurde neu geladen? */
export function einmalNeuLaden(jetzt = Date.now(), speicher: Pick<Storage, "getItem" | "setItem"> | null = sitzungsSpeicher()): boolean {
  if (!speicher) return false;
  const zuletzt = Number(speicher.getItem(NEU_GELADEN_KEY) ?? 0);
  if (jetzt - zuletzt < NEU_LADEN_SPERRE_MS) return false;
  speicher.setItem(NEU_GELADEN_KEY, String(jetzt));
  window.location.reload();
  return true;
}

function sitzungsSpeicher(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

/** Kurze, datenarme Beschreibung eines Fehlers fürs Protokoll */
export function fehlerEintrag(fehler: unknown, ort: string, pfad: string): { nachricht: string; digest?: string; ort: string; pfad: string } {
  const e = fehler as { name?: string; message?: string; digest?: string } | null;
  const nachricht = `${e?.name ?? "Error"}: ${e?.message ?? String(fehler)}`.slice(0, 300);
  return { nachricht, ...(e?.digest ? { digest: String(e.digest).slice(0, 100) } : {}), ort, pfad: pfad.slice(0, 200) };
}

/** Meldet einen Fehler an /api/fehler (Einstellungen → App-Fehler); wirft nie */
export function meldeFehler(fehler: unknown, ort: string): void {
  try {
    const daten = JSON.stringify(fehlerEintrag(fehler, ort, window.location.pathname));
    const blob = new Blob([daten], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/fehler", blob)) {
      void fetch("/api/fehler", { method: "POST", body: daten, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(
        () => {}
      );
    }
  } catch {
    /* Protokoll ist Zusatz — nie selbst einen Fehler auslösen */
  }
}
