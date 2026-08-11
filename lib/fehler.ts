/**
 * Fehlertext aus einer JSON-Antwort — client-sicher.
 *
 * Eigene Handler antworten mit `{ error: "…" }`, Vercel selbst im Fehlerfall
 * mit `{ error: { message, code } }`. Ohne diese Unterscheidung landet ein
 * "[object Object]" in der Oberfläche.
 */
export function fehlerText(daten: unknown, fallback: string): string {
  if (!daten || typeof daten !== "object") return fallback;
  const e = (daten as { error?: unknown }).error;
  if (typeof e === "string" && e.trim() !== "") return e;
  if (e && typeof e === "object") {
    const m = (e as { message?: unknown }).message;
    if (typeof m === "string" && m.trim() !== "") return m;
  }
  return fallback;
}
