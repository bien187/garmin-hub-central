import "server-only";

/**
 * Server-seitiger Client für die Python-Garmin-Bridge (/api/bridge?aktion=…).
 * Authentifiziert sich mit dem Shared Secret INTERNAL_API_KEY.
 */

export class BridgeError extends Error {
  constructor(
    message: string,
    public code: string | null,
    public status: number
  ) {
    super(message);
  }
}

function bridgeBaseUrl(): string {
  if (process.env.BRIDGE_URL) return process.env.BRIDGE_URL;
  // VERCEL_URL ist die deployment-spezifische Adresse und liegt hinter
  // Vercels Deployment Protection — ein interner Aufruf dorthin bekommt eine
  // SSO-Wand statt der Bridge. Die Produktionsdomain ist davon ausgenommen;
  // geschützt wird die Bridge ohnehin durch x-internal-key.
  // (Fix aus garmin-hub-joel, Commit 96d49f8)
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

/**
 * Alle Aktionen laufen über EINE Python-Function (api/bridge/index.py), weil
 * Vercel Hobby höchstens 12 Serverless Functions pro Deployment erlaubt.
 * Aufrufer übergeben weiter "/api/bridge/<aktion>"; das wird hier zu
 * "/api/bridge?aktion=<aktion>".
 */
export function bridgePfad(pfad: string): string {
  const m = /^\/api\/bridge\/([a-z_]+)$/.exec(pfad);
  return m ? `/api/bridge?aktion=${m[1]}` : pfad;
}

/**
 * Fehlertext aus einer Bridge-Antwort. Vercel selbst antwortet im Fehlerfall
 * mit `{ error: { message, code } }`, die Python-Bridge mit `{ error: "…" }` —
 * ohne diese Unterscheidung landet ein "[object Object]" in der Oberfläche.
 */
export function bridgeFehlerText(data: Record<string, unknown>, status: number): string {
  if (data.protection) {
    return "Vercel Deployment Protection blockiert den internen Aufruf der Garmin-Bridge.";
  }
  const e = data.error;
  if (typeof e === "string" && e.trim() !== "") return e;
  if (e && typeof e === "object") {
    const m = (e as { message?: unknown }).message;
    if (typeof m === "string" && m.trim() !== "") return m;
  }
  return `Bridge-Fehler ${status}`;
}

export async function bridgeFetch<T = Record<string, unknown>>(
  pfad: string,
  init?: { method?: "GET" | "POST"; body?: unknown; timeoutMs?: number }
): Promise<T> {
  const key = process.env.INTERNAL_API_KEY;
  if (!key) throw new BridgeError("INTERNAL_API_KEY ist nicht gesetzt", null, 500);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), init?.timeoutMs ?? 55_000);
  try {
    const res = await fetch(`${bridgeBaseUrl()}${bridgePfad(pfad)}`, {
      method: init?.method ?? "GET",
      headers: {
        "x-internal-key": key,
        // Vorhanden, sobald „Protection Bypass for Automation" aktiviert ist —
        // dann funktioniert der Aufruf auch auf geschützten Preview-Deployments.
        ...(process.env.VERCEL_AUTOMATION_BYPASS_SECRET
          ? { "x-vercel-protection-bypass": process.env.VERCEL_AUTOMATION_BYPASS_SECRET }
          : {}),
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
      },
      body: init?.body ? JSON.stringify(init.body) : undefined,
      signal: controller.signal,
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      throw new BridgeError(
        bridgeFehlerText(data, res.status),
        typeof data.code === "string" ? data.code : null,
        res.status
      );
    }
    return data as T;
  } finally {
    clearTimeout(timeout);
  }
}
