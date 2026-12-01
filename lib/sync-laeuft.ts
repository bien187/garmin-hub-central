/**
 * Läuft im Browser gerade ein manueller Sync? Geteilt zwischen Sync-Knopf und
 * dem unsichtbaren Dashboard-Aktualisierer: Solange der Sync läuft, bleiben
 * dessen automatische router.refresh()-Aufrufe aus. Sonst rendert der Server
 * dieselbe Seite mehrfach parallel (mehr gleichzeitige DB-Abfragen, als der
 * Pool verträgt) und das Ergebnis des Syncs kommt verspätet oder gar nicht an.
 */
let laeuft = false;

export function setzeSyncLaeuft(wert: boolean): void {
  laeuft = wert;
}

export function syncLaeuft(): boolean {
  return laeuft;
}
