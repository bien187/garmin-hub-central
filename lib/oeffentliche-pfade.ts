/**
 * Pfade ohne Session-Pflicht (Middleware). Edge-sicher, keine Imports.
 *
 *  - Login + Auth-Endpoint
 *  - Cron (eigener CRON_SECRET-Check) und Python-Bridge (eigener
 *    x-internal-key-Check — Server-zu-Server-Aufruf ohne Session-Cookie)
 *  - `/api/wrapped/export`: Vergleichsexport für die anderen Garmin-Hub-
 *    Instanzen (Server-zu-Server, eigener Check mit WRAPPED_VERGLEICH_SCHLUESSEL,
 *    nur freigegebene Aggregate). `/api/wrapped` selbst bleibt geschützt.
 *  - `/demo`: öffentliche Demo mit fiktiven Daten. Sie liest NUR statische
 *    Dateien unter /demo/daten/ und beantwortet ihre /api-Aufrufe im Browser
 *    selbst — alle /api/*-Endpunkte der App bleiben geschützt.
 */
export const OEFFENTLICHE_PFADE = ["/login", "/api/auth/login", "/api/cron", "/api/bridge", "/api/wrapped/export", "/demo"];

export function istOeffentlicherPfad(pathname: string): boolean {
  return OEFFENTLICHE_PFADE.some((p) => pathname === p || pathname.startsWith(p + "/"));
}
